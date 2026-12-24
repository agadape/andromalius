import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outcomes } from '../src/past.js';
import { calendar } from '../src/calendar.js';

const R = 3, O = 4, run = (states, now = {}) => outcomes(states.map((state, i) => ({ id: i + 1, state, closedAt: 9, end: 8 })), { last: states.length, pending: 0n, delays: 0, ...now }).map(r => r.what).reverse().join(' ');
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
