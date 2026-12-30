// The rule of The Coil since version 3, in the same whole-number steps as the contract. The token page uses it to say what the running step will do,
// and the rewind uses it on the payments of real tokens.
export const PULSE = 10n, QUIET = 4, STEPS = 4;

/** What the end of a step does. `held` waits for trades, `royalty` arrived in this step, `tax` is all tax the traders paid in it, `quiet` counts the quiet steps before it. */
export function closeStep({ held, royalty, tax, quiet }) {
  const own = royalty / 4n, spare = tax > own ? tax - own : 0n, old = spare < held ? spare : held, left = held - old + royalty - own, row = tax * PULSE < held ? quiet + 1 : 0, over = row >= QUIET;
  return { freed: own + old, held: over ? 0n : left, lost: over ? left : 0n, quiet: over ? 0 : row, faint: row > quiet };
}
/** The running step of a vault, as far as it has come. `need` is the tax that would make it a busy one. `later` is already free, but has to wait because at most a quarter of all royalty can leave per step. */
export function running(s, now) {
  const step = Math.max(0, Math.floor((now - s.start) / s.stepTime)), c = closeStep({ held: s.held, royalty: s.stepRoyalty, tax: s.stepTax, quiet: s.quiet }), least = (s.held + PULSE - 1n) / PULSE, later = s.balance - s.held - s.stepRoyalty - s.forHolders - s.unlocked;
  return { ...c, step, ends: s.start + (step + 1) * s.stepTime, need: least > s.stepTax ? least - s.stepTax : 0n, later: later > 0n ? later : 0n };
}
/** The same rule for a list of payments: `paidBy(step)` is all royalty until the end of that step. `share` is the part of the tax that is royalty. For a creator who asks at every step, and no objections. */
export function replay(paidBy, steps, share = 1) {
  const whole = v => BigInt(Math.round(v * 1e9)), back = v => Number(v) / 1e9; let was = 0n, held = 0n, free = 0n, out = 0n, lost = 0n, quiet = 0, died = 0;
  for (let k = 1; k <= steps; k++) {
    const all = whole(paidBy(k)), royalty = all > was ? all - was : 0n, c = closeStep({ held, royalty, tax: whole(back(royalty) / share), quiet }); was += royalty;
    held = c.held; quiet = c.quiet; free += c.freed; lost += c.lost; if (c.lost && !died) died = k; const most = was * BigInt(Math.min(k, STEPS)) / BigInt(STEPS), can = free < most ? free : most; if (can > out) out = can;
  }
  return { out: back(out), lost: back(lost), died, quiet: died ? QUIET : quiet };
}
