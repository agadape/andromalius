import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outcomes } from '../src/past.js';
import { calendar } from '../src/calendar.js';
import { need, proven, guess } from '../src/odds.js';
import { helpers } from '../src/chain.js';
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
