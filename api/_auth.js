// Auth primitives: scrypt hashing, SHA-256 HTTP-only sessions, RBAC, rate limits, audit.
import { createHash, randomBytes, scryptSync } from 'crypto';
import { SESSION_COOKIE, send } from './_http.js';
import { getSession, getUserById, writeAudit } from './_db.js';

export const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const uid = () => randomBytes(16).toString('hex');
export const now = () => new Date().toISOString();

const SALT_BYTES = 16;
const KEY_BYTES = 32;
const SCRYPT_COST = Math.pow(2, 14);

export async function hashPassword(password) {
  const salt = randomBytes(SALT_BYTES).toString('hex');
  const derived = scryptSync(password, Buffer.from(salt, 'hex'), KEY_BYTES, {
    N: SCRYPT_COST,
    r: 8,
    p: 1,
    maxmem: 128 * 1024 * 1024,
  });
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith('scrypt:')) return false;
  const [, saltHex, derivedHex] = stored.split(':');
  try {
    const derived = scryptSync(password, Buffer.from(saltHex, 'hex'), KEY_BYTES, {
      N: SCRYPT_COST,
      r: 8,
      p: 1,
      maxmem: 128 * 1024 * 1024,
    });
    return derived.toString('hex') === derivedHex;
  } catch {
    return false;
  }
}

export async function startSession(userId, res) {
  const token = randomToken();
  const hash = sha(token);
  return { token, hash, expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() };
}

export function endSession(res) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

export async function currentUser(req) {
  const cookie = req.headers.cookie || '';
  const match = cookie.match(new RegExp('(?:^|;\\s*)' + SESSION_COOKIE + '=([^;]+)'));
  if (!match) return null;
  const tokenHash = sha(match[1]);
  const session = await getSession(tokenHash);
  if (!session) return null;
  try {
    if (new Date(session.expires_at) < new Date()) return null;
  } catch {}
  return getUserById(session.user_id);
}

export function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    status: u.status,
    email_verified: Boolean(u.email_verified),
  };
}

export async function requireUser(req, res) {
  const user = await currentUser(req);
  if (!user) {
    send(res, 401, { error: 'Sign in to continue.' });
    return null;
  }
  return user;
}

export async function requireAdmin(req, res) {
  const user = await requireUser(req, res);
  if (!user) return null;
  if (user.role !== 'admin' && user.role !== 'owner') {
    send(res, 403, { error: 'Administrator access required.' });
    return null;
  }
  return user;
}

export async function requireOwner(req, res) {
  const user = await requireUser(req, res);
  if (!user) return null;
  if (user.role !== 'owner') {
    send(res, 403, { error: 'Owner access required.' });
    return null;
  }
  return user;
}

const buckets = new Map();

export async function limit(req, res, bucket, max, windowSec) {
  const key = `${bucket}:${ipKey(req)}`;
  const nowMs = Date.now();
  const win = windowSec * 1000;
  let rec = buckets.get(key);
  if (!rec || nowMs - rec.reset > win) {
    rec = { count: 0, reset: nowMs };
    buckets.set(key, rec);
  }
  rec.count += 1;
  if (rec.count > max) {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil((rec.reset + win - nowMs) / 1000))));
    send(res, 429, { error: 'Too many requests. Try again later.' });
    return false;
  }
  return true;
}

function ipKey(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (fwd) return fwd.split(',')[0].trim();
  return req.socket ? (req.socket.remoteAddress || 'unknown') : 'unknown';
}

export async function audit(actor, action, target, detail = '') {
  // Best-effort audit log; storage errors never fail the primary action.
  try {
    await writeAudit({ id: uid(), actor, action, target, detail, created_at: now() });
  } catch (err) {
    console.error('audit write failed:', err);
  }
}

export async function deliverEmail({ to, subject, text, devPath }) {
  // When Resend is configured (RESEND_API_KEY + RESEND_FROM), send a real email
  // with a full link. Otherwise fall back to printing the link in the server log
  // and returning it to the client for on-screen verification.
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (apiKey && from) {
    const base = (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
    const link = devPath ? base + devPath : '';
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to,
          subject,
          text: `${text}${link ? '\n\nOpen this link: ' + link : ''}`,
        }),
      });
      if (!res.ok) throw new Error(`Resend responded ${res.status}`);
      return { ok: true };
    } catch (err) {
      console.error('email delivery failed:', err);
      // fall through to the log so the link is never lost
    }
  }
  const line = `[email] to:${to} subject:${subject}\n${text}\ndevPath:${devPath || '-'}`;
  try { console.log(line); } catch {}
  return { ok: true, devPath };
}

