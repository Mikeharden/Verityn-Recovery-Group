// Shared HTTP helpers for serverless functions.
import { flushStorage, StorageConflictError } from './_db.js';

export const SESSION_COOKIE = 'vr_session';

export async function send(res, status, data, extraHeaders = {}) {
  // Store any pending database changes before confirming anything to the client,
  // so a failed save is reported instead of silently dropped.
  try {
    await flushStorage();
  } catch (err) {
    const conflict = err instanceof StorageConflictError;
    if (conflict) console.warn('storage conflict: a concurrent save was refused, client asked to retry');
    else console.error('storage write failed:', err);
    status = conflict ? 409 : 503;
    data = { error: conflict ? err.message : 'Storage is unavailable right now. Please try again.' };
    extraHeaders = {};
  }
  const body =
    data === null || data === undefined
      ? ''
      : typeof data === 'string'
      ? data
      : JSON.stringify(data);
  const headers = {
    'Content-Type': typeof data === 'string' ? 'text/plain; charset=utf-8' : 'application/json',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  };
  res.writeHead(status, headers);
  res.end(body);
}

export function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export async function body(req) {
  const raw = await readBody(req);
  if (!raw || !raw.trim()) return {};
  const ct = req.headers['content-type'] || '';
  if (ct.includes('application/json')) {
    try { return JSON.parse(raw); } catch { return {}; }
  }
  // form-encoded fallback
  const out = {};
  for (const pair of raw.split('&')) {
    const [k, v] = pair.split('=');
    if (k !== undefined) out[decodeURIComponent(k)] = decodeURIComponent(v || '');
  }
  return out;
}

export function cleanText(value, max) {
  if (value === null || value === undefined) return '';
  const s = String(value).trim();
  return max !== undefined ? s.slice(0, max) : s;
}

export function validEmail(email) {
  if (typeof email !== 'string') return false;
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email) && email.length <= 254;
}

export function originAllowed(req) {
  // Allow same-origin (including Vercel deployments) and localhost dev.
  // Tighten via env ALLOWED_ORIGINS if needed.
  const origin = req.headers.origin || req.headers.referer || '';
  const allowed = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!origin) return true; // server-to-server / curl
  let o;
  try { o = new URL(origin); } catch { return false; }
  if (allowed.length) {
    return allowed.some((a) => {
      try { return new URL(a).hostname === o.hostname; } catch { return a === origin; }
    });
  }
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(':')[0].trim();
  if (host && o.hostname === host) return true;
  return o.hostname === 'localhost' || o.hostname === '127.0.0.1';
}

export function parseBool(v) {
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}
