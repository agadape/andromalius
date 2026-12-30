// The rewind: a heap of coins is what a real creator was paid, the serpent climbing its stairs is what The Coil would have released by the same day.
import { DAY, DAYS, STEP, paidBy, coilOf, onDay, readPayouts } from './replay.js';
import SAVED from './replays.json';

const NOT = { unknown: 'Four.meme does not know this address. It has to be a token launched there, on BNB Chain itself.', none: 'This Four.meme token pays no royalty to a creator, so there is nothing to rewind.', unpaid: 'This token has not paid its creator anything yet.', offline: 'The BNB Chain node did not answer. Try again in a moment, or pick one of the examples.' };
const still = matchMedia('(prefers-reduced-motion:reduce)').matches, clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const num = n => n === 0 ? '0' : n >= 1000 ? Math.round(n).toLocaleString('en') : n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n >= .01 ? n.toFixed(2) : n < .0001 ? '<0.0001' : n.toFixed(4);
const length = d => { const m = d * 1440, one = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`; return m < 90 ? one(Math.max(1, Math.round(m)), 'minute') : m < 2880 ? one(Math.round(m / 60), 'hour') : one(Math.round(d), 'day'); };

export function rewind({ skin, puppet, wicks, SKULL, LEAF, LEAFDOOR, live }) {
  const box = document.getElementById('replay'), $ = s => box.querySelector(s), scene = $('.scene'), dial = $('[type=range]'), msg = $('.msg'), again = $('.again'), shown = ['.day', '.paid', '.out', '.kept'].map($);
  let data = null, coil = null, geo = null, at = 0, playing = 0, turn = 0, started = false, cut = null, wick = -1;
  const releasedBy = d => onDay(coil, d).out, last = () => Math.min(DAYS, (data.now - data.launch) / DAY);

  function build() { // everything is drawn once; playing only moves a curtain, the creator and the serpent's head
    if (!data) return; const W = scene.clientWidth, H = scene.clientHeight; if (!W) return; cut = live.cut;
    const small = W < 760, tall = small ? 96 : 150, L = small ? 34 : 90, R = small ? 46 : 110, w = small ? 17 : 26, base = H - (small ? 78 : 104), room = base - tall - 24, end = last(), top = Math.max(paidBy(data.points, end), 1e-12);
    const X = d => L + d / DAYS * (W - L - R), Y = v => base - v / top * room, rise = small ? 11 : 20;
    const heap = [...data.points.filter(p => p[0] <= end), [end, paidBy(data.points, end)]].map(([d, v]) => `${X(d).toFixed(1)} ${Y(v).toFixed(1)}`);
    const lift = d => { let y = Y(0); for (let k = 1; k * STEP <= end; k++) { const t = clamp((X(d) - X(k * STEP)) / rise, 0, 1), e = t * t * (3 - 2 * t); y += (Y(releasedBy(k * STEP)) - Y(releasedBy(k * STEP - .01))) * e; } return y - w * .5; };
    const body = []; let px = 0, py = 0; for (let x = -30; x <= X(end); x += .5) { const y = x < X(0) ? base - w * .5 : lift((x - L) / (W - L - R) * DAYS); if (!body.length || Math.hypot(x - px, y - py) > 5) { body.push([x, y]); px = x; py = y; } }
    const gate = k => { const s = small ? .27 : .4, d = k * STEP, name = `Day ${d}`; return `<g transform="translate(${X(d).toFixed(1)} ${(base + (small ? 52 : 74)).toFixed(1)}) scale(${s})" class="gate" data-day="${d}"><path d="${LEAF}" transform="scale(1.110 1.070)" fill="#170509" stroke="#e9a33a" stroke-width="3"/><path d="${LEAF}" fill="url(#r-lit)"/>${LEAFDOOR(1)}${LEAFDOOR(-1)}</g><text x="${X(d).toFixed(1)}" y="${H - 6}" text-anchor="middle">${name}</text>`; };
    const area = `M${X(0)} ${base}L${heap.join('L')}L${X(end).toFixed(1)} ${base}Z`, line = 'M' + heap.join('L');
    const sheet = `width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"`, tiny = 'width="1" height="1"';
    scene.innerHTML = `<div class="lamp"></div><svg ${sheet}><defs><radialGradient id="r-lit" cx=".5" cy=".7" r=".75"><stop stop-color="#fff6d8"/><stop offset=".4" stop-color="#ffc04d"/><stop offset="1" stop-color="#c33c17"/></radialGradient>
      <pattern id="r-coin" width="27" height="42" patternUnits="userSpaceOnUse"><rect width="27" height="42" fill="#170509"/>${[[0, 0], [27, 0], [13.5, 21], [0, 42], [27, 42]].map(([x, y]) => `<g transform="translate(${x} ${y})"><circle r="14" fill="#170509"/><circle r="12.600" fill="#d9801f"/><circle r="9.800" fill="#170509"/><circle r="8.600" fill="#f0a02e"/><path d="M-5 0 0-5 5 0 0 5Z" fill="#170509"/><path d="M-2 0 0-2 2 0 0 2Z" fill="#ffe08a"/></g>`).join('')}</pattern></defs>
      <g class="ghost"><path d="${area}" fill="#f0a02e" opacity=".16"/><path d="M${body.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="#ffc05a" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round" opacity=".7"/></g>
      ${[1, 2, 3, 4, 5].map(gate).join('')}
      </svg><div class="past"><svg ${sheet}><path d="${area}" fill="url(#r-coin)"/><path d="${line}" fill="none" stroke="#ffe7a6" stroke-width="3" stroke-linejoin="round"/>${skin(body, w)}</svg></div>
      <svg class="skull" ${tiny}><g transform="scale(${-w / 21} ${w / 21})">${SKULL}</g></svg><svg class="who" ${tiny}><g transform="scale(${tall / 1.98})">${puppet('arm', -.24, -.07, .6, 14)}${puppet('maker', 0, 0, .86)}<g transform="translate(.23 -.26) rotate(-24)">${puppet('arm', 0, .24, .6)}<g transform="translate(0 .47) rotate(-62)">${puppet('hand', 0, .22, .6)}</g></g></g></svg>`;
    geo = { X, Y, W, L, R, tall, w, lift, base, past: scene.querySelector('.past'), film: scene.querySelector('.past svg'), who: scene.querySelector('.who'), skull: scene.querySelector('.skull'), lamp: scene.querySelector('.lamp'), gates: [...scene.querySelectorAll('.gate')] };
    dial.style.marginLeft = `${L - 17}px`; dial.style.width = `${W - L - R + 34}px`; dial.max = end.toFixed(2); show(at);
  }
  function show(d) {
    at = d; if (!geo) return; const paid = paidBy(data.points, d), c = onDay(coil, d), out = c.out, x = geo.X(d), sy = geo.lift(d), y = Math.min(geo.Y(paid), sy - geo.w * .5);
    // a curtain slides over the finished picture and the picture slides back under it, so nothing has to be painted again
    const move = (el, a, b, more = '') => { el.style.transform = `translate3d(${a.toFixed(2)}px,${b.toFixed(2)}px,0)${more}`; }; move(geo.past, x - geo.W, 0); move(geo.film, geo.W - x, 0);
    move(geo.who, x - geo.tall * .1, y - geo.tall * .5 + 3, playing ? ` rotate(${(Math.sin(performance.now() / 110) * 3).toFixed(1)}deg)` : ''); move(geo.skull, x + geo.w * .4, sy); move(geo.lamp, x, y);
    for (const g of geo.gates) g.classList.toggle('open', d >= +g.dataset.day - 1e-6);
    const put = (c, t) => { if (c.textContent !== t) c.textContent = t; }; put(shown[0], d < 1 ? `Hour ${Math.floor(d * 24 + 1e-6)}` : `Day ${Math.floor(d + 1e-6)}`); put(shown[1], `${num(paid)} ${data.unit}`); put(shown[2], `${num(out)} ${data.unit}`); put(shown[3], `${num(Math.max(0, paid - out))} ${data.unit}`); put($('.held dt'), c.died ? 'Goes to the holders' : 'Still held'); if (wick !== c.quiet) $('.wick').innerHTML = wicks(wick = c.quiet);
    if (document.activeElement !== dial || playing) dial.value = d; dial.style.setProperty('--at', `${d / last() * 100}%`); dial.setAttribute('aria-valuetext', `Day ${d.toFixed(1)}: ${num(paid)} ${data.unit} paid, ${num(out)} released by The Coil`);
  }
  function words() {
    const { points, most, total, unit, name, token, now } = data, age = last(), fast = most < STEP, held = paidBy(points, most), end = paidBy(points, last()), day = Math.floor(last() + .01), c = onDay(coil, last()), rest = Math.max(0, end - c.out), much = rest > end * .1, sum = n => `${num(n)} ${unit}`;
    $('.name').textContent = name; $('.moral h3').textContent = fast ? `${Math.floor(held / total * 100)}% was paid within ${length(Math.max(most, 1 / 1440))}` : age < 28 ? 'This one is still young' : `90% took ${length(most)} to arrive`;
    $('.moral h3 + p').textContent = c.died ? `Then the trading stopped. The Coil would have released ${sum(c.out)}. The other ${sum(rest)} would belong to the holders by day ${c.died * STEP}, after four quiet weeks in a row.`
      : age < STEP ? `It is ${length(age)} old and has paid its creator ${sum(total)} so far. The Coil releases nothing in the first week.` : much ? `By day ${day} The Coil would have released ${sum(c.out)}. The other ${sum(rest)} would still be held, until people trade enough to free it.`
      : `People kept trading, so by day ${day} The Coil would have released ${sum(c.out)} of ${sum(end)}. A creator whose token lives gives up only the wait, and the 6% that goes to the makers of Andromalius.`;
    const a = $('.proof'); a.href = `https://bscscan.com/address/${token}`; a.textContent = `${token.slice(0, 6)}…${token.slice(-4)} on BscScan`; $('.read').textContent = `${num(total)} ${unit} paid in total, read on ${new Date(now * 1000).toLocaleDateString('en-GB', { dateStyle: 'medium' })}.`;
    $('tbody').innerHTML = [1, 7, 14, 21, 28, 35].filter(d => d <= age + .01).map(d => `<tr><th scope="row">Day ${d}</th><td>${num(paidBy(points, d))}</td><td>${num(releasedBy(d))}</td></tr>`).join(''); $('caption').textContent = `In ${unit}, by the end of each day`;
    for (const b of box.querySelectorAll('[data-token]')) b.setAttribute('aria-pressed', b.dataset.token === token.toLowerCase());
  }
  // The first day gets as much time as a week, because that is when most of the money moves.
  const pace = t => { const end = last(), a = .2; return t < a ? Math.min(end, t / a) : Math.min(1, end) + (end - Math.min(1, end)) * (t - a) / (1 - a); };
  function play() { cancelAnimationFrame(playing); if (cut !== live.cut) build(); box.classList.remove('done'); if (still) { playing = 0; box.classList.add('done'); return show(Math.min(last(), 6.9)); } const from = performance.now(); (function step(now) { const t = clamp((now - from) / 11000, 0, 1); playing = requestAnimationFrame(step); show(pace(t)); if (t === 1) stop(); })(from); }
  function stop() { cancelAnimationFrame(playing); playing = 0; box.classList.add('done'); show(at); }
  function put(d) { data = d; coil = coilOf(d); at = 0; msg.textContent = ''; box.classList.add('ready'); build(); words(); if (started) play(); }

  async function open(token) {
    const mine = ++turn, saved = SAVED.find(s => s.token.toLowerCase() === token.toLowerCase()); if (saved) { put(saved); return; }
    cancelAnimationFrame(playing); playing = 0; msg.innerHTML = '<span class="wait">Reading its payments from BNB Chain</span>'; let r; try { r = await readPayouts(token); } catch (e) { console.warn(e); r = { ok: false, why: 'offline' }; }
    if (mine !== turn) return; if (r.ok) put(r); else msg.textContent = NOT[r.why];
  }
  $('.picks').replaceChildren(...SAVED.map(s => { const b = document.createElement('button'); b.type = 'button'; b.dataset.token = s.token.toLowerCase(); b.textContent = s.name; b.onclick = () => { $('#old').value = s.token; open(s.token); }; return b; }));
  $('form').onsubmit = e => { e.preventDefault(); const v = $('#old').value.trim(); if (/^0x[0-9a-f]{40}$/i.test(v)) open(v); else { turn++; msg.textContent = 'A token address starts with 0x and has 42 characters.'; } };
  dial.oninput = () => { const d = +dial.value; if (playing) stop(); show(d); }; again.onclick = play;
  const drag = e => { if (!geo || (e.pointerType !== 'mouse' && e.type === 'pointermove' && !e.buttons) || (playing && e.type === 'pointermove')) return; if (playing) stop(); const r = scene.getBoundingClientRect(); show(clamp((e.clientX - r.left - geo.L) / (geo.W - geo.L - geo.R) * DAYS, 0, last())); }; scene.addEventListener('pointermove', drag); scene.addEventListener('pointerdown', drag);
  new ResizeObserver(() => build()).observe(scene);
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !started) { started = true; if (data) play(); } }, { threshold: .55 }).observe(scene);
  put(SAVED[0]);
  return { open: t => { $('#old').value = t; open(t); } };
}
