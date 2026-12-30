import { live } from './stage.js';
import { formatEther, parseEther } from 'viem';
import { DEMO, ASH, SILVER, QUICK, SILENT, STUBBORN, DIRECT, EXPLORER, COIL_TEMPLATE, PULSE_COIL } from './config.js';
import * as net from './chain.js';
import { rewind } from './rewind.js';
import { launch, PACES, TERMS } from './launch.js';
import { calendar, save } from './calendar.js';
import { outcomes } from './past.js';
import { proven, guess } from './odds.js';
import { recall, remember, forget } from './kept.js';
import { running, QUIET } from './pulse.js';

const $ = i => document.getElementById(i), { ROUND } = net;
const esc = s => String(s ?? '').slice(0, 40).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), short = a => `${a.slice(0, 6)}…${a.slice(-4)}`, whole = n => BigInt(n).toLocaleString('en');
const bnb = v => { const n = Number(formatEther(v)); return `${n === 0 ? '0' : n < 1e-6 ? '&lt;0.000001' : n >= 1 ? n.toLocaleString('en', { maximumFractionDigits: 3 }) : n.toFixed(2 - Math.floor(Math.log10(n))).replace(/0+$/, '')} BNB`; };
const span = s => { s = Math.max(0, Math.round(s)); const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, one = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`; return d ? one(d, 'day') + (h ? ` ${h} h` : '') : h ? one(h, 'hour') + (m ? ` ${m} min` : '') : m ? `${m} min${s % 60 ? ` ${s % 60} s` : ''}` : `${s} s`; };
const percent = (a, b) => b ? Number(a * 10000n / b) / 100 : 0;

let token = null, state = null, me = null, tab = 'holders', busy = false, turn = 0, choice = null, amount = '', again = false, verdictUntil = 0, sayTimer, pay = '0.002', news = null;
let clock = { now: Math.floor(Date.now() / 1000), at: Date.now() }; // what the chain last said, so a wrong clock on the visitor's side does not matter
const now = () => clock.now + Math.floor((Date.now() - clock.at) / 1000);
// the text is filled in by the clock, so a tick does not redraw the page around it
const left = t => `<span data-until="${t}"></span>`;
const tick = () => { let due = false; for (const el of document.querySelectorAll('[data-until]')) { const n = +el.dataset.until - now(), text = span(n); if (el.textContent !== text) el.textContent = text; if (n <= 0) due = true; } return due; };
const put = (id, html) => { const el = $(id); if (el.shown === html) return; el.shown = html; if (id === 'facts') el.innerHTML = html; else patch(el, Object.assign(document.createElement('template'), { innerHTML: html }).content); };
// What stayed the same stays in place, down to each row of a list. A new ballot must not cut off somebody who is typing, pressing or reading.
const patch = (el, next) => {
  const old = [...el.childNodes], said = n => n.outerHTML ?? n.data; let i = 0;
  for (const n of [...next.childNodes]) {
    const src = said(n), j = old.findIndex((o, k) => k >= i && o.src === src);
    if (j >= 0) { while (i < j) old[i++].remove(); i++; continue; }
    if (n.className === 'toks' && old[i]?.className === 'toks') { patch(old[i], n); old[i++].src = src; continue; }
    n.src = src; if (n.className === 'toks') for (const row of n.children) row.src = said(row); el.insertBefore(n, old[i] ?? null);
  }
  while (i < old.length) old[i++].remove();
};

const beats = s => s.forHolders !== undefined, RULES = PULSE_COIL || COIL_TEMPLATE; // a vault that releases only while its token is traded
const few = () => /^0x0+$/.test(state.round?.verdict ?? ''); // closed without a count
const phase = (s = state) => {
  const r = s.round; if (s.abandoned) return 'abandoned';
  if (s.pending) return r.state === ROUND.Open ? (now() < r.end ? 'asking' : 'ended') : r.state === ROUND.Counting ? 'ended' : 'decided';
  return now() > s.absentAfter ? 'absent' : 'idle';
};
// where in the play this vault is right now
const scene = f => {
  if (Date.now() < verdictUntil) return .85;
  if (f !== 'idle' && f !== 'absent') return { asking: .71, ended: .79, decided: .85, abandoned: .975 }[f];
  const total = state.paid + state.balance, turns = total ? Math.floor(Number(state.paid * 400n / total) / 100 + .02) : 0;
  return turns ? .375 + (turns - 1) * .055 : .235;
};

const HEAD = {
  idle: () => state.delays && now() < state.nextRequestAt ? ['The objection passed', `This release has to wait. The creator can ask again in ${left(state.nextRequestAt)}.`]
    : Date.now() < verdictUntil ? [few() ? 'Not enough ballots' : 'Not enough objected', 'The creator has been paid.']
    : beats(state) && (state.forHolders || dark(state)) ? ['The trading stopped', `Four steps in a row were quiet, so ${state.forHolders ? `${bnb(state.forHolders)} belongs to the holders now` : `${bnb(given(state))} went to the holders`}. ${state.unlocked ? `The ${bnb(state.unlocked)} that was free before stays with the creator.` : 'What was free before stays with the creator.'}`]
    : ['This royalty is held', state.unlocked ? `The creator may ask for ${bnb(state.unlocked)} of it now, and has not done so yet.` : beats(state) ? state.balance || !state.paid ? 'A quarter of it is free after each step. The rest is freed only as fast as people keep trading.' : 'Everything so far has been released. New royalty still comes here first.' : state.balance || !state.paid ? 'The Coil keeps it and releases it in four steps. The sealed ballots of the holders can delay each one, twice in a row at most.' : 'Everything so far has been released. New royalty still comes here first.'],
  absent: () => ['The creator went silent', 'Nobody checked in before the deadline. Anyone can now start sharing the royalty with all holders.'],
  asking: () => ['The creator is asking', `They want ${bnb(state.pending)}. The sealed ballots are counted in ${left(state.round.end)}.`],
  ended: () => ['The ballots are in', `The creator asked for ${bnb(state.pending)}. The verdict is still sealed.`],
  decided: () => state.round.state === ROUND.Objected ? ['The objection passed', 'The release waits one full step once the verdict is applied.'] : [few() ? 'Not enough ballots' : 'Not enough objected', 'The creator is paid once the verdict is applied.'],
  abandoned: () => parts(state) < 10 ? ['The gold stays with holders', 'The creator was silent for too long. The held royalty is shared in ten parts.'] : ['The holders got the gold', 'The creator was silent for too long. All ten parts of the held royalty went to the holders.'],
};
const NOT = {
  address: ['That is not an address', 'A token address starts with 0x and has 42 characters.'],
  empty: ['Nothing lives here', 'There is no contract at this address on BSC testnet.'],
  unknown: ['Not a token we can vouch for', 'Its code is not the OpenFour tax token this page knows, so nothing it says about its royalty can be trusted.'],
  direct: ['No. The creator is paid directly', 'The royalty of this token goes straight to its receiver, with no steps and no ballots. It cannot be moved into The Coil later.'],
  other: ['No. Another vault holds it', 'This royalty goes through a vault, but not The Coil. This page cannot tell how it pays out.'],
  first: ['Held by our first version', 'This royalty is held, but with older voting rules that this page no longer speaks.'],
  offline: ['BNB Chain did not answer', 'This page keeps trying by itself, so you can leave it open.'],
};
const label = t => `<p class="who">${t.name ? `${esc(t.name)}${t.symbol && t.symbol !== t.name ? ` (${esc(t.symbol)})` : ''}, ` : ''}<a href="${EXPLORER}/address/${t.token}" target="_blank" rel="noreferrer">${short(t.token)}</a> <button class="copy" data-copy="${t.token}" aria-label="Copy the token address">Copy</button></p>`;
const parts = s => s.dripsLeft === 1 && !s.balance ? 10 : 10 - s.dripsLeft; // the contract stays at one after the last part
const act = (what, words) => me ? `<button data-do="${what}">${words}</button>` : '<button data-do="connect">Connect wallet</button>';
const POOR = () => `<p>This wallet has almost no test BNB, and every transaction needs a little. It is free.</p><button data-do="gift">Send me a little test BNB</button><p>If you need more:</p><ul class="ways-in"><li><a href="https://t.me/bnbchain_official_bot" target="_blank" rel="noreferrer">Ask the BNB Chain bot on Telegram</a><span>Write: I would like to get tBNB to my wallet ${me}</span><button data-copy="I would like to get tBNB to my wallet ${me}">Copy this message</button></li><li><a href="https://www.bnbchain.org/en/testnet-faucet" target="_blank" rel="noreferrer">Or use the BNB Chain faucet</a><span>It wants to see 0.002 real BNB in the same wallet first.</span></li></ul><p><a href="#try">The rehearsal</a> needs nothing.</p>`;
const people = n => n === 1 ? '1 wallet' : `${n} wallets`;

// Weight behind the ballots in place, and whether that is enough for a count.
const weight = () => { const s = state, enough = s.counted >= s.quorum; return `<p>${s.voters ? `${people(s.voters)} ${s.voters === 1 ? 'has a sealed ballot' : 'have sealed ballots'} in place, counting for ${percent(s.counted, token.supply)}% of the supply.` : 'No ballots are in place yet.'} ${enough ? 'That is enough for a count.' : 'Below 5%, a release goes through without a count.'}</p>`; };
const form = m => `<form id="ballot" novalidate><fieldset class="pick"><legend>${m.locked ? 'What should your ballot say from now on?' : 'Should the creator get the next releases?'}</legend><label><input type="radio" name="b" value="pass">Let them pass</label><label><input type="radio" name="b" value="object">Object</label></fieldset>
  ${m.locked ? '' : '<div><label for="amt">Tokens to lock</label><div class="row"><input id="amt" inputmode="numeric" autocomplete="off"><button type="button" class="quiet" data-do="all">Use the most that counts</button></div></div>'}
  ${m.locked ? '' : `<p class="note">When the creator asks for a release, locked tokens stay for ${span(state.voteTime)} and until somebody starts the count, which you can do too. At any other time you can take them back.</p>`}<button class="wide">${m.locked ? 'Seal it again' : 'Lock tokens and seal my ballot'}</button>${m.locked ? '<button type="button" class="quiet wide" data-do="keep">Keep it as it is</button>' : '<p class="note" id="hint"></p>'}<div class="coming"></div></form>`;
// How far the first ballot's preparation is: real bytes, in the form and in the notice while a ballot waits for it.
const progress = () => { const k = net.key, mb = n => (n / 1e6).toFixed(1); for (const el of document.querySelectorAll('.coming')) { el.hidden = !['load', 'start'].includes(k.step) || !!el.closest('form') && busy; if (el.hidden) continue; if (!el.firstChild) el.innerHTML = '<i aria-hidden="true"></i><span></span>'; el.classList.toggle('wait', k.step === 'start'); el.firstChild.style.setProperty('--p', k.step === 'start' ? 1 : k.all ? k.here / k.all : 0); el.lastChild.textContent = k.step === 'start' ? 'Starting the tool that seals' : k.all ? `Zama’s public key, ${mb(k.here)} of ${mb(k.all)} MB` : 'Asking Zama for its public key'; } };

// ---------------------------------------------------------------- the panel is the gilded side of the screen: gates for the steps, envelopes for the ballots
const SKULL = '<path class="tongue" d="M-34 6-58 10M-58 10l-9-6M-58 10l-8 7" stroke="#ff3a12" stroke-width="2.600"/><path d="M8-14c-8-10-6-20 2-30-2 12 4 16 8 20-1-9 3-15 9-20-3 12 2 18 3 28Z" fill="#170509" stroke="#ffb52e" stroke-width="1.4"/><path d="M12-15C-4-24-24-16-40-3c-3 4-1 8 4 9l22 1C-4 18 6 16 14 13Z" fill="#170509" stroke="#ffc05a" stroke-width="2"/><path d="M-20-6q9-9 18-1-9 6-18 1Z" fill="#ffe08a"/><circle cx="-11" cy="-6" r="2.600" fill="#c0170c"/>';
const LEAF = 'M0-166C6-128 58-104 62-56 63-34 52-24 52 0H-52C-52-24-63-34-62-56-58-104-6-128 0-166Z', gem = (x, y, w, h, c, r = 0) => `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${r.toFixed(0)})" d="M${-w} 0 0${-h} ${w} 0 0 ${h}Z" fill="${c}"/>`;
const LEAFDOOR = s => `<g transform="scale(${s} 1)"><g class="wing"><path d="M0-160C-6-126-54-102-57-56-58-34-48-26-48 0H0Z" fill="#6d1120" stroke="#e9a33a" stroke-width="1.6"/><path d="M-9-122c-2 20-30 28-36 58 10-10 22-8 22 2s-14 9-13 0M-9-14c-22 2-32-10-31-24M-9-84c-10 6-16 16-14 28" fill="none" stroke="#e9a33a" stroke-width="2" stroke-linecap="round"/><path d="M-20-30 -13-40-6-30-13-20Z" fill="#ff5a26"/></g></g>`;
// Gates that are still shut are guarded: the serpent lies in front of them, its head at the next one to open.
const gates = (opened, words) => {
  const pts = [], from = 34 + opened * 150; let snake = '';
  if (opened < 4) {
    const y = x => 186 + Math.sin(x / 24) * 7; for (let x = from + 34; x <= 700; x += 6) pts.push([x, y(x)]);
    const d = 'M' + pts.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L'); let gems = ''; for (let x = from + 66, i = 0; x < 700; x += 31, i++) gems += gem(x, y(x), 10, 6.5, i % 2 ? '#ffb52e' : '#ff3a12', Math.cos(x / 24) * 16) + gem(x, y(x), 4, 2.6, '#170509', Math.cos(x / 24) * 16);
    snake = `<g class="snake"><path d="${d}" stroke="#ffc05a" stroke-width="27"/><path d="${d}" stroke="#170509" stroke-width="23"/><path d="${d}" stroke="#ffc05a" stroke-width="17" stroke-dasharray="2 6" opacity=".55"/><path d="${d}" stroke="#170509" stroke-width="13"/>${gems}
      <g transform="translate(${from + 36} ${y(from + 34).toFixed(1)})">${SKULL}</g></g>`;
  }
  return `<div class="gates"><svg viewBox="0 0 600 206" aria-hidden="true">${[0, 1, 2, 3].map(i => `<g transform="translate(${75 + i * 150} 184)" class="gate${i < opened ? ' on' : i === opened ? ' next' : ''}" style="--i:${i}"><path d="${LEAF}" transform="scale(1.110 1.070)" fill="#170509" stroke="#e9a33a" stroke-width="2"/><path d="${LEAF}" fill="url(#lit)"/>${[-2, -1, 0, 1, 2].map(k => `<path d="M0-52 ${k * 26 - 5}-140 ${k * 26 + 5}-140Z" fill="#fff3cf" opacity=".28" clip-path="url(#gate)"/>`).join('')}${LEAFDOOR(1)}${LEAFDOOR(-1)}${gem(0, -184, 5, 8, '#ff5a26')}</g>`).join('')}<path d="M0 186H600" stroke="#e9a33a" stroke-width="2"/>${snake}
    <defs><radialGradient id="lit" cx=".5" cy=".7" r=".75"><stop stop-color="#fff6d8"/><stop offset=".4" stop-color="#ffc04d"/><stop offset="1" stop-color="#c33c17"/></radialGradient><clipPath id="gate"><path d="${LEAF}"/></clipPath></defs></svg>
    <ol>${[0, 1, 2, 3].map(i => `<li class="${i < opened ? 'on' : ''}"><b>Step ${i + 1}</b><span>${words(i)}</span></li>`).join('')}</ol></div>`;
};
// Four lamps, as in a shadow play. One goes out for every quiet step in a row, a busy step lights them all again, and when the last one is out the held royalty belongs to the holders.
const FLAME = 'M0 74C-15 66-15 50-5 38 1 30 1 22-2 10 12 24 19 42 13 60 11 68 6 73 0 74Z', BOWL = 'M-44 78C-30 72-14 76 0 76S30 72 44 78C40 98 22 108 8 109L6 118H-6L-8 109C-22 108-40 98-44 78Z';
const lamps = (out, faint) => `<svg class="lamps" viewBox="0 0 600 132" aria-hidden="true"><defs><radialGradient id="glow"><stop stop-color="#ffc65c" stop-opacity=".62"/><stop offset="1" stop-color="#ff7a2a" stop-opacity="0"/></radialGradient></defs><path d="M0-14H600" stroke="#e9a33a" stroke-width="3"/>${[0, 1, 2, 3].map(i => { const on = i < 4 - out, low = on && faint && i === 3 - out; return `<g transform="translate(${75 + i * 150} 0)"><g class="lamp${on ? low ? ' low' : '' : ' out'}" style="--i:${i}"><path class="chain" d="M0-14V-6M0-6-40 77M0-6 40 77"/>${on ? `<circle class="glow" cy="50" r="66"/><path class="flame" d="${FLAME}"/><path class="flame core" d="${FLAME}" transform="translate(0 32) scale(.52 .57)"/>` : '<path class="smoke" d="M0 72C-9 60 9 50 1 38S-7 18 3 4"/>'}<path class="bowl" d="${BOWL}"/>${gem(0, 93, 7, 8, on ? '#ff5a26' : '#6d1120')}</g></g>`; }).join('')}</svg>`;
const wicks = out => `<svg class="wicks" viewBox="0 0 126 44" aria-hidden="true">${[0, 1, 2, 3].map(i => `<g transform="translate(${16 + i * 31} 3) scale(.34)"${i < 4 - out ? ' class="on"' : ''}>${i < 4 - out ? `<path class="flame" d="${FLAME}"/>` : ''}<path class="bowl" d="${BOWL}"/></g>`).join('')}</svg>`;
const ordinal = n => ['One quiet step', 'Two quiet steps in a row', 'Three quiet steps in a row'][n - 1];
/** What the trading of the running step does, in words. */
const dark = s => !s.held && !s.stepRoyalty && (s.forHolders > 0n || s.received > s.paid + s.balance); // stopped, and nobody has traded since
const given = s => s.received - s.paid - s.balance + s.forHolders; // shared out, or about to be
const coins = n => `<div class="parts" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i${i < n ? ' class="gone"' : ''}></i>`).join('')}</div>`;
const traded = s => { if (dark(s)) return `${lamps(4)}<p>All four lamps are out. New trades light them again, and new royalty starts from the beginning.</p>${coins(s.forHolders ? 10 - s.dripsLeft : 10)}<p>${s.forHolders ? `Shared with the holders so far: ${10 - s.dripsLeft} of ten parts.` : 'All ten parts have been shared with the holders.'}</p>`;
  const r = running(s, now()), tax = s.stepTax ? `The trades of this step have paid ${bnb(s.stepTax)} in tax so far.` : 'Nobody has traded in this step yet.';
  return `${lamps(s.quiet, r.faint)}<p>${s.quiet ? `${ordinal(s.quiet)}. ` : r.faint || !s.held ? '' : 'The token is being traded, so all four lamps burn. '}${r.lost ? `If nothing changes, the last lamp goes out in ${left(r.ends)} and ${bnb(r.lost)} goes to the holders.` : r.faint ? `This step is quiet so far, and a lamp goes out in ${left(r.ends)}.` : `This step ends in ${left(r.ends)}.`}${r.need && r.faint ? ` ${bnb(r.need)} more in trading tax ${s.quiet ? 'lights all four again' : 'keeps it lit'}.` : ''}</p>
    <p>${tax}${r.freed || s.stepRoyalty ? ` At its end ${bnb(r.freed)} more is free for the creator${r.held ? `, and ${bnb(r.held)} stays held` : ''}.` : ''}${r.later ? ` Another ${bnb(r.later)} is free already and opens later, because at most a quarter of all royalty can leave per step.` : ''}</p>`; };
// ---------------------------------------------------------------- three gates on the start page. They stay shut until the chain has answered, then show what is really behind them.
const skin = (pts, w) => { // a length of serpent as a drawing: pts are [x, y], w is its thickness
  const d = 'M' + pts.map(p => p.map(n => n.toFixed(3)).join(' ')).join('L'), line = (c, k, more = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${(w * k).toFixed(3)}" stroke-linecap="round"${more}/>`; let run = 0, next = w * .8, n = 0, gems = '';
  for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (run + l >= next) { const t = (next - run) / l, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, r = Math.atan2(b[1] - a[1], b[0] - a[0]) * 57.3; for (const [q, c] of [[1, n % 2 ? '#ffb52e' : '#ff3a12'], [.4, '#170509']]) gems += `<path transform="translate(${x.toFixed(3)} ${y.toFixed(3)}) rotate(${r.toFixed(0)}) scale(${(w * q).toFixed(3)})" d="M-.36 0 0-.24 .36 0 0 .24Z" fill="${c}"/>`; n++; next += w * 1.15; } run += l; }
  return line('#ffc05a', 1.14) + line('#170509', 1) + line('#ffc05a', .74, ` stroke-dasharray="${w * .07} ${w * .22}" opacity=".6"`) + line('#170509', .56) + gems;
};
const pictures = {}, puppet = (n, x, y, s, r = 0, flip = 1, more = '') => { const a = pictures[n + live.cut] ??= live.art(n, 0, 520); return `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s * flip} ${s})"><image href="${a.url}" x="${-a.w / 2}" y="${-a.h / 2}" width="${a.w}" height="${a.h}"${more}/></g>`; };
const pile = (rows, X, Y) => rows.map((n, row) => Array.from({ length: n }, (_, i) => puppet('coin', X + (i - (n - 1) / 2) * .115, Y - row * .085, .15, i * 40)).join('')).join('');
const arc = (R, y, sag) => Array.from({ length: 41 }, (_, i) => { const a = .3 + i / 40 * (Math.PI - .6); return [Math.cos(a) * R, y + Math.sin(a) * sag]; });
const inside = (guarded, gold, ghost = true) => {
  if (!guarded) return `<g transform="translate(-9 -5) scale(74)">${ghost ? puppet('lord', .5, -1.1, 1.5, 0, -1, ' opacity=".12"') : ''}<g class="reach" transform-origin="-.2 -1.2">${puppet('arm', -.3, -.99, .6, 14)}</g>${puppet('maker', -.06, -.92, .86)}<g transform="translate(.17 -1.18) rotate(-24)">${puppet('arm', 0, .24, .6)}<g transform="translate(0 .47) rotate(-62)">${puppet('hand', 0, .22, .6)}</g></g>${pile([5, 4, 3, 1], .36, -.06)}</g>`;
  const neck = Array.from({ length: 40 }, (_, i) => { const s = i / 39, r = 1 - s, b = [r * r * r, 3 * r * r * s, 3 * r * s * s, s * s * s]; return [b[0] * .46 + b[1] * 1.02 + b[2] * .6 + b[3] * -.06, b[0] * -.69 + b[1] * -1 + b[2] * -1.96 + b[3] * -1.6]; });
  return `<g transform="translate(-3 -4) scale(66)">${ghost ? puppet('lord', .4, -1.3, 1.75, 0, -1, ' opacity=".2"') : ''}${gold ? pile([6, 5, 4, 2], 0, -.88) : ''}${puppet('urn', 0, -.5, .95)}<g class="neck">${skin(neck, .17)}<g transform="translate(-.02 -1.6) rotate(-8) scale(.0068)">${SKULL}</g></g>${[[.56, -.715, 3], [.65, -.53, 2], [.64, -.345, 1], [.56, -.16, 0]].map(([R, y, i]) => `<g class="band" style="--i:${i}">${skin(arc(R, y, .09), .17)}</g>`).join('')}</g>`;
};
const gateway = (id, guarded, gold) => `<defs><radialGradient id="l-${id}" cx=".5" cy=".58" r=".72"><stop stop-color="#fffbe8"/><stop offset=".34" stop-color="#ffd275"/><stop offset=".72" stop-color="#ef7a34"/><stop offset="1" stop-color="#8c1f20"/></radialGradient><clipPath id="g-${id}"><path d="${LEAF}"/></clipPath></defs>
  <path d="${LEAF}" transform="translate(0 1.500) scale(1.150 1.090)" fill="#170509" stroke="#e9a33a" stroke-width="1.2"/><path d="${LEAF}" transform="translate(0 .7) scale(1.080 1.050)" fill="none" stroke="#e9a33a" stroke-width="1.6" stroke-dasharray="0 4.500" stroke-linecap="round"/>
  <path class="light" d="${LEAF}" fill="url(#l-${id})"/><g clip-path="url(#g-${id})">${inside(guarded, gold)}${LEAFDOOR(1)}${LEAFDOOR(-1)}</g>${gem(0, -184, 3, 5, '#ff5a26')}`;
