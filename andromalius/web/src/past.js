// Reads the rounds of a vault as a story: what happened to each release. Works on public round data only.
const RELEASED = 3, OBJECTED = 4;
/** `rounds` are finished ones, oldest first. A release after two delays in a row has no round of its own, so it is worked out: `delays` starts again at zero once it is paid. */
export function outcomes(rounds, { last, pending, delays }) {
  const out = []; let row = 0;
  for (const r of rounds) {
    if (r.state !== RELEASED && r.state !== OBJECTED || pending && r.id === last) break; // the newest one may still have to be applied
    out.push({ ...r, what: r.state === OBJECTED ? 'delayed' : !r.closedAt ? 'late' : r.blank ? 'few' : 'passed' });
    row = r.state === OBJECTED ? row + 1 : 0;
    if (row === 2) { row = 0; if (r.id !== last || !delays) out.push({ what: 'forced' }); }
  }
  return out.reverse();
}
