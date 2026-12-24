// S27: which ballots follow with certainty from public data (locked amounts + the one-bit verdict)?
// Tries every combination of ballots. Rule as in TheSeal: objection passes at ceil(60% of locked tokens). A voter is exposed when every
// combination that fits the verdict gives them the same ballot. "helpers" = fewest other voters who must share ballots to expose the voter.
const need = w => Math.ceil(w.reduce((a, b) => a + b, 0) * 6000 / 10000);
const exposed = (w, passed, known = {}) => { const n = w.length, N = need(w), can = w.map(() => [false, false]); let any = false;
  for (let m = 0; m < 1 << n; m++) { let s = 0, ok = true; for (let i = 0; i < n; i++) { const b = m >> i & 1; if (i in known && known[i] !== b) { ok = false; break; } if (b) s += w[i]; } if (!ok || (s >= N) !== passed) continue; any = true; for (let i = 0; i < n; i++) can[i][m >> i & 1] = true; }
  return any ? w.map((_, i) => !(i in known) && can[i][0] !== can[i][1]) : null; };
const helpers = (w, passed, i) => { const o = w.map((_, k) => k).filter(k => k !== i); let best = Infinity; for (let s = 0; s < 1 << o.length; s++) { const g = o.filter((_, k) => s >> k & 1); if (g.length >= best) continue; for (let v = 0; v < 1 << g.length; v++) { const r = exposed(w, passed, Object.fromEntries(g.map((k, j) => [k, v >> j & 1]))); if (r?.[i]) { best = g.length; break; } } } return best; };
const show = (name, w) => { for (const p of [true, false]) { const e = exposed(w, p); console.log(`${name} | objection ${p ? 'passed' : 'failed'} | exposed to everyone: ${e.filter(Boolean).length} of ${w.length} | helpers needed, largest voter: ${helpers(w, p, 0)}`); } };
show('our two real testnet rounds (1.5B, 1.5B)', [1500, 1500]);
show('one large holder (65,20,15)', [65, 20, 15]);
show('one 45% holder and five small (45,11x5)', [45, 11, 11, 11, 11, 11]);
show('no voter above a tenth (10 x 10)', Array(10).fill(10));