// an arm in two pieces, the same joints as on the stage
const limb = (sx, sy, tx, ty, l, bend) => { const dx = tx - sx, dy = ty - sy, d = Math.min(l * 1.72, Math.hypot(dx, dy)), an = Math.atan2(dy, dx), k = Math.acos(Math.min(1, d / (2 * l * .87))) * bend, ex = sx + Math.cos(an + k) * l * .87, ey = sy + Math.sin(an + k) * l * .87, hx = sx + Math.cos(an) * d, hy = sy + Math.sin(an) * d; return puppet('arm', (sx + ex) / 2, (sy + ey) / 2, l * 1.12, (an + k) * 57.3 - 90) + puppet('hand', (ex + hx) / 2, (ey + hy) / 2, l * 1.12, Math.atan2(hy - ey, hx - ex) * 57.3 - 90); };
const envelope = (x, y, w, light) => `<g class="env" transform="translate(${x - w / 2} ${y - w * .36}) scale(${w / 80})"><path d="M2 2h76v54H2z" fill="${light ? '#ffdf9e' : '#1a0409'}" stroke="${light ? '#a8501b' : '#d98a3a'}"/><path d="m4 4 36 28L76 4M4 54l26-26M76 54 50 28" fill="none" stroke="${light ? '#a8501b' : '#d98a3a'}" stroke-width="1.200"/><path d="M40 23c6-1 9 3 8 8s-5 7-9 6-8-4-7-8 3-5 8-6z" fill="#d3200e"/></g>`;
const pole = (x, y0, x1, y1, w = .022) => `<path d="M${x} ${y0}L${x1} ${y1}" stroke="#0f0206" stroke-width="${w}"/>`;
// a holder with a sealed ballot on a stick: the hand closes over the stick, and the stick stands on the ground
const holder = (light = false) => `${pole(.39, -1.2, .35, 1.2)}${envelope(.39, -1.34, .66, light)}${puppet('folk', 0, 0, 1)}${limb(.14, -.368, .385, -.6, .36, 1)}`;
const mine = () => `${pole(0, -1.3, 0, 1.2, .034)}${envelope(0, -1.5, .9, true)}${limb(.4, 1.5, -.09, .06, .86, 1)}`;
const NOTE = '<svg viewBox="0 0 80 58"><path d="M2 2h76v54H2z"/><path class="line" d="m4 4 36 28L76 4M4 54l26-26M76 54 50 28"/><path class="seal" d="M40 23c6-1 9 3 8 8s-5 7-9 6-8-4-7-8 3-5 8-6z"/></svg>';
const SHOW = {
  held: () => inside(true, true, false), paid: () => inside(false, false, false),
  holders: () => `<g transform="translate(-8 -62) scale(54)">${[[-.92, .9], [.62, .9], [-.16, 1]].map(([x, s], i) => `<g transform="translate(${x} ${(1 - s) * 1.05}) scale(${s})">${holder(i === 2)}</g>`).join('')}</g>`,
  ask: () => `<g transform="translate(-12 -70) scale(66)">${limb(-.27, -.27, -.36, .3, .52, 1)}${puppet('maker', 0, .05, .92)}${limb(.24, -.27, .92, -.52, .5, 1)}${puppet('coin', .98, -.66, .3)}</g>`,
};
function dress() {
  const seats = document.querySelectorAll('.hands span'); for (const el of seats) el.innerHTML = `<svg viewBox="-70 -186 140 300"><g transform="scale(100)">${el.className ? mine() : holder()}</g></svg>`;
  for (const el of document.querySelectorAll('[data-pic]')) el.innerHTML = `<svg viewBox="-84 -186 168 190">${SHOW[el.dataset.pic]()}</svg><i class="log"></i>`;
}
dress(); addEventListener('dressed', dress);
// Cards hang from a rope that is tied to both posts. Where the rope is, and so where each ring sits, follows from its own weight.
function hang(box) {
  const ul = box.querySelector('ul'), svg = box.querySelector('.cord'), items = [...ul.children], left = box.getBoundingClientRect().left, W = document.documentElement.clientWidth, side = Math.min(14, W * .01 + 4), L = 37, rows = new Map(); let out = '';
  for (const li of items) { li.style.top = '0px'; } for (const li of items) { const y = li.offsetTop; if (!rows.has(y)) rows.set(y, []); rows.get(y).push(li); }
  svg.style.left = `${-left}px`; svg.style.width = `${W}px`;
  for (const [y, row] of rows) { const top = y - L, sag = Math.min(26, 8 + W * .012), at = x => { const t = (x - side) / (W - 2 * side); return sag * 4 * t * (1 - t); };
    for (const li of row) li.style.top = `${at(left + li.offsetLeft + li.offsetWidth / 2).toFixed(1)}px`;
    out += `<path d="M${side} ${top}Q${W / 2} ${top + sag * 2} ${W - side} ${top}"/>` + [side, W - side].map(x => `<g transform="translate(${x} ${top})"><path class="knot" d="M-9-5 9-2M-9 0 9 3M-9 5 9 8"/><path class="tail" d="M3 7q5 9 1 20"/></g>`).join(''); }
  svg.innerHTML = out;
}
const ropes = [...document.querySelectorAll('.hung')], rehang = () => { if (!document.body.classList.contains('live')) ropes.forEach(hang); }; new ResizeObserver(rehang).observe($('ask'));
// one envelope for each wallet, as many as fit; an empty frame is a seat that is still free
const seals = (n, free = 0) => n + free ? `<div class="seals" aria-hidden="true">${`<i>${NOTE}</i>`.repeat(Math.min(n, 9))}${`<i class="free">${NOTE}</i>`.repeat(free)}</div>` : '';

