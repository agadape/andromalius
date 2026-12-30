// Reads when a real Four.meme token paid its creator. Mainnet, read only: no wallet, no key, nothing is sent.
import { encodeFunctionData as enc, decodeFunctionResult as dec, parseAbi } from 'viem';
import { ARCHIVE } from './config.js';
import { replay } from './pulse.js';

const M3 = '0xcA11bde05977b3631167028862bE2a173976CA11', HELPER = '0xF251F83e40a78868FcfA3FA4599Dad6494E46034', WBNB = '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c'; // Multicall3 and Four.meme's own TokenManagerHelper3
const M = parseAbi(['struct C { address target; bool allowFailure; bytes callData; }', 'struct R { bool success; bytes returnData; }', 'function aggregate3(C[]) view returns (R[])', 'function getCurrentBlockTimestamp() view returns (uint256)', 'function getBlockNumber() view returns (uint256)']);
const T = parseAbi(['function quoteFounder() view returns (uint256)', 'function rateFounder() view returns (uint256)', 'function name() view returns (string)', 'function symbol() view returns (string)', 'function decimals() view returns (uint8)']);
const H = parseAbi(['function getTokenInfo(address) view returns (uint256 version, address tokenManager, address quote, uint256 lastPrice, uint256 tradingFeeRate, uint256 minTradingFee, uint256 launchTime, uint256 offers, uint256 maxOffers, uint256 funds, uint256 maxFunds, bool liquidityAdded)']);
const pause = ms => new Promise(ok => setTimeout(ok, ms));
export const DAY = 86400, STEP = 7, DAYS = 35; // the vaults on the token page also use seven-day steps

/** Many calls in one request. The public node refuses some of them when it is busy; only those are asked again. */
async function calls(list) {
  const out = Array(list.length); let left = list.map((_, i) => i);
  for (let round = 0; left.length; round++) {
    if (round > 6) throw new Error('busy'); if (round) await pause(500 * round);
    const got = await fetch(ARCHIVE, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(left.map(id => ({ jsonrpc: '2.0', id, method: 'eth_call', params: [{ to: list[id][0], data: list[id][1] }, list[id][2] ? '0x' + list[id][2].toString(16) : 'latest'] }))), signal: AbortSignal.timeout(15000) }).then(r => r.json()).catch(() => null);
    if (Array.isArray(got)) for (const g of got) if (g.result !== undefined) out[g.id] = g.result; else if (/revert/i.test(g.error?.message)) out[g.id] = '0x';
    left = left.filter(i => out[i] === undefined);
  }
  return out;
}
const word = x => x && x.length > 2 ? BigInt(x.slice(0, 66)) : 0n;
const text = (functionName, x) => { try { return dec({ abi: T, functionName, data: x }); } catch { return ''; } };

