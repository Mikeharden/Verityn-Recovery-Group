// GET /api/health -> simple storage status
import { getDb, storageKind, isDurable, listUsers, listCases, listActiveSessions, listAudit } from './_db.js';
import { send, originAllowed } from './_http.js';

export default async function handler(req, res) {
  if (!originAllowed(req)) return send(res, 403, { error: 'Invalid request origin.' });
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed.' });
  try {
    await getDb();
    const durable = isDurable();
    const [users, cases, sessions, audit] = await Promise.all([listUsers(), listCases(), listActiveSessions(), listAudit(200)]);
    return send(res, 200, {
      ok: true,
      storage: storageKind(),
      durable,
      stats: {
        users: users.length,
        verifiedUsers: users.filter((u) => u.email_verified).length,
        activeSessions: sessions.length,
        publishedContent: 0,
        draftContent: 0,
        messages: 0,
        auditEntries: audit.length,
      },
    });
  } catch (err) {
    return send(res, 500, { error: String(err) });
  }
}