// The token is still on OpenFour's curve: ten coins for how much of the goal is in, and a way to buy.
const sale = s => { const n = Math.min(10, Math.round(Number(s.sale.raised * 100n / s.sale.goal) / 10)); return `<p>Still on sale. ${bnb(s.sale.raised)} of ${bnb(s.sale.goal)} raised.</p><div class="parts" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i${i < n ? '' : ' class="gone"'}></i>`).join('')}</div>${s.mine ? `<form id="buy" novalidate><label for="pay">Test BNB to spend</label><div class="row"><input id="pay" inputmode="decimal" autocomplete="off"><button>Buy tokens</button></div></form>${s.mine.tokens ? `<p>You hold ${whole(s.mine.tokens)} tokens.</p>` : ''}` : ''}`; };
const invite = () => state.free && !net.wallets().length ? 'Seal a ballot, no wallet needed' : `Connect wallet to ${state.sale ? 'buy or ' : ''}seal a ballot`;
function holders(f) {
  const s = state, m = s.mine, out = [], open = f === 'idle' || f === 'asking';
  if (f === 'ended') out.push('<p>Anyone can open the verdict. It takes up to three confirmations. Only the final yes or no becomes public.</p>', act('count', 'Open the verdict'));
  if (f === 'decided') out.push('<p>Anyone can apply it.</p>', act('count', 'Apply the verdict'));
  if (f === 'idle' && s.delays >= 2) out.push('<p>Two objections in a row have passed, so the next release is paid without a count. After that, the sealed ballots count again.</p>');
  if (open && s.forHolders) out.push(!token.holderShare ? '<p>This token was launched without a holder share, so the part of the holders cannot reach them.</p>' : now() < s.nextDripAt ? `<p>The next part for the holders opens in ${left(s.nextDripAt)}.</p>` : act('share', `Share ${bnb(s.forHolders / BigInt(s.dripsLeft))} with all holders`));
  if (s.sale) out.push(sale(s));
  if (open) out.push(seals(s.voters), weight());
  if (open && !me) out.push(`<button data-do="connect">${invite()}</button>`, s.free ? '<p>You get free test tokens here, enough for a full ballot.</p>' : '');
  if (m && m.gas < net.LOW) out.push(POOR());
  else if (open && m && !m.locked && m.tokens < s.cap && s.free && !m.had) out.push(`<p>You need tokens to seal a ballot. These are free and have no value.</p><button data-do="take">Get ${whole(token.supply / 100n)} test tokens</button>`);
  if (m?.locked) {
    if (again && open) out.push(form(m));
    else {
      out.push(f === 'abandoned' ? '<p>There are no more releases to decide, so your ballot is no longer needed.</p>' : `<p>Your ballot is sealed. It counts in every release until you change it or leave. Nobody can read it, not even this page.</p>${secrecy(s.counted, m.counted)}`);
      if (open) out.push('<button data-do="again">Change my ballot</button>');
      out.push(f === 'asking' || f === 'ended' ? `<p>Your ${whole(m.locked)} tokens can leave once this release is counted.</p>` : `<button class="quiet" data-do="leave">Take back my ${whole(m.locked)} tokens</button>`);
    }
  } else if (m && open) out.push(m.tokens ? form(m) : s.sale ? '<p>Buy some first, then you can seal a ballot.</p>' : s.free && !m.had ? '' : '<p>This wallet holds none of this token, so it cannot take part.</p>');
  if (m?.reward) out.push(`<p>Your locked tokens earned ${bnb(m.reward)} of holder rewards.</p>`, '<button class="quiet" data-do="reward">Collect it</button>');
  if (f === 'absent') out.push(token.holderShare ? act('share', 'Share the first part') : '<p>This token was launched without a holder share, so the royalty can only wait for the creator.</p>');
  if (f === 'abandoned' && s.balance) out.push(now() < s.nextDripAt ? `<p>The next part opens in ${left(s.nextDripAt)}.</p>` : act('share', 'Share the next part'));
  if (f === 'abandoned' && !s.balance && !m?.claimable) out.push(me ? '<p>Nothing is waiting for this wallet.</p>' : `<p>Did you hold it while the parts were sent? Connect your wallet to see what is waiting for you.</p>`);
  if (m?.claimable) out.push(`<p>${bnb(m.claimable)} of holder rewards is waiting for you.</p>`, '<button data-do="claim">Claim rewards</button>');
  return out.join('');
}

function creator(f) {
  const s = state, out = []; if (s.coming && s.mine?.creator && f !== 'abandoned') out.push(`<p>${bnb(s.coming)} of your royalty is still inside the token.</p><button class="quiet" data-do="bring">Bring it into The Coil now</button>`);
  if (f === 'abandoned') return '<p>The creator can no longer ask for this royalty.</p>';
  if (!s.mine?.creator) return `<p>Only <a href="${EXPLORER}/address/${s.creator}" target="_blank" rel="noreferrer">${short(s.creator)}</a> can ask for a release.${me ? ' You are connected with another wallet.' : ''}</p>${me ? '' : '<button data-do="connect">Connect the creator wallet</button>'}`;
  if (s.pending) out.push(`<p>You asked for ${bnb(s.pending)}. ${f === 'asking' ? `The sealed ballots are counted in ${left(s.round.end)}. You cannot see how many object, and neither can anyone else.` : 'The ballots are in.'}</p>`, f === 'asking' ? '' : act('count', f === 'decided' ? 'Apply the verdict' : 'Open the verdict'));
  else if (now() < s.nextRequestAt) out.push(`<p>${s.delays ? 'The last objection passed.' : 'One request per step.'} You can ask again in ${left(s.nextRequestAt)}.</p>`);
  else if (!s.unlocked) out.push(now() < s.start + s.stepTime ? `<p>You can ask for the first part in ${left(s.start + s.stepTime)}.</p>` : beats(s) ? `<p>Nothing is free right now. New trades free more of what is held, and this step ends in ${left(running(s, now()).ends)}.</p>` : '<p>There is nothing to release yet.</p>');
  else out.push(`<p>${s.delays >= 2 ? 'Two objections in a row have passed, so this release is paid at once, without a count.' : `${s.voters ? `${people(s.voters)} ${s.voters === 1 ? 'has a sealed ballot' : 'have sealed ballots'} waiting. You cannot see how many object.` : 'No ballots are waiting.'} They are counted ${span(s.voteTime)} after you ask.`}</p>`, `<button data-do="request">Ask for ${bnb(s.unlocked)}</button>`);
  out.push(`<p>Show up before ${new Date(s.absentAfter * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}, or the royalty goes to the holders.</p>`, '<button class="quiet" data-do="checkIn">I am still here</button>');
  return out.join('');
}

function draw() {
  if (!token) return;
  if (!token.ok) {
    const [a, b] = NOT[token.why]; put('head', `<h2>${a}</h2><p>${b}</p>${token.token ? label(token) : ''}`); for (const i of ['facts', 'act', 'rules']) put(i, ''); if (token.why === 'empty') put('facts', `<p class="msg">If it was launched on Four.meme itself, <a href="#replay/${token.token}">rewind it</a> and see when its creator was paid.</p>`); if (token.why === 'offline') put('act', MEANWHILE); $('tabs').hidden = true;
    live.bare = token.why !== 'first'; live.p = .215; return;
  }
  const held = $('ballot') ?? $('buy'), was = held?.getBoundingClientRect().top;
  if (busy && phase() === 'decided') verdictUntil = Date.now() + 12000; // long enough to see it
  const s = state, f = phase(), [a, b] = HEAD[f](), open = opened(s);
  live.bare = false; live.p = scene(f); live.voters = s.voters; live.gone = s.abandoned ? parts(s) / 10 : 0; live.red = s.round?.state === ROUND.Objected ? 1 : 0;
  put('head', `<h2>${a}</h2><p>${b}</p>${label(token)}${lead(f)}${token.gap ? '<p class="note">This vault runs our contracts of 23 December, which have a known bug: a creator can avoid the count. You can still use it and take your tokens back. Newer tokens are not affected.</p>' : ''}`);
  put('facts', `<dl><div class="held"><dt>Held now</dt><dd>${bnb(s.balance)}</dd></div><div><dt>${s.abandoned ? 'Parts shared' : 'Paid to the creator'}</dt><dd>${s.abandoned ? `${parts(s)} of 10` : bnb(s.paid)}</dd></div>${beats(s) && !s.abandoned ? s.forHolders ? `<div><dt>For the holders</dt><dd>${bnb(s.forHolders)}</dd></div>` : `<div><dt>Free for the creator</dt><dd>${bnb(s.unlocked)}</dd></div>` : ''}</dl>
    ${beats(s) && !s.abandoned ? traded(s) : s.abandoned ? coins(parts(s)) : gates(open, i => i < open ? 'Open' : i === open ? `in ${left(s.start + (i + 1) * s.stepTime)}` : 'Closed')}
    ${s.coming && !s.abandoned ? `<p class="msg">${bnb(s.coming)} more is waiting inside the token. It arrives with the next trade.</p>` : ''}
    ${token.holderShare ? '' : '<p class="msg">Warning: this token has no holder share. If the creator disappears, the royalty cannot reach the holders.</p>'}`);
  $('tabs').hidden = false; for (const n of ['holders', 'creator']) $('t-' + n).setAttribute('aria-selected', n === tab); $('act').setAttribute('aria-labelledby', 't-' + tab);
  put('act', (tab === 'holders' ? holders(f) : creator(f)) + remind());
  put('rules', `${history(s)}<details><summary>The rules of this vault</summary><p>A step takes ${span(s.stepTime)} and the ballots are counted ${span(s.voteTime)} after a request. Neither can be changed. The creator can ask once per step.</p>${beats(s) ? `<p>After each step a quarter of the royalty it brought in is free, and three quarters are held. Held royalty is freed by later trades only: a step never frees more than the tax its traders paid. And at most a quarter of all royalty can leave per step.</p><p>A step is quiet when its tax is less than a tenth of what is held. After four quiet steps in a row, what is held belongs to the holders and is shared in ten parts, even if the creator is still here. What was free before stays with the creator.</p>` : ''}<p>One wallet counts for 1% of the supply at most. A count needs 5%. An objection passes with 60% of what is counted.</p><p>An objection delays the release by one step. After two in a row, the next request is paid without a count. ${beats(s) ? 'So objections cost the creator time, never the money.' : 'So if everybody objected every time, everything would still be paid after about six steps instead of four.'}</p><p>${s.abandoned ? 'The creator was away for too long. Now nobody can stop the sharing, not even the creator, and anyone can send the next part.' : `If the creator does not show up before ${new Date(s.absentAfter * 1000).toLocaleDateString('en-GB', { dateStyle: 'medium' })}, the held royalty is shared with all holders in ten parts.`}</p><p>6% of the royalty goes to the makers of Andromalius before it reaches the vault.</p></details>${s.voters ? `<p class="note">${[DEMO, ASH, SILVER, QUICK, SILENT, STUBBORN].some(d => d.toLowerCase() === token.token.toLowerCase()) ? 'We launched this token as a demo, and its first ballots came from our own wallets. ' : ''}<a href="${EXPLORER}/address/${token.seal}#events" target="_blank" rel="noreferrer">See the sealed ballots on BscScan</a></p>` : ''}`);
  tick(); fill(); lock();
  if (held?.isConnected && was < innerHeight && scrollY) { const by = held.getBoundingClientRect().top - was; if (Math.abs(by) > 1) scrollBy({ top: by, behavior: 'instant' }); } // the page grows above the form, not under the finger
  if (news) { say(...news); news = null; }
}
const lock = () => { for (const b of document.querySelectorAll('#act button, #act input, #head .lead')) b.disabled = busy || !!state && !sure && b.dataset.do in JOBS; progress(); };
// The form is redrawn when the chain moves, so what was typed is kept in memory. It is never stored.
const fill = () => { if ($('pay') && $('pay').value !== pay) $('pay').value = pay; const f = $('ballot'); if (!f) return; net.prepare(token); progress(); if ($('amt') && $('amt').value !== amount) $('amt').value = amount; for (const r of f.elements.b) r.checked = r.value === choice; hint(); };
const typed = () => BigInt(amount.replace(/\D/g, '') || 0);
// How well one opened answer hides this wallet, worked out from public amounts only.
const secrecy = (all, mine) => { const s = state; if (all < s.quorum || !mine) return ''; const n = net.helpers(all, mine, s.cap); return `<p>One opened answer cannot prove your choice, unless someone knows the ballots of at least ${n} other wallets. One person can own several wallets. <a href="#privacy">See what an answer gives away</a></p>`; };
const most = () => state.mine.tokens < state.cap ? state.mine.tokens : state.cap;
const hint = () => {
  const h = $('hint'); if (!h) return; const n = typed(), s = state;
  h.textContent = n > s.mine.tokens ? `This wallet holds ${whole(s.mine.tokens)} tokens.` : n > s.cap ? `One wallet counts for ${whole(s.cap)} tokens at most. The rest would be locked for nothing.` : 'Your wallet and amount are public. Your choice is not.';
};
const say = (m, hash, wait = true, keyed = false) => { const el = $('say'); clearTimeout(sayTimer); if (m && hash && !wait) sayTimer = setTimeout(() => say(''), 15000); el.hidden = !m; el.replaceChildren(); if (!m) return; const s = document.createElement('span'); s.textContent = m; if (wait) s.className = 'wait'; el.append(s); if (keyed) { el.append(Object.assign(document.createElement('div'), { className: 'coming', ariaHidden: 'true' })); progress(); } if (hash) { const a = document.createElement('a'); a.href = `${EXPLORER}/tx/${hash}`; a.target = '_blank'; a.rel = 'noreferrer'; a.textContent = 'See it on BscScan'; el.append(' ', a); } };

// Reads the open token again. A token shown from an earlier visit is checked from the start. The answer to the latest question wins, so a slow old one cannot undo what a transaction just changed.
let sure = false, reading = null, asked = 0, shown = 0;
const MEANWHILE = '<p>The rehearsal needs no connection.</p><a class="key" href="#try">Rehearse a ballot</a>';
function refresh() {
  if (!token?.ok && token?.why !== 'offline') return Promise.resolve(); const mine = turn, who = me, n = ++asked;
  const job = (async () => {
    const t = sure ? token : await net.inspect(token.token, token.vault && token), s = t.ok ? await net.load(t, who) : null; if (mine !== turn || who !== me || n < shown) return; shown = n;
    token = t; state = s; sure = true; aged(''); if (s) { clock = s; note(t, s); remember(store, RULES, { t, s }); } else if (t.token) { seen.delete(t.token.toLowerCase()); forget(store, RULES, t.token); } draw(); document.title = t.name ? `${t.name.slice(0, 40)}, Andromalius` : 'Andromalius';
  })().finally(() => { if (reading?.job === job) reading = null; });
  reading = { mine, who, job }; return job;
}
// What the page has already read about a token, shown at once while the chain is asked again. After a new visit it is still shown, with its date.
const store = (() => { try { return localStorage; } catch { return null; } })();
const seen = new Map(), note = (t, s) => { if (s) seen.set(t.token.toLowerCase(), { t, s, sure: true }); };
for (const x of recall(store, RULES)) seen.set(x.t.token.toLowerCase(), x);
const aged = m => { const el = $('stale'); if (el.textContent !== m) el.textContent = m; el.hidden = !m; }, since = () => new Date(state.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const silent = () => { if (state) aged(`BNB Chain is not answering. These numbers are from ${since()}. This page keeps trying.`); else if (token) { token = { ok: false, why: 'offline', token: token.token }; draw(); } };
async function open(address) {
  const mine = ++turn; state = null; verdictUntil = 0; choice = null; amount = ''; again = false; say(''); aged('');
  document.body.classList.add('live'); $('panel').hidden = false; $('tok2').value = ''; scrollTo(0, 0); live.p ??= .215;
  const was = seen.get(address.toLowerCase()); sure = !!was?.sure; token = was?.t ?? { ok: false, why: 'offline', token: address };
  if (was) { state = { ...was.s, mine: null, history: was.s.history ?? [] }; if (!sure) aged(`From your last visit, ${since()}. Reading the chain again.`); draw(); }
  else {
    const wait = '<h2 class="wait">Reading the chain</h2>'; put('head', wait); for (const i of ['facts', 'act', 'rules']) put(i, ''); $('tabs').hidden = true;
    setTimeout(() => { if (mine === turn && $('head').shown === wait) { put('head', `${wait}<p>BNB Chain is slow to answer. This page keeps asking, so you can leave it open.</p>`); put('act', MEANWHILE); } }, 5000);
  }
  try { await refresh(); } catch (e) { console.error(e); if (mine === turn) silent(); }
}
const old = rewind({ skin, puppet, wicks, SKULL, LEAF, LEAFDOOR, live });
function route() {
  const h = location.hash.slice(1); making = false; page = null; table = null; if (h === 'try') return openRehearsal(); act2 = null; if (h === 'launch') return openLaunch(); if (h === 'privacy') return openPrivacy(); if (h === 'held' || h === 'mine') return openList(h); document.body.classList.remove('play'); if (/^0x/i.test(h)) return open(h);
  turn++; token = state = null; live.p = null; document.body.classList.remove('live', 'night'); $('panel').hidden = true; document.title = 'Andromalius';
  if (['how', 'check', 'questions'].includes(h)) $(h).scrollIntoView(); else if (h.startsWith('replay')) { $('replay').scrollIntoView(); const t = h.slice(7); if (/^0x[0-9a-f]{40}$/i.test(t)) old.open(t); } else scrollTo(0, 0);
}

// ---------------------------------------------------------------- lists: every held royalty, and everything one wallet is part of
let page = null, list = null, more = 0;
const arches = n => `<svg class="arches" viewBox="0 0 126 44" aria-hidden="true">${[0, 1, 2, 3].map(i => `<g transform="translate(${16 + i * 31} 42) scale(.235)"${i < n ? ' class="on"' : ''}><path d="${LEAF}"/>${i < n ? '<path class="leaf" d="M0-160C-6-126-54-102-57-56-58-34-48-26-48 0L-30-8C-32-60-22-110 0-160ZM0-160C6-126 54-102 57-56 58-34 48-26 48 0L30-8C32-60 22-110 0-160Z"/>' : `<path class="seam" d="M0-156V-2"/>${gem(-17, -44, 9, 13, '#ff5a26')}${gem(17, -44, 9, 13, '#ff5a26')}`}</g>`).join('')}</svg>`;
const opened = s => Math.max(0, Math.min(4, Math.floor((now() - s.start) / s.stepTime)));
const doing = s => { const f = phase(s), n = opened(s); return f === 'asking' ? `The creator is asking. Counted in ${left(s.round.end)}` : f === 'ended' ? 'The ballots are in. Anyone can open the verdict' : f === 'decided' ? 'The verdict can be applied' : f === 'absent' ? 'The creator went silent' : f === 'abandoned' ? s.balance ? 'Being shared with all holders' : 'Shared with all holders'
  : s.delays && now() < s.nextRequestAt ? `An objection passed. The creator waits ${left(s.nextRequestAt)}` : beats(s) ? s.forHolders || dark(s) ? `The trading stopped. ${bnb(given(s))} ${s.forHolders ? 'belongs' : 'went'} to the holders` : s.quiet ? ordinal(s.quiet) : `This step ends in ${left(running(s, now()).ends)}` : n < 4 ? `Step ${n + 1} opens in ${left(s.start + (n + 1) * s.stepTime)}` : 'All four steps are open'; };
const row = ({ t, s }, about = '') => `<li><a href="#${t.token}">${beats(s) ? wicks(dark(s) ? 4 : s.quiet) : arches(opened(s))}<b>${esc(t.name)}</b><span class="sum">${bnb(s.balance)}</span><span class="what">${doing(s)}<br>${short(t.token)}${about ? `, ${about}` : ''}${t.gap ? '<br>Older contracts with a known bug' : ''}</span></a></li>`;
const rows = (all, about) => `<ul class="toks">${all.map(x => row(x, about?.(x))).join('')}</ul>`, group = (title, all, about) => all.length ? `<h3>${title}</h3>${rows(all, about)}` : '';
const URGENT = { asking: 0, ended: 1, decided: 1 }, urgent = x => URGENT[phase(x.s)] ?? 2;
function openList(which) {
  const fresh = page?.which !== which; turn++; token = state = null; page = { which }; say(''); document.body.classList.remove('night'); document.body.classList.add('live', 'play'); $('panel').hidden = false; $('stale').hidden = true; $('tabs').hidden = true; document.title = `${which === 'held' ? 'Every held royalty' : 'Your ballots'}, Andromalius`; if (fresh) scrollTo(0, 0);
  live.bare = false; live.red = 0; live.voters = 0; live.p = which === 'held' ? .235 : .71; put('facts', ''); put('rules', ''); drawList(); find();
}
// The list takes a few seconds, so it is read while the visitor is still on the way to it.
const ahead = async () => { if (list) return; try { const h = await net.held(), l = await net.glance(h.tokens, null); for (const x of l) note(x.t, x.s); if (!list) { list = { who: null, all: l }; more = h.missed; } } catch { /* the list page asks again */ } };
async function find() {
  const mine = turn, who = me; if (page.which === 'mine' && !who) return;
  try { const h = await net.held(), l = await net.glance(h.tokens, who); if (mine !== turn || who !== me) return; more = h.missed; list = { who, all: l }; for (const x of l) note(x.t, x.s); if (l[0]) clock = l[0].s; page.off = false; drawList(); return true; }
  catch (e) { console.error(e); if (mine === turn) { page.off = true; drawList(); } }
}
function drawList() {
  const all = list?.all, wait = page.off ? `<p>${NOT.offline.join('. ')}</p>` : `<p class="wait">Reading the chain</p><ul class="toks blank" aria-hidden="true">${`<li><a>${arches(0)}<b></b><span class="what"></span></a></li>`.repeat(3)}</ul>`;
  if (page.which === 'held') {
    put('head', `<h2>Every held royalty</h2><p>${all ? `The Coil holds ${bnb(all.reduce((n, x) => n + x.s.balance, 0n))} for ${all.length} tokens. ` : ''}This page finds them on the chain by itself, so no token can be left out.</p>`);
    put('act', all ? rows([...all].sort((a, b) => urgent(a) - urgent(b)), x => `${x.s.sale ? 'still on sale, ' : ''}${x.s.voters || 'no'} sealed ${x.s.voters === 1 ? 'ballot' : 'ballots'}`) + '<a class="key" href="#launch">Launch a token</a>' : wait);
    put('rules', `<p class="note">Anyone can launch here under any name. A name proves nothing, so compare the address too.${more ? ` ${more} could not be read just now.` : ''}</p>`);
  } else if (!me) {
    live.voters = 0; put('head', '<h2>Your ballots</h2><p>See where your ballots are waiting, what they are about to decide, and the tokens you launched.</p>'); put('act', '<button data-do="connect">Connect wallet</button>'); put('rules', '');
  } else {
    const own = list?.who === me ? all : null, seats = own?.filter(x => x.s.mine.locked) ?? [], made = own?.filter(x => x.s.mine.creator) ?? [], idle = own?.filter(x => !x.s.mine.locked && x.s.mine.tokens && ['idle', 'asking'].includes(phase(x.s))) ?? [], hot = seats.filter(x => phase(x.s) === 'asking').length;
    live.voters = seats.length;
    put('head', `<h2>Your ballots</h2><p>${!own ? 'Looking through every held token.' : !seats.length ? 'This wallet has no ballot in place.' : `${seats.length === 1 ? 'One ballot is' : `${seats.length} ballots are`} in place. ${hot ? `${hot === 1 ? 'One is' : `${hot} are`} about to be counted. You do not have to do anything, but until then you can still change ${hot === 1 ? 'it' : 'them'}.` : seats.length === 1 ? 'It counts by itself when the creator asks.' : 'They count by themselves when a creator asks.'}`}</p>`);
    put('act', !own ? wait : group('In place', seats, x => `${whole(x.s.mine.locked)} tokens locked${x.s.mine.reward ? `, ${bnb(x.s.mine.reward)} of rewards to collect` : ''}`)
      + group('Launched by you', made, x => ask(x.s)) + group('Held without a ballot', idle, x => `${whole(x.s.mine.tokens)} tokens in this wallet`)
      + (seats.length || made.length || idle.length ? '' : '<p>Pick a held token to start. Its page gives this wallet what it needs.</p>') + '<a class="key" href="#held">See every held royalty</a>');
    put('rules', own ? '<p class="note">This page cannot show what you chose. It keeps no copy, and the chain only has the sealed one. <a href="#privacy">See what can still leak</a></p>' : '');
  }
  tick(); lock();
}
const ask = s => s.abandoned ? 'You were silent for too long' : s.pending ? `You asked for ${bnb(s.pending)}` : now() < s.nextRequestAt ? `You can ask again in ${left(s.nextRequestAt)}` : s.unlocked ? `You can ask for ${bnb(s.unlocked)} now` : 'Nothing to ask for yet';

// ---------------------------------------------------------------- what was decided so far, newest first
const PAID = '<i class="coin"></i>', KEPT = `<svg class="kept" viewBox="-70 -48 98 66">${SKULL}</svg>`;
const TOLD = { delayed: 'Delayed. The objection passed.', passed: 'Released. The objection did not pass.', few: 'Released. Too few ballots for a count.', late: 'Released. Nobody counted the ballots within three days.', forced: 'Released without a count, after two delays in a row.' };
const decided = s => outcomes(s.history, { last: Number(s.round?.id ?? 0), pending: s.pending, delays: s.delays }).map(r => {
  const when = r.end ? new Date(r.end * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  return [r.what === 'delayed', TOLD[r.what], r.closedAt && r.voters ? `${when}<br>${people(r.voters)}, ${percent(r.counted, token.supply)}% of the supply` : when];
});
const history = s => {
  const li = ([no, a, b]) => `<li>${no ? KEPT : PAID}<div><b>${a}</b>${b ? `<span>${b}</span>` : ''}</div></li>`, all = decided(s); if (!all.length) return '';
  return `<h3>What was decided</h3><ol class="past-rounds">${all.slice(0, 3).map(li).join('')}</ol>${all.length > 3 ? `<details><summary>${s.cut ? 'Earlier decisions' : `${all.length - 3} earlier`}</summary><ol class="past-rounds">${all.slice(3).map(li).join('')}</ol></details>` : ''}<p class="note">Only the answer is public. Nobody learns how close it was. <a href="${EXPLORER}/address/${token.coil}" target="_blank" rel="noreferrer">See the payments on BscScan</a></p>`;
};

// ---------------------------------------------------------------- reminders. Steps of a few minutes are not worth a calendar.
const dates = () => { const s = state; if (s.abandoned || s.stepTime < 86400) return []; const mine = tab === 'creator' && s.mine?.creator, out = [], name = String(token.name ?? '').slice(0, 40), url = `${location.origin}/#${token.token}`;
  const first = beats(s) ? running(s, now()).step : opened(s);
  for (let i = first; i < (beats(s) ? first + 4 : 4); i++) { const at = Math.max(s.start + (i + 1) * s.stepTime, i === first ? s.nextRequestAt : 0); out.push({ id: `${token.token}-${mine ? 'ask' : 'step'}-${i + 1}`, at, title: mine ? `${name}: ask for step ${i + 1}` : `${name}: step ${i + 1} ${beats(s) ? 'ends' : 'opens'}`, about: mine ? `You can ask for the next part of your royalty from now on${beats(s) ? ', if people traded' : ''}. ${url}` : `From now on the creator can ask for the next part. A ballot in place counts by itself. To change it, do so before the count. ${url}` }); }
  if (mine) out.push({ id: `${token.token}-deadline`, at: s.absentAfter, early: 3 * 86400, title: `${name}: last day to show up`, about: `Show up before this, or the royalty goes to the holders. Every request or check-in moves this date, so save the calendar again after one. ${url}` });
  return out; };
