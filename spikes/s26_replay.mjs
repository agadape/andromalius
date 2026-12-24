// S26: can a page replay a real Four.meme token? Read only. Reads payouts from BSC mainnet, daily volume from GeckoTerminal,
// then asks: with four 7-day steps, how much royalty would still be in the vault when trading had practically ended?
import fs from 'fs'; import { createPublicClient, http, parseAbi } from 'viem'; import { bsc } from 'viem/chains';
const out = [], t0 = Date.now(), save = () => fs.writeFileSync('logs/s26_replay.json', JSON.stringify(out, null, 1)); const LIMIT = 270000;
const c = createPublicClient({ chain: bsc, transport: http('https://bsc-rpc.publicnode.com', { timeout: 15000 }) }), abi = parseAbi(['function quoteFounder() view returns (uint256)', 'function founder() view returns (address)', 'function name() view returns (string)']);
const T = JSON.parse(fs.readFileSync('logs/d2_tokens.json')).filter(t => t.bnb && +t.rateFounder > 0 && t.quoteFounder && t.age > 60);
let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; const pick = T.map(t => [rnd(), t]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
let cors = null; const g = async u => { for (let i = 0; i < 3; i++) { const r = await fetch(u, { headers: { origin: 'https://andromalius.vercel.app' }, signal: AbortSignal.timeout(12000) }).catch(() => null); if (r?.ok) { cors = r.headers.get('access-control-allow-origin'); return r.json(); } await new Promise(r => setTimeout(r, 9000)); } return null; };
let fail = 0; const wait = () => new Promise(r => setTimeout(r, 2200));
for (const t of pick) { if (Date.now() - t0 > LIMIT) break;
  const b = 'https://api.geckoterminal.com/api/v2/networks/bsc/', p = await g(`${b}tokens/${t.tokenAddress}/pools`); await wait(); const id = p?.data?.[0]?.attributes?.address; if (!id) { fail++; continue; }
  const o = await g(`${b}pools/${id}/ohlcv/day?limit=1000`); await wait(); const k = o?.data?.attributes?.ohlcv_list?.sort((a, b) => a[0] - b[0]); const tot = k?.reduce((a, x) => a + x[5], 0); if (!tot) { fail++; continue; }
  let paid; try { paid = Number(await c.readContract({ address: t.tokenAddress, abi, functionName: 'quoteFounder' })) / 1e18; } catch { paid = t.quoteFounder / 1e18; }
  const s = k[0][0]; let run = 0, end = 0; for (const x of k) { run += x[5]; if (run >= tot * .95) { end = Math.floor((x[0] - s) / 86400) + 1; break; } } // the day by which 95% of all volume had happened
  // Coil rule: a quarter of everything received unlocks at each of four 7-day steps. No objections assumed.
  const steps = Math.min(4, Math.floor(end / 7)); out.push({ token: t.tokenAddress, name: t.shortName, paid, days95: end, heldAt95: 1 - steps / 4, day1: k.filter(x => x[0] < s + 86400).reduce((a, x) => a + x[5], 0) / tot }); save(); }
const med = (a, p = .5) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))], sum = a => a.reduce((x, y) => x + y, 0);
console.log('replayed', out.length, 'failed', fail, 'gecko CORS header', cors, 'seconds', Math.round((Date.now() - t0) / 1000));
console.log('day when 95% of volume was done: p25', med(out.map(x => x.days95), .25), 'median', med(out.map(x => x.days95)), 'p75', med(out.map(x => x.days95), .75));
console.log('ended before the first 7-day step:', out.filter(x => x.days95 < 7).length, 'of', out.length);
const P = sum(out.map(x => x.paid)); console.log('creators received', P.toFixed(1), 'BNB; approx still held at that day', sum(out.map(x => x.paid * .95 * x.heldAt95)).toFixed(1), 'BNB');
for (const x of [...out].sort((a, b) => b.paid - a.paid).slice(0, 8)) console.log(x.token, x.name, x.paid.toFixed(2), 'BNB, 95% by day', x.days95, 'day1', x.day1.toFixed(2)); process.exit(0);
