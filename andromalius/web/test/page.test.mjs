import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outcomes } from '../src/past.js';
import { calendar } from '../src/calendar.js';
import { need, proven, guess } from '../src/odds.js';
import { helpers, explain } from '../src/chain.js';
import { TransactionRejectedRpcError, InsufficientFundsError } from 'viem';
import { recall, remember, forget } from '../src/kept.js';
import { POST } from '../api/guest.js';
import { privateKeyToAccount } from 'viem/accounts';
import { give, PER_HOUR } from '../api/_purse.js';

const R = 3, O = 4, run = (states, now = {}) => outcomes(states.map((state, i) => ({ id: i + 1, state, closedAt: 9, end: 8 })), { last: states.length, pending: 0n, delays: 0, ...now }).map(r => r.what).reverse().join(' ');
test('how much one answer helps a guess, tried on every possible vote', () => {
  for (let n = 5; n <= 12; n++) for (let owned = 0; owned < n; owned++) {
    const real = n - owned; let best = 0;
    for (let x = 0; x <= owned; x++) {
      const seen = [[0, 0], [0, 0]]; // answer, then the ballot of the holder we look at
      for (let mask = 0; mask < 1 << real; mask++) seen[+(x + mask.toString(2).replaceAll('0', '').length >= need(n))][mask & 1]++;
      best = Math.max(best, seen.reduce((sum, s) => sum + Math.max(...s), 0) / 2 ** real);
    }
    assert.ok(Math.abs(guess(n, owned) - best) < 1e-12, `${n} wallets, ${owned} of the creator`);
  }
});
test('newest first', () => assert.deepEqual(outcomes([{ id: 1, state: R, closedAt: 1 }, { id: 2, state: O, closedAt: 1 }], { last: 2, delays: 1 }).map(r => r.id), [2, 1]));
test('one delay is followed by a normal release', () => assert.equal(run([O, R]), 'delayed passed'));
test('two delays, the next release has no round', () => assert.equal(run([O, O], { delays: 0 }), 'delayed delayed forced'));
test('two delays, the creator has not asked again yet', () => assert.equal(run([O, O], { delays: 2 }), 'delayed delayed'));
test('two delays and then a normal round', () => assert.equal(run([O, O, R]), 'delayed delayed forced passed'));
test('four delays in a row hide a release after each pair', () => assert.equal(run([O, O, O, O], { delays: 2 }), 'delayed delayed forced delayed delayed'));
test('a verdict that is not applied yet is not told', () => assert.equal(run([R, O], { pending: 5n }), 'passed'));
test('why a release went through', () => assert.deepEqual(outcomes([{ id: 1, state: R, closedAt: 0 }, { id: 2, state: R, closedAt: 5, blank: true }], { last: 2, delays: 0 }).map(r => r.what), ['few', 'late']));
test('nothing yet', () => assert.equal(run([]), ''));

test('a token name cannot add lines to the calendar', () => {
  const f = calendar([{ id: 'x', at: 1798684982, title: 'Bad\r\nEND:VEVENT\r\nBEGIN:VEVENT; a, b\\', about: 'é'.repeat(90) }], 'https://example.org/#x', 1798100000), lines = f.split('\r\n');
  assert.equal(lines.filter(l => l === 'BEGIN:VEVENT').length, 1); assert.ok(lines.every(l => Buffer.byteLength(l) <= 75)); assert.ok(f.includes('Bad END:VEVENT BEGIN:VEVENT\\; a\\, b\\\\')); assert.ok(f.includes('DTSTART:20261231T024302Z')); assert.ok(!/[^\r]\n/.test(f));
});

test('what an answer proves: the formula against every possible vote', () => {
  for (let n = 5; n <= 12; n++) for (let owned = 0; owned < n; owned++) {
    const real = n - owned; let best = 0;
    for (let x = 0; x <= owned; x++) { // the creator's own objections
      let sure = 0;
      for (let mask = 0; mask < 1 << real; mask++) {
        const passed = m => x + m.toString(2).replaceAll('0', '').length >= need(n), said = passed(mask), fits = new Set();
        for (let other = 0; other < 1 << real; other++) if (passed(other) === said) fits.add(other & 1);
        if (fits.size === 1) sure++;
      }
      best = Math.max(best, sure / 2 ** real);
    }
    assert.equal(proven(n, owned), best, `${n} wallets, ${owned} of the creator`);
    assert.equal(proven(n, owned) > 0, owned >= helpers(BigInt(n), 1n, 1n), 'the token page says the same');
  }
});