const remind = () => dates().length ? `<button class="quiet" data-do="remind">${tab === 'creator' && state.mine?.creator ? 'Put my dates in my calendar' : 'Put the next steps in my calendar'}</button>` : '';
const keep = () => { save(calendar(dates(), `${location.origin}/#${token.token}`, now()), `${String(token.symbol ?? 'token').replace(/[^\w-]/g, '').slice(0, 20) || 'token'}-andromalius.ics`); say('Saved as a file. Open it to add the dates to your calendar.', null, false); };

// ---------------------------------------------------------------- launching a token. The lamps say how long a token may be quiet, so the choice of pace can be seen.
let making = false; const draft = { name: '', symbol: '', pace: 'quick' };
function openLaunch() {
  turn++; token = state = null; making = true; say(''); document.body.classList.remove('night'); document.body.classList.add('live', 'play'); $('panel').hidden = false; $('stale').hidden = true; $('tabs').hidden = true; document.title = 'Launch a token, Andromalius'; scrollTo(0, 0); live.bare = true; live.voters = 0; live.red = 0; live.p = .215;
  put('head', '<h2>Launch your token</h2><p>The Coil holds your royalty from the first trade. After each step a quarter of the new royalty is free, and the rest only as fast as people keep trading. You ask for every release, and your holders can delay it.</p>'); opens();
  put('act', `<form id="make" novalidate><div><label for="mk-name">Name</label><input id="mk-name" name="name" maxlength="32" autocomplete="off" placeholder="Golden Serpent"></div><div><label for="mk-symbol">Symbol</label><input id="mk-symbol" name="symbol" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="GOLD"></div>
    <fieldset class="pick"><legend>How long is one step?</legend><label><input type="radio" name="pace" value="quick">Two minutes, to see all of it today</label><label><input type="radio" name="pace" value="week">One week, like a real launch</label></fieldset><button class="wide"></button></form><div id="poor"></div>`);
  put('rules', `<details><summary>What is the same for every launch here</summary><p>Launching costs only the network fee, about 0.0005 test BNB. ${whole(TERMS.supply)} tokens exist. ${whole(TERMS.sold)} of them are sold until ${TERMS.goal} test BNB is raised, then the rest goes into an exchange pool.</p><p>Every trade pays a tax of 1%. The Coil gets ${TERMS.royalty}% of it as your royalty, the holders get ${TERMS.holders}%. 6% of the royalty goes to the makers of The Coil.</p><p>Only this wallet can ever ask for the royalty. If it stays silent for 60 days, the holders get all of it. None of this can be changed after the launch.</p></details><p class="note">This is BSC testnet, on our own copy of OpenFour. Anyone may launch here. On BNB Chain, Four.meme approves each launch.</p>`);
  for (const k of ['name', 'symbol', 'pace']) $('make').elements[k].value = draft[k]; ready();
}
const opens = () => { const { step } = PACES[draft.pace]; put('facts', `${lamps(0)}<p>One lamp goes out for each step of ${span(step)} with too little trading. If all four are out, after ${span(step * QUIET)}, what is held goes to your holders.</p>`); };
const ready = () => { const b = $('make')?.querySelector('button'); if (b) b.textContent = me ? 'Launch it' : 'Connect wallet'; lock(); const who = me, p = $('poor'); if (!p) return; if (!me) p.innerHTML = ''; else net.gas(me).then(g => { if (making && me === who) $('poor').innerHTML = g < net.LOW ? POOR() : ''; }).catch(() => {}); };
async function fund() { if (busy) return; busy = true; lock(); try { await net.gift(me, say); say('The test BNB is in your wallet. Now you can launch.', null, false); } catch (e) { say(net.explain(e), null, false); } finally { busy = false; ready(); } }
async function make() {
  if (!me) return connect(); const name = draft.name.trim(), symbol = draft.symbol.trim().toUpperCase();
  if (!name) return say('Give your token a name.', null, false); if (!symbol) return say('Give your token a symbol.', null, false);
  if (busy) return; busy = true; lock(); say('Checking.');
  try { const { token: t, hash } = await launch({ name, symbol, pace: draft.pace }, say); draft.name = draft.symbol = ''; tab = 'holders'; news = ['Launched. Its royalty is held from now on.', hash, false]; location.hash = t; }
  catch (e) { say(net.explain(e), null, false); } finally { busy = false; lock(); }
}
$('act').addEventListener('input', e => { if (making && e.target.name in draft) { draft[e.target.name] = e.target.value; if (e.target.name === 'pace') opens(); } });