/** Returns { ok, name, unit, launch, now, total, points: [[days, paid], …], most } or { ok: false, why }. `most` is the day by which 90% had been paid. */
export async function readPayouts(token) {
  const own = f => [token, enc({ abi: T, functionName: f })];
  const [info, name, symbol, rate] = await calls([[HELPER, enc({ abi: H, functionName: 'getTokenInfo', args: [token] })], own('name'), own('symbol'), own('rateFounder')]);
  if (info === '0x') return { ok: false, why: 'unknown' };
  const [version, , quote, , , , launched] = dec({ abi: H, functionName: 'getTokenInfo', data: info }); if (!version) return { ok: false, why: 'unknown' };
  if (!word(rate)) return { ok: false, why: 'none' };
  let unit = 'BNB', scale = 1e18;
  if (BigInt(quote) && quote.toLowerCase() !== WBNB) { const [s, d] = await calls([[quote, enc({ abi: T, functionName: 'symbol' })], [quote, enc({ abi: T, functionName: 'decimals' })]]); unit = text('symbol', s).slice(0, 12) || 'tokens'; scale = 10 ** Number(word(d)); }
  const probe = enc({ abi: M, functionName: 'aggregate3', args: [[{ target: M3, allowFailure: false, callData: enc({ abi: M, functionName: 'getCurrentBlockTimestamp' }) }, { target: M3, allowFailure: false, callData: enc({ abi: M, functionName: 'getBlockNumber' }) }, { target: token, allowFailure: true, callData: own('quoteFounder')[1] }]] });
  const seen = []; // { t: time, b: block, v: paid until then }
  const look = async blocks => { const got = (await calls(blocks.map(b => [M3, probe, b]))).map(x => { const r = dec({ abi: M, functionName: 'aggregate3', data: x }); return { t: Number(word(r[0].returnData)), b: Number(word(r[1].returnData)), v: r[2].success ? Number(word(r[2].returnData)) / scale : 0 }; }); seen.push(...got); seen.sort((a, b) => a.t - b.t); return got; };
  const [now] = await look([0]), launch = Number(launched); if (!now.v) return { ok: false, why: 'unpaid' };
  // block times changed over the years, so a time is found by aiming, looking and aiming again
  const aim = t => { let i = seen.findIndex(p => p.t > t); if (i < 0) return now.b; const b = seen[i], a = seen[i - 1]; return Math.max(2e7, Math.round(a ? a.b + (b.b - a.b) * (t - a.t) / (b.t - a.t) : b.b - (b.t - t) / .45)); };
  const want = [0, 1 / 24, .25, .5, 1, 2, 3, 5, 7, 10, 14, 17, 21, 25, 28, 35].map(d => launch + d * DAY).filter(t => t < now.t);
  for (let i = 0; i < 6; i++) { const got = await look(want.map(aim)); if (got.every((p, n) => Math.abs(p.t - want[n]) < 90)) break; }
  const end = Math.min(now.t, launch + DAYS * DAY), shown = () => seen.filter(p => p.t >= launch - 90 && p.t <= end + 90);
  for (let i = 0; i < 2; i++) { // look closer where the most money arrived
    const s = shown(), top = s.at(-1).v || 1, gaps = s.slice(1).map((p, n) => ({ d: p.v - s[n].v, b: (p.b + s[n].b) >> 1, wide: p.b - s[n].b })).filter(g => g.d > top * .03 && g.wide > 400).sort((a, b) => b.d - a.d).slice(0, 12);
    if (!gaps.length) break; await look(gaps.map(g => g.b));
  }
  for (let i = 0; i < 2; i++) { // the moment 90% had been paid can be long after the days on show
    const k = seen.findIndex(p => p.v >= now.v * .9), a = seen[k - 1], b = seen[k]; if (!a || b.t - a.t < 1800) break;
    await look(Array.from({ length: 11 }, (_, n) => Math.round(a.b + (b.b - a.b) * (n + 1) / 12)));
  }
  const points = shown().map(p => [Math.max(0, (p.t - launch) / DAY), p.v]); if (points[0][0] > 0) points.unshift([0, 0]);
  const day = seen.find(p => p.v >= now.v * .9).t;
  return { ok: true, share: Number(word(rate)) / 100, token, name: (text('name', name) || text('symbol', symbol)).trim().slice(0, 40), unit, launch, now: now.t, total: now.v, most: Math.max(0, day - launch) / DAY, points: points.map(p => p.map(n => +n.toPrecision(7))) };
}

/** Paid to the creator by that day. */
export function paidBy(points, day) { let v = 0; for (let i = 0; i < points.length; i++) { const [d, x] = points[i]; if (d > day + .001) { const [d0, v0] = points[i - 1] ?? [0, 0]; return d === d0 ? x : v0 + (x - v0) * (day - d0) / (d - d0) * (day > d0); } v = x; } return v; }
/** What The Coil would have done with the same payments, after 0, 1, 2 … steps. */
export const coilOf = ({ points, share }) => Array.from({ length: DAYS / STEP + 1 }, (_, n) => replay(k => paidBy(points, k * STEP), n, share ?? 1));
/** The state on one day: the last step that has ended. */
export const onDay = (coil, day) => coil[Math.min(coil.length - 1, Math.floor(day / STEP + 1e-6))];
