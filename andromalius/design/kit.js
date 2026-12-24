// Shared by all five directions: one scroll value p (0..1) drives the stage, as in a film.
const K = {
  clamp: (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  mix: (a, b, t) => a + (b - a) * t,
  still: matchMedia('(prefers-reduced-motion: reduce)').matches,
};
K.ease = t => t * t * (3 - 2 * t);
K.seg = (p, a, b) => K.ease(K.clamp((p - a) / (b - a)));
// rows: [p, v1, v2, ...], eased between rows
K.keys = (rows, p) => {
  let i = 0; while (i < rows.length - 2 && p > rows[i + 1][0]) i++;
  const a = rows[i], b = rows[i + 1], t = K.seg(p, a[0], b[0]);
  return a.slice(1).map((v, j) => K.mix(v, b[j + 1], t));
};
K.rnd = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// how many of the four releases have happened, as a fraction 0..4
K.steps = p => [0, 1, 2, 3].reduce((n, i) => n + K.seg(p, .33 + i * .055, .33 + i * .055 + .042), 0);

K.stage = draw => {
  const track = document.querySelector('.track'), counters = document.querySelectorAll('[data-steps]');
  const beats = [...document.querySelectorAll('.beat')].map(el => ({ el, a: +el.dataset.a, b: +el.dataset.b }));
  let q = -1, last = 0;
  const target = () => K.clamp(-track.getBoundingClientRect().top / (track.offsetHeight - innerHeight));
  const frame = now => {
    const dt = Math.min(60, now - last || 16); last = now;
    const p = target();
    q = q < 0 || K.still ? p : q + (p - q) * (1 - Math.pow(.88, dt / 16.7));
    if (Math.abs(p - q) < 1e-5) q = p;
    if (track.getBoundingClientRect().bottom > -50) {
      for (const { el, a, b } of beats) {
        const o = Math.min(a <= 0 ? 1 : K.seg(q, a, a + .025), b >= 1 ? 1 : 1 - K.seg(q, b - .025, b));
        el.style.setProperty('--o', o.toFixed(3));
        el.style.setProperty('--k', K.clamp((q - a) / (b - a)).toFixed(3));
        el.style.visibility = o < .01 ? 'hidden' : 'visible';
        el.classList.toggle('in', o > .4);
      }
      const n = Math.round(K.steps(q)) * 25 + '%';
      counters.forEach(c => { if (c.textContent !== n) c.textContent = n; });
      draw(q, K.still ? 0 : now / 1000, dt);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};
K.fit = (canvas, max = 1.75) => {
  const d = Math.min(devicePixelRatio || 1, max), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
  if (canvas.width === w && canvas.height === h) return false;
  canvas.width = w; canvas.height = h; return true;
};

// The working part of the page, the same in every direction so they can be compared.
const DEMO = '0x61D8E3d58eb3B2D8a7568896cC0F09F853784a40';
K.check = () => {
  document.getElementById('check').innerHTML = `
  <div><h2>Is this token’s royalty held?</h2>
    <form id="look"><label for="tok">Token address</label><div class="row"><input id="tok" spellcheck="false" autocomplete="off" value="${DEMO}"><button>Check token</button></div><p class="msg" id="lookmsg" role="status">Yes. The royalty goes into The Coil.</p></form>
    <div id="res"><ol class="steps"><li class="on"><b>Step 1</b><span>Released</span></li><li><b>Step 2</b><span>Next</span></li><li><b>Step 3</b><span>Held</span></li><li><b>Step 4</b><span>Held</span></li></ol>
    <dl><div><dt>Paid to the creator</dt><dd>0.0000425 BNB</dd></div><div><dt>Last verdict</dt><dd>No objection</dd></div><div><dt>Voters</dt><dd>3 wallets</dd></div><div><dt>Tokens locked</dt><dd>45% of supply</dd></div></dl></div></div>
  <form class="vote" id="vote"><h2>Object, or let it pass?</h2><fieldset class="pick"><label><input type="radio" name="b" id="b-pass" checked>Let it pass</label><label><input type="radio" name="b" id="b-object">Object to this release</label></fieldset>
    <label for="amt">Tokens to lock until the vote ends</label><div class="row"><input id="amt" inputmode="numeric" value="1000"></div><button>Lock tokens and vote</button><p class="msg" id="votemsg" role="status">Your wallet and amount are public. Your choice is not.</p></form>`;
  const $ = i => document.getElementById(i);
  $('look').onsubmit = e => {
    e.preventDefault();
    const v = $('tok').value.trim(), ok = v.toLowerCase() === DEMO.toLowerCase();
    $('res').hidden = !ok;
    $('lookmsg').textContent = ok ? 'Yes. The royalty goes into The Coil.' : /^0x[0-9a-f]{40}$/i.test(v) ? 'This design preview only knows the demo token.' : 'That is not a token address. It starts with 0x and has 42 characters.';
  };
  $('vote').onsubmit = e => { e.preventDefault(); $('votemsg').textContent = 'Sealed. This is a design preview, so nothing was sent.'; };
  document.querySelector('footer').innerHTML = `<span>Runs on BSC testnet. Not audited. Figures from the demo token, 22 December 2026.</span><a href="https://testnet.bscscan.com/address/${DEMO}" target="_blank" rel="noreferrer">See it on BscScan</a>`;
};

// Trailer mode: the gallery can ask the page to scroll by itself.
{
  let run = 0;
  const stop = () => { if (run) { run = 0; parent.postMessage({ andromalius: 'stopped' }, '*'); } };
  for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, stop, { passive: true });
  addEventListener('message', e => {
    if (e.data?.andromalius === 'stop') run = 0;
    if (e.data?.andromalius !== 'play') return;
    const end = document.querySelector('.track').offsetHeight - innerHeight;
    if (scrollY > end - 40) scrollTo(0, 0);
    const id = run = Date.now(); let last = performance.now(), y = scrollY;
    const go = n => {
      if (run !== id) return;
      y += (n - last) / 36000 * end; last = n; scrollTo(0, y);
      if (y >= end) stop(); else requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  });
}