// ---------------------------------------------------------------- what an answer gives away. The visitor hands envelopes to the creator and sees when their own ballot can be read.
let table = null;
const talked = new Set();
try { new PerformanceObserver(l => { let more = false; for (const e of l.getEntries()) { const h = URL.canParse(e.name) ? new URL(e.name).host : ''; if (h && !talked.has(h)) { talked.add(h); more = true; } } if (more && table) limits(); }).observe({ type: 'resource', buffered: true }); } catch { /* an old browser: nothing is marked */ }
const SERVERS = [
  [location.host, 'The host of this page', 'Sees your IP address. It does not see which token you open. If you ask for a guest wallet or test BNB, it sees that wallet too.'],
  ['bsc-testnet-rpc.publicnode.com', 'A public BNB Chain node', 'Sees your IP address, the token you open and, once connected, your wallet.'],
  ['data-seed-prebsc-1-s1.bnbchain.org:8545', 'A second node, as a backup', 'Sees the same, when the first one does not answer.'],
  ['bsc-mainnet.public.blastapi.io', 'A node with old records', 'Sees your IP address and the token you rewind.'],
  ['relayer.testnet.zama.org', 'Zama', 'Sees your IP address once you start a ballot, and your wallet when you seal one. Sees your IP address when you open a verdict. It also writes your wallet and this ballot box on its own public chain, seconds before the ballot reaches BNB Chain and even if you never send it. Never your choice.'],
  ['zama-mpc-testnet-public-efd88e2b.s3.eu-west-1.amazonaws.com', 'Zama’s public key, stored at Amazon', 'Sees your IP address once you start a ballot.'],
  ['ethereum-sepolia-rpc.publicnode.com', 'A public Ethereum test node', 'Zama’s kit reads its own settings there. Sees your IP address.'],
];
function openPrivacy() {
  turn++; token = state = null; table = [false, false, false, false]; say(''); document.body.classList.remove('night'); document.body.classList.add('live', 'play'); $('panel').hidden = false; $('stale').hidden = true; $('tabs').hidden = true; document.title = 'What an answer gives away, Andromalius'; scrollTo(0, 0); live.bare = false; live.red = 0; live.p = .71;
  put('head', '<h2>What an answer gives away</h2><p>Your ballot is never opened. The yes or no at the end is public, though, and a creator with many wallets can learn from it. Tap an envelope beside yours to pretend the creator owns that wallet too.</p>'); limits(); deal();
}
function deal() {
  const n = table.length + 1, owned = table.filter(Boolean).length, p = proven(n, owned), others = n - 1 - owned, right = Math.round(guess(n, owned) * 100); live.voters = n;
  const chance = `Without an answer it would be 50%, a coin flip. This counts ${others === 1 ? 'the other holder' : 'the other holders'} as undecided.`;
  const [big, text] = !owned ? [`${right}% right`, `${chance} Nothing is proven: whatever the answer is, your ballot could be either.`]
    : p === 1 ? ['100% right', 'Everyone beside you is the creator, so the answer is your ballot. We did this on our own test token and it worked.']
    : p ? [`${right}% right`, `${chance} 1 time in ${1 / p} the creator does not have to guess, because the answer proves your ballot.`]
    : [`${right}% right`, `${chance} The creator owns ${owned} of the ${n} wallets, too few to prove your ballot.`];
  const at = document.activeElement?.dataset?.seat;
  put('facts', `<div class="table"><span class="seat">${NOTE}Yours</span>${table.map((o, i) => `<button class="seat" data-seat="${i}" aria-pressed="${o}" aria-label="Holder ${i + 2}${o ? ', belongs to the creator' : ''}">${NOTE}${o ? 'Creator' : 'Holder'}</button>`).join('')}</div><div aria-live="polite"><p>After one answer, a guess about your ballot is</p><p class="shown">${big}</p><p>${text}</p></div>`);
  put('act', `${n < 10 ? '<button data-deal="add">Add a real holder</button>' : ''}${owned || n > 5 ? '<button class="quiet" data-deal="again">Start again</button>' : ''}`);
  if (at != null) $('facts').querySelector(`[data-seat="${at}"]`)?.focus();
}
$('facts').addEventListener('click', e => { const i = e.target.closest('[data-seat]')?.dataset.seat; if (i != null && table) { table[i] = !table[i]; deal(); } });
$('act').addEventListener('click', e => { const d = e.target.closest('[data-deal]')?.dataset.deal; if (!d || !table) return; if (d === 'add') table.push(false); else table = [false, false, false, false]; deal(); });
const limits = () => put('rules', `<h3>What protects you</h3><p>Real company. With fewer than five wallets nothing is opened, and the creator is paid. The contract cannot tell whether five wallets are five people. More holders make a guess worse. Several answers in a row also say more than one.</p>
  <h3>What can still be guessed</h3><p>Everyone sees your wallet, the amount you lock, and when you join, seal again or leave. Locking may already look like doubt.</p><p>If you are the only one who changed a ballot between two releases and the answer flips, that ballot can be worked out. Sealing the same answer again helps to hide others. Doing it right after bad news may look like a change of mind.</p><p>Selling right after a release says something too.</p>
  <h3>Who this page talks to</h3><p>These servers and no others. The page is not allowed to reach anything else, and nobody counts your visits here.</p><ul class="servers">${SERVERS.map(([h, a, b]) => `<li class="${talked.has(h) ? 'lit' : ''}"><i></i><div><b>${a}</b><span>${b}</span><span>${talked.has(h) ? 'Contacted since you opened this page' : 'Not contacted so far'}</span></div></li>`).join('')}</ul><p>This browser keeps the public numbers of the last six held tokens you opened, for when BNB Chain is slow. It keeps nothing about your ballots.</p>
  <h3>How we attacked our own vote</h3><p>Opening one ballot or the count through Zama was refused, to the public and to the creator. So was reusing the sealed ballot of someone else. In 27 sealed ballots, neither the size nor the network fee nor the time gave the choice away.</p><p>Owning every other wallet worked. That limit is not solved, and no contract can see it.</p><a class="key" href="#try">Try a sealed vote</a>`);

