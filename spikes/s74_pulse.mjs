// S74: how much royalty still arrives in each week after launch? Real Four.meme tokens, BSC mainnet, read only.
// node s74_pulse.mjs <how many> <seed>
import fs from 'node:fs'; import { readPayouts, paidBy } from '../andromalius/web/src/replay.js';
const N = +process.argv[2], end = Date.now() + 95000, now = Date.now() / 1000; let seed = +(process.argv[3] ?? 7); const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const raw = JSON.parse(fs.readFileSync(new URL('./logs/d2_tokens.json', import.meta.url))), flat = Array.isArray(raw) ? raw : Object.values(raw).flat(), all = [...new Set(flat.map(x => String(x.address ?? x.token ?? x.tokenAddress ?? x)).filter(a => /^0x[0-9a-fA-F]{40}$/.test(a)))];
for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
const rows = [], skipped = {}; let next = 0;
await Promise.all(Array.from({ length: 5 }, async () => { while (rows.length < N && next < all.length && Date.now() < end) { const a = all[next++]; try { const r = await readPayouts(a); if (!r.ok) { skipped[r.why] = (skipped[r.why] ?? 0) + 1; continue; } if (now - r.launch < 28 * 86400) { skipped.young = (skipped.young ?? 0) + 1; continue; }
  const at = [0, 7, 14, 21, 28].map(d => paidBy(r.points, d)); rows.push({ a, name: r.name, unit: r.unit, total: at[4], week: [1, 2, 3, 4].map(i => (at[i] - at[i - 1]) / (at[4] || 1)), sofar: [2, 3, 4].map(i => (at[i] - at[i - 1]) / (at[i - 1] || 1)) }); } catch (e) { skipped[e.message] = (skipped[e.message] ?? 0) + 1; } } }));
const p = x => (100 * x).toFixed(1).padStart(6); console.log('of', all.length, 'read', rows.length, 'skipped', JSON.stringify(skipped)); console.log('share of the first four weeks that came in week 1, 2, 3, 4'); for (const r of rows.sort((x, y) => y.total - x.total)) console.log(r.week.map(p).join(' '), '|', r.total.toPrecision(3).padStart(8), r.unit, '|', r.name.slice(0, 20), r.a);
for (const x of [.01, .02, .05, .1]) console.log(`weeks 2-4 with at least ${x * 100}% of all earlier royalty:`, [0, 1, 2].map(i => rows.filter(r => r.sofar[i] >= x).length).join(' / '), 'of', rows.length);
fs.writeFileSync(new URL('./logs/s74_pulse.json', import.meta.url), JSON.stringify(rows)); process.exit(0);
