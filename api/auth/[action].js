// Single auth entry point: POST /api/auth/:action  (signup, login, logout, verify, me, reset)
import {
  createUser, createSession, createToken, deleteSession, deleteSessionsForUser,
  getSession, getToken, getUserByEmail, getUserById, listUsers, markTokenUsed, now, uid, updateUser,
  withStorage,
} from '../_db.js';
import { body, cleanText, originAllowed, send, validEmail } from '../_http.js';
import {
  audit, deliverEmail, endSession, hashPassword, limit, publicUser,
  randomToken, requireUser, sha, startSession, verifyPassword,
} from '../_auth.js';

function setSessionCookie(res, token, req) {
  const secure = req && (req.headers['x-forwarded-proto'] === 'https' || (req.socket && req.socket.encrypted)) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `vr_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 24 * 60 * 60}${secure}`
  );
}

async function issueEmailToken(userId, kind, hours = 24) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
  await createToken({ user_id: userId, kind, token_hash: sha(token), expires_at: expiresAt });
  return token;
}

function escHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function infoPage(heading, body) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(heading)} — Verityn Recovery Group</title>
<link rel="icon" href="/assets/favicon.png" type="image/png">
<link rel="stylesheet" href="/styles.css"></head>
<body><main class="wrap" style="max-width:520px;margin:90px auto;padding:24px;">
<div class="auth-logo" style="margin-bottom:14px;"><img src="/assets/seal.svg" alt="Verityn Recovery Group" width="56" height="56"></div>
<h1>${escHtml(heading)}</h1>
<p>${escHtml(body)}</p>
<a class="btn btn--gold" href="/portal.html">Go to the portal</a>
</main></body></html>`;
}

const htmlHeader = (extra) => ({ 'Content-Type': 'text/html; charset=utf-8', ...(extra || {}) });

async function handler(req, res) {
  if (!originAllowed(req)) return send(res, 403, { error: 'Invalid request origin.' });
  const url = new URL(req.url, 'http://localhost');
  const action = url.pathname.split('/').pop();

  if (req.method === 'POST' && action === 'signup') {
    if (!(await limit(req, res, 'signup', 30, 3600))) return;
    const data = await body(req);
    const email = cleanText(data.email, 254).toLowerCase();
    const name = cleanText(data.name, 120);
    const password = typeof data.password === 'string' ? data.password : '';
    if (!validEmail(email)) return send(res, 400, { error: 'Enter a valid email address.' });
    if (name.length < 2) return send(res, 400, { error: 'Enter your name (at least 2 characters).' });
    if (password.length < 10) return send(res, 400, { error: 'Use a password of at least 10 characters.' });
    if (password.length > 200) return send(res, 400, { error: 'Password is too long.' });
    if (await getUserByEmail(email)) return send(res, 409, { error: 'That email is already registered.' });

    // First account created becomes the owner; everyone else is a member.
    const all = await listUsers();
    const role = all.length === 0 ? 'owner' : 'member';

    const user = await createUser({
      id: uid(),
      email,
      name,
      password_hash: await hashPassword(password),
      role,
      status: 'active',
      email_verified: false,
      created_at: now(),
      last_login_at: null,
    });
    const sess = await startSession(user.id, res);
    await createSession({ token_hash: sess.hash, user_id: user.id, expires_at: sess.expiresAt });
    setSessionCookie(res, sess.token, req);
    await updateUser(user.id, { last_login_at: now() });
    await audit(user.id, 'user.signup', user.id, email);

    // Print the verification link in the server log, and (when no email provider is
    // configured) return it to the client so the user can verify on screen.
    const token = await issueEmailToken(user.id, 'verify', 24);
    const devPath = `/api/auth/verify?token=${token}`;
    await deliverEmail({ to: email, subject: 'Verify your Verityn account', text: devPath, devPath });
    const emailConfigured = Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM);

    return send(res, 201, {
      user: publicUser(user),
      emailPreview: emailConfigured ? null : devPath,
    });
  }

  if (req.method === 'POST' && action === 'login') {
    if (!(await limit(req, res, 'login', 20, 3600))) return;
    const data = await body(req);
    const email = cleanText(data.email, 254).toLowerCase();
    const password = typeof data.password === 'string' ? data.password : '';
    const user = await getUserByEmail(email);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return send(res, 401, { error: 'Invalid email or password.' });
    }
    if (user.status !== 'active') return send(res, 403, { error: 'Account not active.' });
    await deleteSessionsForUser(user.id);
    const sess = await startSession(user.id, res);
    await createSession({ token_hash: sess.hash, user_id: user.id, expires_at: sess.expiresAt });
    setSessionCookie(res, sess.token, req);
    await updateUser(user.id, { last_login_at: now() });
    await audit(user.id, 'user.login', user.id, email);
    return send(res, 200, { user: publicUser(user) });
  }

  if (req.method === 'POST' && action === 'logout') {
    const user = await requireUser(req, res);
    if (!user) return;
    const cookie = req.headers.cookie || '';
    const match = cookie.match(/(?:^|;\s*)vr_session=([^;]+)/);
    if (match) await deleteSession(sha(match[1]));
    endSession(res);
    await audit(user.id, 'user.logout', user.id, user.email);
    return send(res, 200, { ok: true });
  }

  if (req.method === 'GET' && action === 'me') {
    const user = await requireUser(req, res);
    if (!user) return;
    return send(res, 200, { user: publicUser(user) });
  }

  if (req.method === 'GET' && action === 'verify') {
    const token = cleanText(url.searchParams.get('token') || '', 120);
    if (!token) {
      return send(res, 400, infoPage('Verification link missing', 'This link is incomplete. Please use the link from your verification message.'), htmlHeader());
    }
    const row = await getToken(sha(token));
    const invalid = !row || row.kind !== 'verify';
    const expired = !invalid && new Date(row.expires_at) < new Date();
    const used = !invalid && row.used_at;
    if (!invalid && !expired && !used) {
      await markTokenUsed(sha(token));
      await updateUser(row.user_id, { email_verified: true });
      await audit(row.user_id, 'user.verify', row.user_id, 'email verified');
      return send(res, 200, infoPage('Email verified', 'Your email address has been verified. You can close this tab and sign in to your case file.'), htmlHeader());
    }
    const reason = invalid
      ? 'This link is invalid. Please use the link from your verification message.'
      : expired
      ? 'This link has expired. Contact your recovery officer for a new one.'
      : 'This link has already been used — your email is already verified.';
    return send(res, 400, infoPage('Verification link not accepted', reason), htmlHeader());
  }

  if (req.method === 'POST' && action === 'reset') {
    if (!(await limit(req, res, 'reset', 5, 3600))) return;
    const data = await body(req);
    const email = cleanText(data.email, 254).toLowerCase();
    const user = await getUserByEmail(email);
    // Always respond ok to avoid user enumeration.
    if (user) {
      const token = await issueEmailToken(user.id, 'reset', 1);
      const devPath = `/api/auth/reset?token=${token}&userId=${user.id}`;
      await deliverEmail({ to: email, subject: 'Reset your Verityn password', text: devPath, devPath });
    }
    return send(res, 200, { ok: true });
  }

  if (req.method === 'POST' && action === 'reset-password') {
    const data = await body(req);
    const token = cleanText(data.token, 120);
    const userId = cleanText(data.userId, 80);
    const password = typeof data.password === 'string' ? data.password : '';
    if (!token || !userId) return send(res, 400, infoPage('Reset link missing', 'This request is incomplete. Use the link from your reset message.'), htmlHeader());
    if (password.length < 10) return send(res, 400, infoPage('Password too short', 'Use a password of at least 10 characters and try again.'), htmlHeader());
    const row = await getToken(sha(token));
    if (!row || row.kind !== 'reset' || row.user_id !== userId) return send(res, 400, infoPage('Reset link not accepted', 'This link is invalid. Request a new one from the sign-in page.'), htmlHeader());
    if (new Date(row.expires_at) < new Date()) return send(res, 400, infoPage('Reset link expired', 'This link has expired. Request a new one from the sign-in page.'), htmlHeader());
    if (row.used_at) return send(res, 400, infoPage('Reset link already used', 'This link has already been used. Request a new one from the sign-in page.'), htmlHeader());
    await markTokenUsed(sha(token));
    await updateUser(userId, { password_hash: await hashPassword(password) });
    await deleteSessionsForUser(userId);
    await audit(userId, 'user.password_reset', userId, 'via reset token');
    return send(res, 200, infoPage('Password reset', 'Your password has been changed. You can now sign in with your new password.'), htmlHeader());
  }

  if (req.method === 'GET' && action === 'reset') {
    const token = cleanText(url.searchParams.get('token') || '', 120);
    const userId = cleanText(url.searchParams.get('userId') || '', 80);
    const row = token && userId ? await getToken(sha(token)) : null;
    if (!row || row.kind !== 'reset' || row.user_id !== userId) {
      return send(res, 400, infoPage('Reset link not accepted', 'This link is invalid. Request a new one from the sign-in page.'), htmlHeader());
    }
    if (new Date(row.expires_at) < new Date()) {
      return send(res, 400, infoPage('Reset link expired', 'This link has expired. Request a new one from the sign-in page.'), htmlHeader());
    }
    if (row.used_at) {
      return send(res, 400, infoPage('Reset link already used', 'This link has already been used. Request a new one from the sign-in page.'), htmlHeader());
    }
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Reset password — Verityn Recovery Group</title>
<link rel="icon" href="/assets/favicon.png" type="image/png">
<link rel="stylesheet" href="/styles.css"></head>
<body><main class="wrap" style="max-width:480px;margin:80px auto;padding:24px;">
<h1>Reset your password</h1>
<form method="POST" action="/api/auth/reset-password">
  <input type="hidden" name="token" value="${escHtml(token)}">
  <input type="hidden" name="userId" value="${escHtml(userId)}">
  <label class="field"><span>New password (min 10 chars)</span>
    <input type="password" name="password" minlength="10" required autocomplete="new-password"></label>
  <button class="btn btn--gold" type="submit">Reset password</button>
</form>
<script src="/pw-toggle.js" defer></script>
</main></body></html>`;
    return send(res, 200, html, htmlHeader());
  }

  return send(res, 404, { error: 'Unknown auth action.' });
}

export default withStorage(handler);
