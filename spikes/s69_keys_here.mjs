// S69: gives out Zama's real public keys from files on this computer, over HTTPS and with Amazon's headers, so two builds can be compared at one network speed.
// node s69_keys_here.mjs <folder with the files, named kind_id, and cert.pem + key.pem> <port>
import https from 'node:https'; import { readFileSync, existsSync } from 'node:fs';
const [dir, port] = process.argv.slice(2);
https.createServer({ cert: readFileSync(`${dir}/cert.pem`), key: readFileSync(`${dir}/key.pem`) }, (q, r) => {
  const [kind, name] = q.url.split('/').slice(-2), f = `${dir}/${kind}_${name}`; if (!/^\w+$/.test(kind + name) || !existsSync(f)) return r.writeHead(404).end();
  const b = readFileSync(f); console.log(q.method, kind, b.length); r.writeHead(200, { 'access-control-allow-origin': '*', 'content-length': b.length, 'last-modified': 'Tue, 28 Oct 2025 16:39:48 GMT', etag: `"${name.slice(-6)}"`, 'accept-ranges': 'bytes', vary: 'Origin' }).end(q.method === 'HEAD' ? undefined : b);
}).listen(+port, '127.0.0.1', () => console.log('ready'));