// ---------------------------------------------------------------- the rehearsal: the same play with a made-up token. Nothing here touches a wallet, Zama or the chain.
let act2 = null;
const SCENES = {
  ask: () => ({ p: .71, voters: 4, head: 'The creator is asking', text: 'They want the 0.25 BNB that trading has freed so far. They have said nothing for two weeks. You are one of five holders with the same amount, and the other four have sealed their ballots. What should yours say?', keys: [['pass', 'Let it pass'], ['object', 'Object']] }),
  sealed: () => ({ p: .71, voters: 5, head: 'Your ballot is in the crowd', text: 'Five envelopes, all alike. None of them is ever opened, and the count stays shut too. Only one light will be lit.', keys: [['open', 'Open the verdict']] }),
  verdict: () => ({ p: .85, voters: 5, head: act2.passed ? 'The objection passed' : 'Not enough objected', text: `${act2.object === act2.passed ? '' : act2.object ? 'You objected, but ' : 'You let it pass, but '}${act2.object === act2.passed ? act2.passed ? 'At' : 'Fewer' : act2.passed ? 'at' : 'fewer'} ${act2.passed ? 'least' : 'than'} three of the five objected${act2.passed ? ', so the release waits' : ', so the creator is paid'}. Who they were and how close it was stays sealed.`, keys: [['after', 'What happens to the gold?']] }),
  after: () => ({ p: act2.passed ? .235 : .375, voters: 5, head: act2.passed ? 'The gold stays put' : 'The creator is paid', text: act2.passed ? 'The release waits one full step. Then the creator may ask again, and your ballot is already there.' : 'This part is released. The rest stays held until people trade for it. Your ballot stays sealed and counts again next time.', keys: [['real', 'Seal a real ballot'], ['again', 'Play it again']] }),
};
function rehearse(step) {
  const s = SCENES[act2.step = step](); live.bare = false; live.voters = s.voters; live.red = act2.passed ? 1 : 0; live.p = s.p;
  put('head', `<h2>${s.head}</h2><p>${s.text}</p>`); put('facts', step === 'ask' ? seals(4, 1) : step === 'after' ? gates(act2.passed ? 0 : 1, i => !act2.passed && !i ? 'Open' : 'Closed') : seals(5)); put('act', s.keys.map(([k, w], i) => `<button class="wide${i && step !== 'ask' ? ' quiet' : ''}" data-play="${k}">${w}</button>`).join('')); put('rules', '<p class="note">This is a rehearsal with a made-up token. Nothing is encrypted or sent. On a real token the ballot is encrypted in your browser with Zama. <a href="#privacy">See what an answer still gives away</a></p>');
}
function openRehearsal() {
  turn++; token = state = null; act2 = { step: 'ask', passed: false }; say(''); document.body.classList.add('live', 'play'); $('panel').hidden = false; $('stale').hidden = true; $('tabs').hidden = true; put('facts', ''); document.title = 'Rehearsal, Andromalius'; scrollTo(0, 0); rehearse('ask');
}
const PLAY = { pass: () => cast(false), object: () => cast(true), open: () => rehearse('verdict'), after: () => rehearse('after'), again: () => { act2.passed = false; rehearse('ask'); }, real: () => { location.hash = DEMO; } };
// four coin flips and your answer; three of five is the 60% The Seal asks for
const cast = objects => { act2.object = objects; act2.passed = [0, 1, 2, 3].reduce((n) => n + (Math.random() < .5), +objects) >= 3; const red = act2.passed; rehearse('sealed'); act2.passed = red; };
$('act').addEventListener('click', e => { const k = e.target.closest('[data-play]')?.dataset.play; if (k && act2) { PLAY[k](); $('head').querySelector('h2').focus?.(); } });