// The gift of test BNB: everything that is refused before the chain is asked.
const post = (body, origin = 'https://site.test') => POST(new Request('https://site.test/api/guest', { method: 'POST', body, headers: { host: 'site.test', ...(origin ? { origin } : {}) } })).then(async r => [r.status, (await r.json()).error]);
const someone = '0x000000000000000000000000000000000000dEaD';
test('the gift answers this site only', async () => { assert.deepEqual(await post('{}', 'https://other.test'), [403, 'origin']); assert.deepEqual(await post('{}', ''), [403, 'origin']); });
test('the gift wants an address', async () => { for (const b of ['', 'null', '[]', '{}', '{"address":1}', '{"address":"0x12"}', 'x'.repeat(999)]) assert.deepEqual(await post(b), [400, 'address'], b.slice(0, 20)); });
test('without a key there is no gift', async () => assert.deepEqual(await post(JSON.stringify({ address: someone })), [503, 'closed']));
test('one connection gets six gifts an hour', async () => {
  const account = { address: someone }, rpc = 'http://127.0.0.1:1', at = now => give({ address: someone, ip: 'a', account, rpc, now, tries: 0 }).then(r => r[0]), all = await Promise.all(Array.from({ length: PER_HOUR + 1 }, () => at(1)));
  assert.deepEqual(all, [...Array(PER_HOUR).fill(503), 429]); assert.equal((await give({ address: someone, ip: 'b', account, rpc, now: 1, tries: 0 }))[0], 503); assert.equal(await at(3600e3 + 2), 503);
});

test('a full node does not stop the test BNB, the next node sends it', async () => {
  const real = globalThis.fetch, sent = [], account = privateKeyToAccount(`0x${'11'.repeat(32)}`), to = `0x${'5'.repeat(40)}`;
  globalThis.fetch = async (url, o) => {
    const node = String(url.url ?? url), q = JSON.parse(o.body), answer = ({ id, method, params }) => {
      const ok = result => ({ jsonrpc: '2.0', id, result });
      if (method === 'eth_sendRawTransaction') { sent.push(node); return node.includes('full') ? { jsonrpc: '2.0', id, error: { code: -32003, message: 'txpool is full' } } : ok(`0x${'ab'.repeat(32)}`); }
      return ok({ eth_chainId: '0x61', eth_getBalance: params?.[0]?.toLowerCase() === to ? '0x0' : '0xde0b6b3a7640000', eth_getTransactionCount: '0x7', eth_getBlockByNumber: { baseFeePerGas: '0x0', number: '0x1', timestamp: '0x1', transactions: [] } }[method] ?? '0x5f5e100');
    };
    return Response.json(Array.isArray(q) ? q.map(answer) : answer(q));
  };
  try { assert.deepEqual(await give({ address: to, ip: 'full', account, rpc: ['http://full.test', 'http://free.test'], tries: 1 }), [200, { hash: `0x${'ab'.repeat(32)}` }]); } finally { globalThis.fetch = real; }
  assert.deepEqual([sent[0].includes('full'), sent.at(-1).includes('free')], [true, true]);
});

// Numbers kept from an earlier visit.
const shelf = (full = false) => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error('full'); m.set(k, v); }, text: () => [...m.values()].join() }; };
const kept = n => ({ t: { ok: true, token: `0x${String(n).padStart(40, '0')}`, supply: 5n, past: new Map([[1, 2n]]) }, s: { at: 1000 + n, balance: 253800000000000n, round: null, history: [{ id: 1, counted: 7n }], mine: { tokens: 9n, locked: 8n, ballot: '0xsecret' } } });
test('kept numbers come back whole, without anything about the wallet', () => {
  const d = shelf(); assert.ok(remember(d, 'r', kept(1))); const [x] = recall(d, 'r');
  assert.equal(x.s.balance, 253800000000000n); assert.equal(x.s.history[0].counted, 7n); assert.equal(x.t.supply, 5n); assert.equal(x.s.mine, null); assert.equal(x.t.past, undefined); assert.ok(!/secret|locked/.test(d.text()));
});
test('six tokens are kept, the newest first, each once', () => { const d = shelf(); for (const n of [1, 2, 3, 4, 5, 6, 7, 3]) remember(d, 'r', kept(n)); assert.deepEqual(recall(d, 'r').map(x => x.s.at - 1000), [3, 7, 6, 5, 4, 2]); });
test('a token that is not held is forgotten, the others stay', () => { const d = shelf(); for (const n of [1, 2, 3]) remember(d, 'r', kept(n)); forget(d, 'r', kept(2).t.token.toUpperCase().replace('0X', '0x')); assert.deepEqual(recall(d, 'r').map(x => x.s.at - 1000), [3, 1]); forget(null, 'r', kept(1).t.token); });
test('kept numbers of other contracts, broken ones and no storage are left out', () => {
  const d = shelf(); remember(d, 'r', kept(1)); assert.deepEqual(recall(d, 'new'), []); assert.deepEqual(recall(null, 'r'), []); assert.equal(remember(null, 'r', kept(1)), false); assert.equal(remember(shelf(true), 'r', kept(1)), false);
  for (const text of ['{', 'null', '{"rules":"r","all":{}}', '{"rules":"r","all":[null,{"t":{"ok":true,"token":"<img>"},"s":{"at":1,"balance":{"big":"1"}}},{"t":{"ok":false},"s":{}}]}']) assert.deepEqual(recall({ getItem: () => text }, 'r'), [], text);
});

