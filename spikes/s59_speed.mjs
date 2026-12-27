// S59: how long the page needs to read the chain. node s59_speed.mjs <list|token> <url> [times]
import { spawnSync } from 'node:child_process'; import { mkdirSync } from 'node:fs'; import { tmpdir } from 'node:os';
const [what, url, times = 3] = process.argv.slice(2), S = '0x15d2963382c65e200Dc7C0ffc25DD8607D3e834F', out = `${tmpdir()}/s59-${process.pid}`; mkdirSync(out, { recursive: true });
const hash = what === 'list' ? 'held' : S, there = what === 'list' ? '#panel .toks:not(.blank)' : '#facts dl';
const js = `t=const a=performance.now();location.hash='${hash}';while(!$('${there}')&&performance.now()-a<40000)await w(50);return Math.round(performance.now()-a)`;
for (let i = 0; i < +times; i++) console.log(what, spawnSync('node', ['s40_look.mjs', out, '1440', '810', url, js], { cwd: import.meta.dirname, encoding: 'utf8' }).stdout.trim().replace(/\n.*errors/s, ' ms, errors'));
