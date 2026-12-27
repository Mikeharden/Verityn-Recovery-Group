// Database driver: Supabase PostgREST or Vercel Blob (shared durable storage),
// with better-sqlite3 local file for development.
import Database from 'better-sqlite3';
import { AsyncLocalStorage } from 'node:async_hooks';
import { put as blobPut, BlobPreconditionFailedError } from '@vercel/blob';
import { randomBytes } from 'crypto';
import fs from 'node:fs';
import path from 'node:path';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN;
const BLOB_PATH = process.env.BLOB_DB_PATH || 'vr-db.json';
const SQLITE_PATH = process.env.SQLITE_PATH || path.join(process.cwd(), 'data', 'verityn.db');

// Blob storage is used automatically on Vercel when the project has a store linked.
// Anywhere else it is opt-in (set BLOB_DB_PATH) so that a developer's .env.local
// can never write local test data into the shared production database file.
const USE_BLOB = Boolean(BLOB_TOKEN) && (Boolean(process.env.VERCEL) || Boolean(process.env.BLOB_DB_PATH));

export const storageKind = () =>
  SUPABASE_URL && SERVICE_KEY ? 'supabase' : USE_BLOB ? 'blob' : 'sqlite';
export const isDurable = () => Boolean((SUPABASE_URL && SERVICE_KEY) || USE_BLOB);

let sqlite = null;

function ensureSqlite() {
  if (sqlite) return sqlite;
  const dir = path.dirname(SQLITE_PATH);
  try { fs.mkdirSync(dir, { recursive: true }); } catch {}
  sqlite = new Database(SQLITE_PATH);
  sqlite.pragma('journal_mode = WAL');
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      status TEXT NOT NULL DEFAULT 'active',
      email_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tokens (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT
    );
    CREATE TABLE IF NOT EXISTS cases (
      user_id TEXT PRIMARY KEY,
      config TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS audit (
      id TEXT PRIMARY KEY,
      actor TEXT,
      action TEXT,
      target TEXT,
      detail TEXT,
      created_at TEXT
    );
  `);
  return sqlite;
}

// ---------- Supabase PostgREST ----------

async function rest(table, method, opts = {}) {
  if (!SUPABASE_URL || !SERVICE_KEY) throw new Error('Supabase not configured');
  const base = SUPABASE_URL.replace(/\/$/, '');
  let url = `${base}/rest/v1/${table}`;
  const qs = [];
  if (opts.eq) for (const [k, v] of Object.entries(opts.eq)) qs.push(`${k}=eq.${encodeURIComponent(v)}`);
  if (opts.gt) for (const [k, v] of Object.entries(opts.gt)) qs.push(`${k}=gt.${encodeURIComponent(v)}`);
  if (opts.order) qs.push(`order=${opts.order}`);
  if (opts.limit !== undefined) qs.push(`limit=${opts.limit}`);
  if (qs.length) url += '?' + qs.join('&');
  const prefer = [
    opts.mergeDuplicates ? 'resolution=merge-duplicates' : null,
    opts.returnRep || method === 'POST' ? 'return=representation' : 'return=minimal',
  ].filter(Boolean).join(',');
  const headers = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
    Prefer: prefer,
  };
  const res = await fetch(url, {
    method,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Supabase ${method} ${table}: ${res.status} ${txt}`);
  }
  if (method === 'DELETE' || res.status === 204) return [];
  return res.json();
}

function makeRestStore() {
  return {
    kind: 'supabase',
    find: async (table, opts = {}) => (await rest(table, 'GET', opts)) || [],
    get: async (table, key, val) => ((await rest(table, 'GET', { eq: { [key]: val }, limit: 1 })) || [])[0] || null,
    insert: async (table, row, conflictKey) =>
      ((await rest(table, 'POST', { body: row, mergeDuplicates: Boolean(conflictKey), returnRep: true })) || [])[0] || row,
    update: async (table, key, val, fields) =>
      ((await rest(table, 'PATCH', { eq: { [key]: val }, body: fields, returnRep: true })) || [])[0] || null,
    remove: async (table, key, val) => { await rest(table, 'DELETE', { eq: { [key]: val } }); },
    removeWhere: async (table, eq = {}) => { await rest(table, 'DELETE', { eq }); },
  };
}

