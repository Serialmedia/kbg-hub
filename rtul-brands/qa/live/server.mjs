// Serves a folder the way Vercel will: clean addresses, no trailing slash, vercel.json's headers and redirects, 404.html,
// and the functions in api/ (their calls to Google go to the stand-in given as `google`).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { Readable } from 'node:stream';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.txt': 'text/plain', '.xml': 'application/xml', '.json': 'application/json' };
export function serve(folder, { google, port = 0 } = {}) {
  const root = path.resolve(folder), config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')), require = createRequire(import.meta.url), log = [];
  const realFetch = globalThis.fetch; globalThis.fetch = (url, options) => (String(url).startsWith('https://docs.google.com/') ? google(String(url), options) : realFetch(url, options));
  // Vercel's own converter turns vercel.json into its routing rules; an error here would stop a deployment.
  const { routes, error } = require('@vercel/routing-utils').getTransformedRoutes(config); if (error) throw new Error(JSON.stringify(error));
  const server = http.createServer(async (req, res) => {
    const host = (req.headers['x-test-host'] || req.headers.host || '').split(':')[0]; let [address, query] = req.url.split('?'); log.push(`${req.method} ${req.url}`);
    for (const rule of routes) {
      if (rule.dest && new RegExp(rule.src).test(address)) { address = rule.dest.split('?')[0]; continue; }        // a rewrite: another file answers, and still sees the address that was asked for
      const hit = new RegExp(rule.src).exec(address); if (!hit || !(rule.has || []).every((h) => h.type === 'host' && new RegExp('^' + h.value + '$').test(host))) continue;
      if (rule.status) { res.writeHead(rule.status, { location: rule.headers.Location.replace(/\$(\d)/g, (_, n) => hit[n] || '') + (query ? '?' + query : '') }); return res.end(); }
      if (rule.continue) for (const [k, v] of Object.entries(rule.headers)) res.setHeader(k, v);
    }
    if (address.startsWith('/api/') && fs.existsSync(path.join(root, address + '.mjs'))) {                    // a function in the newer style: a Request in, a Response out
      const chunks = []; for await (const c of req) chunks.push(c); const { default: fn } = await import(pathToFileURL(path.join(root, address + '.mjs')).href);
      const answer = await fn.fetch(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
      answer.headers.forEach((v, k) => k !== 'set-cookie' && res.setHeader(k, v)); if (answer.headers.getSetCookie().length) res.setHeader('set-cookie', answer.headers.getSetCookie()); res.writeHead(answer.status); return answer.body ? Readable.fromWeb(answer.body).pipe(res) : res.end();
    }
    if (address.startsWith('/api/')) {
      const name = address.slice(5), file = path.join(root, 'api', name + '.js');
      if (/^_/.test(name) || !/^[a-z]+$/.test(name) || !fs.existsSync(file)) { res.writeHead(404); return res.end('no such function'); }
      const chunks = []; for await (const c of req) chunks.push(c); const raw = Buffer.concat(chunks).toString();
      const type = req.headers['content-type'] || '';
      const call = Object.create(null); call.method = req.method; call.headers = req.headers;
      Object.defineProperty(call, 'body', { get() { if (/json/.test(type)) return JSON.parse(raw); if (/urlencoded/.test(type)) return Object.fromEntries(new URLSearchParams(raw)); return raw || undefined; } });
      res.status = (code) => { res.statusCode = code; return res; }; res.json = (value) => { res.setHeader('content-type', 'application/json; charset=utf-8'); res.end(JSON.stringify(value)); return res; };
      try { await require(file)(call, res); } catch (e) { console.log('FUNCTION CRASHED', e); res.writeHead(500); res.end('crash'); } return;
    }
    const tries = address === '/' ? ['/index.html'] : [address, address + '.html', address + '/index.html'];
    for (const t of tries) { const f = path.join(root, decodeURIComponent(t)); if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile() && !/^\/api\/|vercel\.json$/.test(t)) {
      const data = fs.readFileSync(f), type = TYPES[path.extname(f)] || 'application/octet-stream', range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''); res.setHeader('content-type', type); res.setHeader('accept-ranges', 'bytes');
      if (range) { const a = range[1] ? +range[1] : data.length - +range[2], b = range[1] && range[2] ? Math.min(+range[2], data.length - 1) : data.length - 1; res.writeHead(206, { 'content-range': `bytes ${a}-${b}/${data.length}`, 'content-length': b - a + 1 }); return res.end(data.subarray(a, b + 1)); }
      res.setHeader('content-length', data.length); return res.end(data); } }
    res.writeHead(404, { 'content-type': TYPES['.html'] }); res.end(fs.readFileSync(path.join(root, '404.html')));
  });
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done({ url: `http://127.0.0.1:${server.address().port}`, log, close: () => { globalThis.fetch = realFetch; server.close(); } })));
}
