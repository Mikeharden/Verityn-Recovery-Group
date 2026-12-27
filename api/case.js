// GET /api/case  -> own dashboard config
// GET /api/case?userId=...  -> admin/owner views a friend's dashboard config
import { getDb, getCase, getUserById, parseConfig, withStorage } from './_db.js';
import { cleanText, send, originAllowed } from './_http.js';
import { publicUser, requireOwner, requireUser } from './_auth.js';
import { PORTAL_DEFAULTS } from './_portal-defaults.js';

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
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed.' });

  const user = await requireUser(req, res);
  if (!user) return;

  const db = await getDb();
  const url = new URL(req.url, 'http://localhost');
  const requestedUser = cleanText(url.searchParams.get('userId') || '', 80);

  let target = user;
  let isAdminView = false;
  if (requestedUser && requestedUser !== user.id) {
    const owner = await requireOwner(req, res);
    if (!owner) return;
    target = await getUserById(requestedUser);
    if (!target) return send(res, 404, { error: 'User not found.' });
    isAdminView = true;
  }

  const row = await getCase(target.id);
  const config = row ? parseConfig(row.config) : null;
  const finalConfig = personalize(config || PORTAL_DEFAULTS, target);

  return send(res, 200, {
    case: finalConfig,
    user: publicUser(target),
    isAdminView,
  });
}

export default withStorage(handler);
