// What one answer tells a creator who owns some of the counted wallets. Every wallet counts the same here, as at the 1% cap.
export const need = n => Math.ceil(n * 6 / 10); // the 60% The Seal asks for
/** Chance that one answer proves the ballot of one chosen holder. The creator picks their own ballots in the worst way for that holder, the other holders answer at random. */
export function proven(n, owned) {
  const real = n - owned, line = need(n), all = line - real, none = line - 1; // an answer proves something only when it says "all of them object" or "none of them does"
  return all >= 0 && all <= owned || none <= owned ? real === 1 ? 1 : 2 ** -real : 0;
}
/** How often a guess about that ballot is right after one answer. 0.5 is a coin flip. An answer that proves nothing still helps a guess, because the holder's own ballot is part of it. */
export function guess(n, owned) {
  const rest = n - owned - 1, choose = k => { let c = 1; for (let i = 0; i < k; i++) c = c * (rest - i) / (i + 1); return c; }; let tips = 0; // the ballot matters exactly when the others stop one short of the line
  for (let x = 0; x <= owned; x++) { const k = need(n) - 1 - x; if (k >= 0 && k <= rest) tips = Math.max(tips, choose(k) / 2 ** rest); }
  return .5 + tips / 2;
}