const notice = m => { if (document.body.classList.contains('live')) say(m, null, false); else { const el = document.querySelector('#check .msg'); el.textContent = m; el.scrollIntoView({ block: 'center' }); } };
// Phones have no wallet in their browser. The wallet app has a browser of its own, and this opens the same page in there.
const safe = u => u.replace(/[^\w\-.~:/?#=&%]/g, encodeURIComponent).replace(/&/g, '&amp;'); // `esc` shortens long text, and a link has to stay whole
const phone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
function noWallet() {
  const d = $('none'), there = location.host + location.pathname + location.hash;
  d.innerHTML = phone() ? `<h2>No wallet needed</h2><p>This page can make you a guest wallet for BSC testnet, with a little test BNB in it. Everything you do with it is real, except the money.</p><div><button data-guest>${net.hasGuest() ? 'Use my guest wallet' : 'Make a guest wallet'}</button></div><p>Or use your own. Wallet apps have a browser that opens this page.</p><div><a class="button quiet" href="https://link.metamask.io/dapp/${safe(there)}">Open in MetaMask</a><button class="quiet" data-copy="${safe(location.href)}">Copy the link for another wallet</button></div><button class="quiet" data-shut>Close</button>`
    : `<h2>No wallet needed</h2><p>This page can make you a guest wallet for BSC testnet, with a little test BNB in it. Everything you do with it is real, except the money.</p><div><button data-guest>${net.hasGuest() ? 'Use my guest wallet' : 'Make a guest wallet'}</button></div><p>Or install one, for example MetaMask, and load this page again.</p><div><a class="button quiet" href="https://metamask.io/download" target="_blank" rel="noreferrer">Get MetaMask</a></div><button class="quiet" data-shut>Close</button>`;
  d.showModal();
}
$('none').addEventListener('click', e => { if (e.target === $('none') || e.target.closest('[data-shut],[data-guest]')) $('none').close(); if (e.target.closest('[data-guest]')) beGuest(); });
// A guest is taken as far as the ballot: wallet, test BNB, free tokens, and the full amount filled in.
async function beGuest() {
  if (busy) return; busy = true; lock();
  try { account(await net.connect(await net.guest(notice), account)); await refresh().catch(() => {}); if (token) down(); notice(token ? 'Your guest wallet is ready. It stays in this browser.' : 'Your guest wallet is ready. Pick a token or launch one.'); }
  catch (e) { notice(net.explain(e)); return; } finally { busy = false; lock(); }
  if (token && state?.free && state.mine && !state.mine.had && !state.mine.tokens && !state.mine.locked) await run('take', JOBS.take);
  if (token && state?.mine?.tokens && !state.mine.locked) { amount = whole(most()); draw(); }
}
async function pickWallet() {
  const list = net.wallets(); if (!list.length) { noWallet(); return null; }
  return new Promise(ok => { const d = $('pick'); d.querySelector('div').replaceChildren(...list.map(w => { const b = document.createElement('button'); b.textContent = w.info.name; b.onclick = () => { ok(w.provider); d.close(); }; return b; }), Object.assign(document.createElement('button'), { className: 'quiet', textContent: 'A guest wallet, made by this page', onclick: () => { d.close(); beGuest(); } })); d.querySelector(':scope > .quiet').onclick = () => d.close(); d.onclose = () => ok(null); d.showModal(); });
}
const account = a => { me = a; $('wallet').querySelector('.lab span').textContent = $('wallet').ariaLabel = a ? short(a) : 'Connect wallet'; $('wallet').classList.toggle('on', !!a); choice = null; amount = ''; again = false; if (state) state.mine = null; if (making) ready(); if (page) { drawList(); find(); } refresh().catch(() => {}); };
// Getting a wallet takes a while, and so does the key. Both start with the same tap, unless the visitor asked to save data.
const early = () => { if (sure && state && token?.seal && tab === 'holders' && !navigator.connection?.saveData) net.prepare(token); };
async function connect() { early(); const p = await pickWallet(); if (!p) return; try { account(await net.connect(p, account)); say(''); if (token) down(); } catch (e) { notice(net.explain(e)); } }

const DONE = { request: 'Asked. The new state is on the page.', checkIn: 'Noted. The deadline moved.', leave: 'Your tokens and their rewards are back in your wallet.', reward: 'Collected.', share: 'Shared with all holders.', claim: 'Claimed.', bring: 'It is in The Coil now.', gift: 'The test BNB is in your wallet.', take: 'The tokens are in your wallet. Now you can seal a ballot.', buy: 'Bought. The tokens are in your wallet.', ballot: 'Sealed and sent. This page keeps no copy of your choice.' };
async function run(what, job) {
  if (busy) return; busy = true; lock(); say('Checking.'); const before = state.mine?.ballot, sent = () => { choice = null; amount = ''; again = false; };
  try { const hash = await job(say); if (what === 'ballot') sent(); await refresh().catch(() => {}); say(what === 'count' ? (state.round.state === ROUND.Objected ? 'Applied. The release is delayed.' : 'Applied. The creator is paid.') : DONE[what], hash, false); }
  catch (e) {
    // A slow node can lose the answer to a transaction that did land, so the chain is asked before anything is called a failure.
    const words = net.explain(e); await refresh().catch(() => {});
    if (what === 'ballot' && state?.mine?.locked && state.mine.ballot !== before) { sent(); draw(); say(DONE.ballot, null, false); } else say(words, null, false);
  } finally { busy = false; lock(); }
}
const JOBS = { request: s => net.request(token, s), checkIn: s => net.checkIn(token, s), count: s => net.count(token, state.round.id, s, refresh), leave: s => net.leave(token, s), reward: s => net.reward(token, s), share: s => net.share(token, s), claim: s => net.claim(token, s), take: s => net.take(token, s), bring: s => net.bring(token, s), gift: s => net.gift(me, s) };

// The way to a ballot is in sight at once. The form itself is further down, so the button leads there.
const lead = f => { const s = state, m = s.mine; if (!['idle', 'asking'].includes(f) || m?.locked || m?.creator || me && !m) return ''; const words = me ? 'Seal a ballot' : invite(); return `<button class="lead">${words}</button>`; };
const down = () => $('tabs').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' });
$('head').addEventListener('click', e => { if (!e.target.closest('.lead')) return; if (tab !== 'holders') { tab = 'holders'; draw(); } if (me) down(); else connect(); });
$('act').addEventListener('click', e => { const what = e.target.closest('[data-do]')?.dataset.do; if (!what) return; if (what === 'connect') connect(); else if (what === 'remind') keep(); else if (what === 'gift' && making) fund(); else if (what === 'all') { amount = whole(most()); fill(); } else if (what === 'again' || what === 'keep') { again = what === 'again'; choice = null; draw(); } else run(what, JOBS[what]); });
$('act').addEventListener('input', e => { if (e.target.name === 'b') { choice = e.target.value; } if (e.target.id === 'pay') pay = e.target.value; if (e.target.id === 'amt') { amount = e.target.value; hint(); } });
$('act').addEventListener('submit', e => {
  e.preventDefault(); if (e.target.id === 'make') return make();
  if (e.target.id === 'buy') { let n = 0n; try { n = parseEther(pay.trim().replace(',', '.')); } catch { /* not a number */ } if (n <= 0n) return say('Enter how much test BNB to spend, for example 0.002.', null, false); if (n >= state.mine.gas) return say('This wallet does not hold that much test BNB.', null, false); return run('buy', s => net.buy(token, n, s)); }
  const stays = state.mine.locked > 0n, n = stays ? 0n : typed(), objects = choice === 'object';
  if (!choice) { e.target.elements.b[0].focus(); return say('Choose one: let them pass, or object.', null, false); }
  if (!stays && !n) { $('amt').focus(); return say('Enter how many tokens to lock.', null, false); }
  if (n > state.mine.tokens) return say('This wallet does not hold that many tokens.', null, false);
  run('ballot', s => net.ballot(token, n, objects, s));
});
for (const n of ['holders', 'creator']) $('t-' + n).onclick = () => { tab = n; draw(); };
$('tabs').onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { tab = tab === 'holders' ? 'creator' : 'holders'; draw(); $('t-' + tab).focus(); } };
// a connected wallet opens a small purse: which account, which network, and the way out
const purse = $('purse'), shut = () => { purse.hidden = true; };
async function openPurse() {
  purse.innerHTML = `<p><b>${short(me)}</b><button data-copy="${me}" aria-label="Copy your address">Copy</button></p>${net.isGuest() ? '<p>Your guest wallet. Its key is only in this browser, and clearing the site data deletes it.</p>' : ''}<p class="net"><i></i><span>Checking the network</span></p><a href="${EXPLORER}/address/${me}" target="_blank" rel="noreferrer">See it on BscScan</a><a href="#mine">Your ballots</a><button data-purse="leave" class="wide">Disconnect</button>`; purse.hidden = false; purse.querySelector('button').focus();
  const ok = await net.onTestnet().catch(() => false), n = purse.querySelector('.net'); if (!n) return; n.classList.toggle('off', !ok); n.querySelector('span').textContent = ok ? 'On BSC testnet' : 'On another network'; if (!ok) n.insertAdjacentHTML('beforeend', '<button data-purse="switch">Switch</button>');
}
purse.addEventListener('click', async e => { if (e.target.closest('[href="#mine"]')) shut(); const what = e.target.closest('[data-purse]')?.dataset.purse; if (what === 'leave') { net.disconnect(); account(null); shut(); $('wallet').focus(); } if (what === 'switch') try { await net.rightChain(); openPurse(); } catch (x) { shut(); notice(net.explain(x)); } });
$('wallet').onclick = () => me ? purse.hidden ? openPurse() : shut() : connect();
const ways = $('ways'), menu = $('menu'), fold = open => { ways.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); menu.ariaLabel = open ? 'Close menu' : 'Menu'; };
menu.onclick = () => fold(!ways.classList.contains('open')); ways.onclick = e => { if (e.target.closest('a')) fold(false); };
addEventListener('pointerdown', e => { if (!purse.hidden && !purse.contains(e.target) && !$('wallet').contains(e.target)) shut(); if (!ways.contains(e.target) && !menu.contains(e.target)) fold(false); });
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!purse.hidden) { shut(); $('wallet').focus(); } if (ways.classList.contains('open')) { fold(false); menu.focus(); } } });
// a link to the section you are already at still has to go there
addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a && a.hash === location.hash && !document.body.classList.contains('live')) route(); });
addEventListener('click', async e => { const b = e.target.closest('[data-copy]'); if (!b || b.was) return; b.was = b.textContent; try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; } catch { b.textContent = 'Not copied'; } setTimeout(() => { b.textContent = b.was; b.was = null; }, 1600); });
{ const here = new IntersectionObserver(es => { for (const e of es) { const a = ways.querySelector(`[href="#${e.target.id}"]`); if (e.isIntersecting) a?.setAttribute('aria-current', 'true'); else a?.removeAttribute('aria-current'); } }, { rootMargin: '-45% 0px -54% 0px' }); for (const i of ['how', 'check', 'replay', 'questions']) here.observe($(i)); }
{ const el = document.querySelector('footer .net'); let seen = false, timer; const ask = async () => { clearTimeout(timer); if (!seen) return; if (!document.hidden) try { const n = await net.height(); el.classList.remove('off'); el.querySelector('span').textContent = `BSC testnet, block ${n.toLocaleString('en')}`; } catch { el.classList.add('off'); el.querySelector('span').textContent = 'BSC testnet is not answering'; } timer = setTimeout(ask, 5000); }; new IntersectionObserver(([e]) => { seen = e.isIntersecting; ask(); }).observe(el); }
// The menu is light over the stage and dark over the lit token section.
const over = new Map(), shade = new IntersectionObserver(es => { for (const e of es) over.set(e.target.id, e.isIntersecting); const c = document.querySelector('nav').classList; c.toggle('ink', !!over.get('lit')); c.toggle('dusk', !!(over.get('how') || over.get('questions') || over.get('seat') || over.get('check') || over.get('replay'))); }, { rootMargin: '-36px 0px -94% 0px' });
for (const i of ['how', 'questions', 'seat', 'check', 'replay', 'lit']) shade.observe($(i));
// The name at the very end is only visible where the visitor holds the lamp.
const foot = document.querySelector('footer'); foot.addEventListener('pointerleave', () => foot.classList.remove('held')); foot.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; foot.classList.add('held'); const r = foot.querySelector('.mark').getBoundingClientRect(); foot.style.setProperty('--x', `${e.clientX - r.left}px`); foot.style.setProperty('--y', `${e.clientY - r.top}px`); }, { passive: true });
// The doors on the start page. What they say is read from the chain and checked like any other token, once, when they come into view.
$('real').href = `#${DEMO}`;
for (const [id, address] of [['demo', DEMO], ['ash', ASH], ['direct', DIRECT]]) {
  const el = $(id), text = el.querySelector('span'); el.href = '#' + address; let asked = false; el.querySelector('svg').innerHTML = gateway(id, id !== 'direct', false);
  new IntersectionObserver(([e]) => el.classList.toggle('near', e.isIntersecting), { threshold: .45 }).observe(el);
  new IntersectionObserver(async ([e], o) => {
    if (!e.isIntersecting || asked) return; asked = true; let gold = null;
    try { const t = await net.inspect(address), s = t.ok && await net.load(t, null); note(t, s); gold = !!s && s.balance > 0n; if (t.name) el.querySelector('strong').textContent = t.name.slice(0, 40); text.innerHTML = s && beats(s) && dark(s) ? `Its trading stopped<br>${bnb(given(s))} went to its holders<br>One step lasted ${span(s.stepTime)}` : s ? `${bnb(s.balance)} held<br>${s.voters} sealed ${s.voters === 1 ? 'ballot' : 'ballots'}<br>One step lasts ${span(s.stepTime)}` : t.why === 'direct' ? 'No vault around it<br>Its creator is paid directly' : NOT[t.why][0]; }
    catch { asked = false; text.textContent = NOT.offline[0]; setTimeout(() => { o.unobserve(el); o.observe(el); }, 8000); } text.classList.remove('wait');
    if (gold !== null) { el.querySelector('svg').innerHTML = gateway(id, id !== 'direct', gold); void el.offsetWidth; el.classList.add('known'); }
  }, { rootMargin: '60% 0px' }).observe(el);
}
new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)) { o.disconnect(); ahead(); } }, { rootMargin: '60% 0px' }).observe($('check'));
for (const f of document.querySelectorAll('#ask .look, #panel .look')) f.onsubmit = e => {
  e.preventDefault(); const v = f.querySelector('input').value.trim(), m = f.querySelector('.msg');
  if (/^0x[0-9a-f]{40}$/i.test(v)) { if (m) m.textContent = ''; if (location.hash === '#' + v) open(v); else location.hash = v; }
  else if (m) m.textContent = NOT.address[1]; else { turn++; state = null; token = { ok: false, why: 'address' }; draw(); }
};

setInterval(() => { if (!document.hidden && (state || page && list) && tick()) state ? draw() : drawList(); }, 1000);
// When the network is down: say how old the numbers are, and keep asking, a little less often. Coming back online or back to the page asks at once.
let missed = 0, next, polling = false;
async function poll() {
  if (polling) return; polling = true; clearTimeout(next);
  if (!busy && !document.hidden) {
    if (state || token?.why === 'offline') { const mine = turn; try { await (reading?.mine === mine && reading.who === me ? reading.job : refresh()); missed = 0; } catch { missed++; if (mine === turn) silent(); } }
    else if (page && (list || page.off)) { if (await find()) missed = 0; else missed++; }
  }
  polling = false; next = setTimeout(poll, missed ? Math.min(6000, 2000 + 1000 * missed) : 6000);
}
next = setTimeout(poll, 6000); addEventListener('online', poll); addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
net.onKey(progress); net.discover(); addEventListener('hashchange', route); route();