// ---------- SQLite (local dev) ----------

function makeSqliteStore(db) {
  return {
    kind: 'sqlite',
    find: async (table, { eq = {}, gt = {}, order, limit } = {}) => {
      const where = Object.keys(eq).map((k) => `${k} = ?`).concat(Object.keys(gt).map((k) => `${k} > ?`));
      let sql = `SELECT * FROM ${table}`;
      const vals = Object.values(eq).concat(Object.values(gt));
      if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
      if (order) {
        const [col, dir] = order.split('.');
        sql += ` ORDER BY ${col} ${dir === 'desc' ? 'DESC' : 'ASC'}`;
      }
      if (limit !== undefined) { sql += ' LIMIT ?'; vals.push(limit); }
      return db.prepare(sql).all(...vals);
    },
    get: async (table, key, val) => db.prepare(`SELECT * FROM ${table} WHERE ${key} = ?`).get(val) || null,
    insert: async (table, row, conflictKey) => {
      const cols = Object.keys(row);
      let sql = `INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`;
      if (conflictKey) {
        sql += ` ON CONFLICT(${conflictKey}) DO UPDATE SET ${cols
          .filter((c) => c !== conflictKey)
          .map((c) => `${c} = excluded.${c}`)
          .join(', ')}`;
      }
      db.prepare(sql).run(...cols.map((c) => row[c]));
      return row;
    },
    update: async (table, key, val, fields) => {
      const cols = Object.keys(fields);
      if (!cols.length) return db.prepare(`SELECT * FROM ${table} WHERE ${key} = ?`).get(val) || null;
      db.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE ${key} = ?`)
        .run(...cols.map((c) => fields[c]), val);
      return db.prepare(`SELECT * FROM ${table} WHERE ${key} = ?`).get(val) || null;
    },
    remove: async (table, key, val) => { db.prepare(`DELETE FROM ${table} WHERE ${key} = ?`).run(val); },
    removeWhere: async (table, eq = {}) => {
      const keys = Object.keys(eq);
      if (!keys.length) return;
      db.prepare(`DELETE FROM ${table} WHERE ${keys.map((k) => `${k} = ?`).join(' AND ')}`)
        .run(...keys.map((k) => eq[k]));
    },
  };
}

// ---------- Vercel Blob (shared durable JSON document) ----------
//
// The whole database is one JSON document. Rules that keep it safe on a serverless
// platform where several requests may run at once:
//   * Reads never write anything back.
//   * Reads bypass the CDN copy, so they never return a version older than the
//     last write (the CDN can serve a stale copy for several seconds otherwise).
//   * All changes made during one request are collected in a request session and
//     written exactly once, before the response is sent (see flushStorage).
//   * That write is conditional on the version the request read, so a request that
//     worked from an outdated copy is refused instead of overwriting newer data.

// Thrown when another request saved a newer version first.
export class StorageConflictError extends Error {
  constructor() {
    super('Someone else just saved changes. Please try again.');
    this.name = 'StorageConflictError';
  }
}

const storageSession = new AsyncLocalStorage();

function openSession() {
  return { loaded: false, loading: null, data: null, etag: undefined, dirty: false };
}

function blobReadUrl() {
  // Same URL scheme the @vercel/blob SDK derives from a read-write token.
  const storeId = String(BLOB_TOKEN).split('_')[3] || '';
  if (!storeId) throw new Error('BLOB_READ_WRITE_TOKEN is not a Vercel Blob read-write token.');
  // "?cache=0" makes the CDN skip its cached copy and fetch the stored object.
  return `https://${storeId}.private.blob.vercel-storage.com/${BLOB_PATH}?cache=0`;
}

async function blobLoad() {
  const res = await fetch(blobReadUrl(), {
    headers: { Authorization: `Bearer ${BLOB_TOKEN}` },
    cache: 'no-store',
  });
  if (res.status === 404) return { data: emptyData(), etag: undefined };
  if (!res.ok) throw new Error(`Could not read the database file (${res.status}).`);
  let parsed;
  try { parsed = await res.json(); }
  catch { throw new Error('The database file is not valid JSON.'); }
  // Reads return a weak ETag (W/"..."); a conditional write needs the strong form.
  const etag = (res.headers.get('etag') || '').replace(/^W\//, '');
  return { data: { ...emptyData(), ...parsed }, etag: etag || undefined };
}

async function loadSession(session) {
  // Concurrent calls in one request (e.g. Promise.all) share a single read.
  if (!session.loading) {
    session.loading = (async () => {
      const { data, etag } = await blobLoad();
      session.data = data;
      session.etag = etag;
      session.loaded = true;
    })();
  }
  await session.loading;
}

async function flushSession(session) {
  if (!session.dirty) return;
  try {
    const saved = await blobPut(BLOB_PATH, JSON.stringify(session.data), {
      access: 'private', token: BLOB_TOKEN, contentType: 'application/json',
      addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 0,
      // Only overwrite the exact version this request read.
      ...(session.etag ? { ifMatch: session.etag } : {}),
    });
    session.etag = (saved && saved.etag) || session.etag;
    session.dirty = false;
  } catch (err) {
    if (err instanceof BlobPreconditionFailedError) throw new StorageConflictError();
    throw err;
  }
}

// Runs a handler with its own storage session so that every database call it makes
// reads the same copy and shares a single write.
export function withStorage(handler) {
  return (req, res) => storageSession.run(openSession(), () => handler(req, res));
}

// Writes any pending changes. Called by send() so nothing is confirmed to the
// client before it is safely stored.
export async function flushStorage() {
  const session = storageSession.getStore();
  if (session) await flushSession(session);
}

function emptyData() {
  return { users: [], sessions: [], tokens: [], cases: [], audit: [] };
}

function makeBlobStore(data, markDirty) {
  const rows = (table) => {
    if (!Array.isArray(data[table])) data[table] = [];
    return data[table];
  };
  const match = (row, eq = {}, gt = {}) =>
    Object.entries(eq).every(([k, v]) => row[k] === v) &&
    Object.entries(gt).every(([k, v]) => String(row[k] ?? '') > String(v));
  return {
    kind: 'blob',
    find: async (table, { eq = {}, gt = {}, order, limit } = {}) => {
      let list = rows(table).filter((r) => match(r, eq, gt));
      if (order) {
        const [col, dir] = order.split('.');
        list = list.slice().sort((a, b) =>
          String(a[col] ?? '').localeCompare(String(b[col] ?? '')) * (dir === 'desc' ? -1 : 1)
        );
      }
      return limit !== undefined ? list.slice(0, limit) : list;
    },
    get: async (table, key, val) => rows(table).find((r) => r[key] === val) || null,
    insert: async (table, row, conflictKey) => {
      const arr = rows(table);
      if (conflictKey) {
        const i = arr.findIndex((r) => r[conflictKey] === row[conflictKey]);
        if (i >= 0) { arr[i] = { ...arr[i], ...row }; markDirty(); return arr[i]; }
      }
      arr.push(row);
      markDirty();
      return row;
    },
    update: async (table, key, val, fields) => {
      const row = rows(table).find((r) => r[key] === val);
      if (!row) return null;
      Object.assign(row, fields);
      markDirty();
      return row;
    },
    remove: async (table, key, val) => {
      const kept = rows(table).filter((r) => r[key] !== val);
      if (kept.length !== rows(table).length) { data[table] = kept; markDirty(); }
    },
    removeWhere: async (table, eq = {}) => {
      const kept = rows(table).filter((r) => !match(r, eq));
      if (kept.length !== rows(table).length) { data[table] = kept; markDirty(); }
    },
  };
}

async function withBlob(fn) {
  const session = storageSession.getStore();
  if (session) {
    await loadSession(session);
    return fn(makeBlobStore(session.data, () => { session.dirty = true; }));
  }
  // Outside a request session (scripts, one-off imports): apply and save in one step.
  const oneOff = openSession();
  await loadSession(oneOff);
  const result = await fn(makeBlobStore(oneOff.data, () => { oneOff.dirty = true; }));
  await flushSession(oneOff);
  return result;
}

async function withDb(fn) {
  if (SUPABASE_URL && SERVICE_KEY) return fn(makeRestStore());
  if (USE_BLOB) return withBlob(fn);
  return fn(makeSqliteStore(ensureSqlite()));
}

export const getDb = async () => ({ storage: storageKind(), durable: isDurable() });
export const now = () => new Date().toISOString();
export const uid = () => randomBytes(16).toString('hex');
export const parseConfig = (v) => (typeof v === 'string' ? JSON.parse(v) : v);

const cleanUser = (r) => {
  if (!r) return null;
  const out = { ...r };
  delete out.password_hash;
  return out;
};

// ---------- users ----------

export const listUsers = async () =>
  withDb(async (s) => (await s.find('users', { order: 'created_at.desc' }))
    .map((r) => ({ ...cleanUser(r), email_verified: Boolean(r.email_verified) })));

export const getUserByEmail = async (email) =>
  withDb(async (s) => s.get('users', 'email', email));

export const getUserById = async (id) =>
  withDb(async (s) => s.get('users', 'id', id));

export const createUser = async (u) =>
  withDb(async (s) => s.insert('users', { ...u, email_verified: u.email_verified ? 1 : 0 }));

export const updateUser = async (id, fields) =>
  withDb(async (s) => s.update('users', 'id', id,
    Object.fromEntries(Object.entries(fields).map(([k, v]) =>
      [k, k === 'email_verified' ? (v ? 1 : 0) : v]))));

export const deleteUser = async (id) =>
  withDb(async (s) => s.remove('users', 'id', id));

// ---------- sessions ----------

export const createSession = async (sess) =>
  withDb(async (s) => s.insert('sessions', sess));

export const listActiveSessions = async () =>
  withDb(async (s) => s.find('sessions', { gt: { expires_at: now() } }));

export const getSession = async (hash) =>
  withDb(async (s) => s.get('sessions', 'token_hash', hash));

export const deleteSession = async (hash) =>
  withDb(async (s) => s.remove('sessions', 'token_hash', hash));

export const deleteSessionsForUser = async (userId) =>
  withDb(async (s) => s.removeWhere('sessions', { user_id: userId }));

// ---------- tokens ----------

export const createToken = async (t) =>
  withDb(async (s) => s.insert('tokens', t));

export const getToken = async (hash) =>
  withDb(async (s) => s.get('tokens', 'token_hash', hash));

export const markTokenUsed = async (hash) =>
  withDb(async (s) => s.update('tokens', 'token_hash', hash, { used_at: now() }));

export const deleteTokensForUser = async (userId) =>
  withDb(async (s) => s.removeWhere('tokens', { user_id: userId }));

// ---------- cases ----------

export const getCase = async (userId) =>
  withDb(async (s) => s.get('cases', 'user_id', userId));

export const listCases = async () =>
  withDb(async (s) => s.find('cases', { order: 'updated_at.desc' }));

export const saveCase = async ({ user_id, config, updated_at, updated_by }) =>
  withDb(async (s) => s.insert('cases', { user_id, config, updated_at, updated_by }, 'user_id'));

export const deleteCase = async (userId) =>
  withDb(async (s) => s.remove('cases', 'user_id', userId));

// ---------- audit ----------

export const listAudit = async (limitN = 200) =>
  withDb(async (s) => s.find('audit', { order: 'created_at.desc', limit: limitN }));

export const writeAudit = async (row) =>
  withDb(async (s) => s.insert('audit', row));
