// S66: the built page together with the real gift function, on this computer, so the guest wallet can be tried before publishing.
// First `npm run build` in andromalius/web, then node s66_local_guest.mjs [port] [folder of another build, to compare]
import http from 'node:http'; import { gzipSync } from 'node:zlib'; import { readFileSync, existsSync, statSync } from 'node:fs'; import { join, extname, normalize } from 'node:path'; import { fileURLToPath } from 'node:url';
process.loadEnvFile(new URL('./.env', import.meta.url)); process.env.PURSE_KEY ??= process.env.GUEST_PURSE_KEY;
const port = +(process.argv[2] ?? 5232), { POST } = await import('../andromalius/web/api/guest.js'), root = process.argv[3] ? normalize(process.argv[3]) : fileURLToPath(new URL('../andromalius/web/dist', import.meta.url)), kinds = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
http.createServer(async (q, r) => {
  const path = new URL(q.url, 'http://x').pathname;
  if (path === '/api/guest' && q.method === 'POST') { const parts = []; for await (const c of q) parts.push(c); const a = await POST(new Request(`http://${q.headers.host}/api/guest`, { method: 'POST', headers: { origin: q.headers.origin ?? '', host: q.headers.host }, body: Buffer.concat(parts) })), text = await a.text(); console.log('gift', a.status, text.slice(0, 120)); return r.writeHead(a.status, { 'content-type': 'application/json' }).end(text); }
  const file = join(root, normalize(path === '/' ? '/index.html' : path)); if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': kinds[extname(file)] ?? 'application/octet-stream', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'credentialless', 'cache-control': 'max-age=600', 'content-encoding': 'gzip' }).end(gzipSync(readFileSync(file)));
}).listen(port, '127.0.0.1', () => console.log('ready', port));
