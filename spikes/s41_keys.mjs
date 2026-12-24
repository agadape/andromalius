// S41: looks for any secret of spikes/.env in the files about to be published. Prints counts only.
import { readFileSync, readdirSync } from 'node:fs'; import { join } from 'node:path';
const env = readFileSync(new URL('./.env', import.meta.url), 'utf8').split(/\r?\n/).map(l => l.match(/^\s*(\w*(?:KEY|SECRET|TOKEN|MNEMONIC)\w*)\s*=\s*["']?([^"'\s]+)/)).filter(Boolean).map(m => m[2].replace(/^0x/, '')).filter(v => v.length > 15);
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]); const files = walk(process.argv[2]); let hits = 0;
for (const f of files) { const t = readFileSync(f, 'latin1').toLowerCase(); for (const k of env) if (t.includes(k.toLowerCase())) { hits++; console.log('HIT', f); } }
console.log('files', files.length, 'secrets checked', env.length, 'hits', hits); if (hits || !env.length) process.exit(1);
