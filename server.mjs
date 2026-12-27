import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
const { pathToFileURL } = url;

const ROOT = process.cwd();
const PORT = process.env.PORT || 3111;

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function filePath(reqUrl) {
  let p = decodeURIComponent(url.parse(reqUrl).pathname);
  if (p === '/' || p === '/index.html') return path.join(ROOT, 'index.html');
  if (p.startsWith('/api/')) return null;
  return path.join(ROOT, p);
}

function dispatchApi(req, res) {
  // /api/auth/:action -> api/auth/[action].js
  // /api/case -> api/case.js
  // /api/admin?action=... -> api/admin.js
  let rel = url.parse(req.url).pathname.slice('/api/'.length);
  let target = rel;
  const m = rel.match(/^auth\/(.+)$/);
  if (m) target = 'auth/[action]';
  const file = path.join(ROOT, 'api', target + '.js');
  if (!fs.existsSync(file)) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }
  import(pathToFileURL(file).href).then(({ default: handler }) =>
    Promise.resolve(handler(req, res))
  ).catch((err) => {
    console.error(err);
    if (res.headersSent || res.writableEnded) return;
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Internal error' }));
  });
}

function serveFile(req, res) {
  const p = filePath(req.url);
  if (!p) return dispatchApi(req, res);
  fs.stat(p, (err, stat) => {
    if (err || !stat.isFile()) {
      // fallback to index.html for SPA-like routes
      const idx = path.join(ROOT, 'index.html');
      fs.readFile(idx, (e2, data) => {
        if (e2) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': mime['.html'] });
        res.end(data);
      });
      return;
    }
    const ext = path.extname(p).toLowerCase();
    fs.readFile(p, (e, data) => {
      if (e) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Server error');
        return;
      }
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
      res.end(data);
    });
  });
}

const server = http.createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  const parsed = url.parse(req.url);
  if (parsed.pathname.startsWith('/api/')) {
    dispatchApi(req, res);
  } else {
    serveFile(req, res);
  }
});

server.listen(PORT, () => console.log(`Verityn Recovery Group running at http://localhost:${PORT}`));
