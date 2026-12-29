// The public numbers of the last few tokens this browser opened, so a page has something to show while the chain is slow.
// They are only ever shown with their date. Nothing about a wallet is stored, and nothing stored is trusted: every visit checks the token again.
const KEY = 'andromalius.seen', MOST = 6, big = (k, v) => typeof v === 'bigint' ? { big: String(v) } : v, small = (k, v) => v && typeof v === 'object' && typeof v.big === 'string' ? BigInt(v.big) : v;
/** `rules` names the contracts these numbers were read from. Numbers of another version are dropped. */
export const recall = (store, rules) => { try { const x = JSON.parse(store.getItem(KEY), small); return x?.rules === rules && Array.isArray(x.all) ? x.all.filter(e => e?.t?.ok && /^0x[0-9a-fA-F]{40}$/.test(e.t.token) && Number.isFinite(e.s?.at) && typeof e.s.balance === 'bigint') : []; } catch { return []; } };
const write = (store, rules, all) => { try { store.setItem(KEY, JSON.stringify({ rules, all }, big)); return true; } catch { return false; } }; // private windows and full disks do without
const others = (store, rules, token) => recall(store, rules).filter(e => e.t.token.toLowerCase() !== token.toLowerCase());
export function remember(store, rules, { t, s }) { const { past, ...token } = t; return write(store, rules, [{ t: token, s: { ...s, mine: null } }, ...others(store, rules, t.token)].slice(0, MOST)); }
/** For a token that turned out not to be held. */
export const forget = (store, rules, token) => { const left = others(store, rules, token); if (left.length < recall(store, rules).length) write(store, rules, left); };
