// Single serverless entry point for owner dashboard administration: /api/admin?action=...
import { getDb, createUser, deleteCase, deleteSessionsForUser, deleteTokensForUser,
  deleteUser, getUserByEmail, getUserById, listCases, listUsers, now, parseConfig, saveCase, uid, updateUser,
  withStorage } from './_db.js';
import { body, cleanText, originAllowed, send, validEmail } from './_http.js';
import { audit, hashPassword, limit, requireOwner } from './_auth.js';
import { PORTAL_DEFAULTS, PORTAL_PILLS, PORTAL_THEMES } from './_portal-defaults.js';

function personalize(config, user) {
  const cfg = JSON.parse(JSON.stringify(config));
  if (cfg.caseHeader) {
    if (cfg.caseHeader.email === PORTAL_DEFAULTS.caseHeader.email) cfg.caseHeader.email = user.email;
  }
  if (cfg.settings && Array.isArray(cfg.settings.rows)) {
    cfg.settings.rows = cfg.settings.rows.map((r) => {
      if (r.label === 'Name' && (!r.value || r.value === 'Client User')) return { ...r, value: user.name };
      if (r.label === 'Email' && (!r.value || r.value === 'client@example.com')) return { ...r, value: user.email };
      return r;
    });
  }
  if (cfg.cases && cfg.cases.sub === PORTAL_DEFAULTS.cases.sub) {
    cfg.cases.sub = `Every file linked to ${user.email}.`;
  }
  return cfg;
}

async function handler(req, res) {
  if (!originAllowed(req)) return send(res, 403, { error: 'Invalid request origin.' });
  const admin = await requireOwner(req, res);
  if (!admin) return;

  const url = new URL(req.url, 'http://localhost');
  const action = url.searchParams.get('action') || '';
  const db = await getDb();

  if (action === 'users' && req.method === 'GET') {
    const [users, cases] = await Promise.all([listUsers(), listCases()]);
    const byUser = new Map((cases || []).map((c) => [c.user_id, c]));
    return send(res, 200, {
      users: users.map((u) => {
        const c = byUser.get(u.id);
        return {
          ...u,
          case: c ? parseConfig(c.config) : personalize(JSON.parse(JSON.stringify(PORTAL_DEFAULTS)), u),
        };
      }),
      defaults: PORTAL_DEFAULTS,
      pills: PORTAL_PILLS,
      themes: PORTAL_THEMES,
    });
  }

  if (action === 'save-case' && req.method === 'POST') {
    const data = await body(req);
    const userId = cleanText(data.userId, 80);
    const target = await getUserById(userId);
    if (!target) return send(res, 404, { error: 'User not found.' });
    const config = data.config || {};
    await saveCase({
      user_id: userId,
      config: JSON.stringify(config, null, 2),
      updated_at: now(),
      updated_by: admin.id,
    });
    await audit(admin.id, 'case.saved', userId, `Dashboard saved for ${target.email}`);
    return send(res, 200, { ok: true, case: config });
  }

  if (action === 'create-user' && req.method === 'POST') {
    if (!(await limit(req, res, 'admin_create_user', 30, 3600))) return;
    const data = await body(req);
    const email = cleanText(data.email, 254).toLowerCase();
    const name = cleanText(data.name, 120);
    const password = typeof data.password === 'string' ? data.password : '';
    if (!validEmail(email)) return send(res, 400, { error: 'Enter a valid email address.' });
    if (name.length < 2) return send(res, 400, { error: 'Enter a name (at least 2 characters).' });
    if (password.length < 10) return send(res, 400, { error: 'Password must be at least 10 characters.' });
    if (await getUserByEmail(email)) return send(res, 409, { error: 'That email is already registered.' });
    const user = await createUser({
      id: uid(),
      email,
      name,
      password_hash: await hashPassword(password),
      role: 'member',
      status: 'active',
      email_verified: true,
      created_at: now(),
      last_login_at: null,
    });
    const cfg = personalize(JSON.parse(JSON.stringify(PORTAL_DEFAULTS)), user);
    await saveCase({
      user_id: user.id,
      config: JSON.stringify(cfg, null, 2),
      updated_at: now(),
      updated_by: admin.id,
    });
    await audit(admin.id, 'user.created', user.id, email);
    return send(res, 201, {
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      case: cfg,
    });
  }

  if (action === 'update-user' && req.method === 'POST') {
    const data = await body(req);
    const userId = cleanText(data.userId, 80);
    const target = await getUserById(userId);
    if (!target) return send(res, 404, { error: 'User not found.' });
    const email = cleanText(data.email, 254).toLowerCase();
    const name = cleanText(data.name, 120);
    if (!validEmail(email)) return send(res, 400, { error: 'Enter a valid email address.' });
    if (name.length < 2) return send(res, 400, { error: 'Enter a name (at least 2 characters).' });
    const dup = await getUserByEmail(email);
    if (dup && dup.id !== target.id) return send(res, 409, { error: 'That email is already registered.' });
    await updateUser(userId, { name, email });
    await audit(admin.id, 'user.updated', userId, `${target.email} -> ${email}`);
    return send(res, 200, { ok: true, user: { id: target.id, name, email, role: target.role } });
  }

  if (action === 'delete-user' && req.method === 'POST') {
    const userId = cleanText((await body(req)).userId, 80);
    const target = await getUserById(userId);
    if (!target) return send(res, 404, { error: 'User not found.' });
    if (target.id === admin.id) return send(res, 400, { error: 'You cannot delete your own account here.' });
    await deleteCase(userId);
    await deleteSessionsForUser(userId);
    await deleteTokensForUser(userId);
    await deleteUser(userId);
    await audit(admin.id, 'user.deleted', userId, target.email);
    return send(res, 200, { ok: true });
  }

  if (action === 'reset-password' && req.method === 'POST') {
    const data = await body(req);
    const userId = cleanText(data.userId, 80);
    const password = typeof data.password === 'string' ? data.password : '';
    const target = await getUserById(userId);
    if (!target) return send(res, 404, { error: 'User not found.' });
    if (password.length < 10) return send(res, 400, { error: 'Password must be at least 10 characters.' });
    await updateUser(userId, { password_hash: await hashPassword(password) });
    await deleteSessionsForUser(userId);
    await audit(admin.id, 'user.password_reset', userId, target.email);
    return send(res, 200, { ok: true });
  }

  return send(res, 404, { error: 'Unknown admin action.' });
}

export default withStorage(handler);
