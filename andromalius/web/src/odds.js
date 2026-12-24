// What one answer tells a creator who owns some of the counted wallets. Every wallet counts the same here, as at the 1% cap.
export const need = n => Math.ceil(n * 6 / 10); // the 60% The Seal asks for
/** Chance that one answer proves the ballot of one chosen holder. The creator picks their own ballots in the worst way for that holder, the other holders answer at random. */
export function proven(n, owned) {
  const real = n - owned, line = need(n), all = line - real, none = line - 1; // an answer proves something only when it says "all of them object" or "none of them does"
  return all >= 0 && all <= owned || none <= owned ? real === 1 ? 1 : 2 ** -real : 0;
}
