// S41: every published file has to equal the local build, byte for byte.
import { readFileSync, readdirSync } from 'node:fs'; import { join, relative } from 'node:path';
const D = process.argv[2], walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]), bad = []; const files = walk(D);
await Promise.all(files.map(async f => { const p = relative(D, f).replaceAll('\\', '/'), r = await fetch(`https://andromalius.vercel.app/${p === 'index.html' ? '' : p}`), b = Buffer.from(await r.arrayBuffer()); if (r.status !== 200 || !b.equals(readFileSync(f))) bad.push([p, r.status]); }));
console.log('same', files.length - bad.length, 'of', files.length, bad);