// ---- The rule of the vault, in whole numbers like the contract
const { closeStep, running, replay } = await import('../src/pulse.js');
test('a step frees a quarter of its own royalty, and older royalty only up to its tax', () => {
  assert.deepEqual(closeStep({ held: 0n, royalty: 400n, tax: 440n, quiet: 0 }), { freed: 100n, held: 300n, lost: 0n, quiet: 0, faint: false });
  assert.deepEqual(closeStep({ held: 300n, royalty: 40n, tax: 50n, quiet: 2 }), { freed: 50n, held: 290n, lost: 0n, quiet: 0, faint: false });
  assert.deepEqual(closeStep({ held: 300n, royalty: 900n, tax: 1000n, quiet: 0 }), { freed: 525n, held: 675n, lost: 0n, quiet: 0, faint: false });
});
test('a tenth of what is held is just enough for a busy step, and the fourth quiet one gives the rest to the holders', () => {
  assert.equal(closeStep({ held: 300n, royalty: 0n, tax: 30n, quiet: 3 }).quiet, 0); assert.equal(closeStep({ held: 300n, royalty: 0n, tax: 29n, quiet: 0 }).quiet, 1);
  assert.deepEqual(closeStep({ held: 300n, royalty: 0n, tax: 0n, quiet: 3 }), { freed: 0n, held: 0n, lost: 300n, quiet: 0, faint: true });
});
test('the running step says how much trading is missing and what has to wait', () => {
  const r = running({ start: 1000, stepTime: 100, held: 301n, stepRoyalty: 0n, stepTax: 10n, quiet: 1, balance: 500n, forHolders: 0n, unlocked: 150n }, 1250);
  assert.deepEqual([r.step, r.ends, r.need, r.later, r.faint], [2, 1300, 21n, 49n, true]);
});
test('payments that all come first and then stop pay a quarter, steady ones pay as the steps allow', () => {
  assert.deepEqual(replay(() => 8, 4), { out: 2, lost: 0, died: 0, quiet: 3 }); assert.deepEqual(replay(() => 8, 5), { out: 2, lost: 6, died: 5, quiet: 4 });
  const even = replay(k => k * 4, 4); assert.equal(even.lost, 0); assert.ok(even.out <= 16 && even.out >= 10); assert.ok(replay(k => k * 4, 4, .5).out >= even.out);
});

// ---- Zama's public key
const { fetchKey } = await import('../src/key.js');
const LISTED = { response: { fheKeyInfo: [{ fhePublicKey: { urls: ['u:pk'] } }], crs: { 2048: { urls: ['u:crs'] } } } };
const file = (sizes, breaks = false) => ({ ok: true, headers: new Headers({ 'content-length': String(sizes.reduce((a, b) => a + b, 0)) }), body: new ReadableStream({ pull(c) { if (!sizes.length) return breaks ? c.error(new Error('cut')) : c.close(); c.enqueue(new Uint8Array(sizes.shift())); } }) });
test('the key reports real bytes and ends complete', async () => {
  const seen = []; await fetchKey((h, a) => seen.push([h, a]), async u => u.startsWith('https') ? { ok: true, json: async () => LISTED } : file(u === 'u:pk' ? [10] : [40, 50]), async () => {});
  assert.deepEqual(seen.at(-1), [100, 100]); assert.ok(seen.every(([h, a], i) => (!a || h <= a) && (!i || h >= seen[i - 1][0])));
});
test('a download that breaks or falls silent starts again, and never counts backwards', async () => {
  let tries = 0; const seen = [];
  await fetchKey((h, a) => seen.push([h, a]), async (u, { signal }) => { if (u.startsWith('https')) return { ok: true, json: async () => LISTED }; if (u === 'u:pk') return file([10]);
    tries++; if (tries === 1) { const f = file([40], true); f.headers.set('content-length', '90'); return f; } if (tries === 2) return new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('silent')))); return file([40, 50]); }, async () => {}, 60);
  assert.equal(tries, 3); assert.deepEqual(seen.at(-1), [100, 100]); assert.ok(seen.every(([h], i) => !i || h >= seen[i - 1][0]));
});
test('a key that never comes is given up, so the page can say so', async () => { await assert.rejects(fetchKey(() => {}, async () => { throw new Error('off'); }, async () => {}), /off/); });
test('a testnet that takes no more transactions is named, and an empty wallet is not mistaken for it', () => {
  assert.match(explain(new TransactionRejectedRpcError(new Error('txpool is full'))), /busy/);
  assert.match(explain(new InsufficientFundsError({ cause: new TransactionRejectedRpcError(new Error('insufficient funds for gas * price + value')) })), /needs a little test BNB/);
  assert.match(explain(new TransactionRejectedRpcError(new Error('insufficient funds for gas * price + value'))), /needs a little test BNB/);
});
