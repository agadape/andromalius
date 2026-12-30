// Shadow Play, drawn on the graphics card.
// One physical rule drives everything: a puppet pressed to the cloth is sharp; pulled toward the lamp its shadow grows and blurs.
// Pass 1 multiplies all puppets into a "how much light gets through" picture. Pass 2 shines the lamp through it.
const K = {
  clamp: (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix: (a, b, t) => a + (b - a) * t, ease: t => t * t * (3 - 2 * t),
  still: matchMedia('(prefers-reduced-motion: reduce)').matches, rnd: s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); },
};
K.seg = (p, a, b) => K.ease(K.clamp((p - a) / (b - a)));
// how many of the four releases have happened, 0..4
K.steps = p => [0, 1, 2, 3].reduce((n, i) => n + K.seg(p, .33 + i * .055, .33 + i * .055 + .042), 0);

// On the start page the scroll position is the script. On a token page the vault is: p is set from what the contracts say.
export const live = { p: null, voters: 0, bare: false, red: 0, cut: 0, gone: 0 };
{
const { clamp, mix, seg, ease, rnd } = K, TAU = Math.PI * 2, $ = q => document.querySelector(q), stage = $('.stage'), track = $('.track'), cv = $('#c');
const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
const HIDE = '#170509', RED = '#ff3a12', GOLD = '#ffb52e', PALE = '#ffe08a';
const small = Math.min(innerWidth, screen.width) < 760;

// ---------------------------------------------------------------- the leather: every puppet is cut once into one sheet
const AW = 2048, AH = 5120, Q = Math.min(small ? .7 : 1, (gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 4096) / AH), M = 40, sheet = document.createElement('canvas'), x = sheet.getContext('2d'), C = {};
sheet.width = AW * Q; sheet.height = AH * Q; x.scale(Q, Q); x.lineCap = x.lineJoin = 'round';
let ax = 0, ay = 0, ah = 0;
function cell(name, w, h, px, draw, S = px / h) {
  const W = Math.ceil(w * S) + 2 * M, H = Math.ceil(h * S) + 2 * M; if (ax + W > AW) { ax = 0; ay += ah; ah = 0; }
  x.save(); x.beginPath(); x.rect(ax, ay, W, H); x.clip(); x.translate(ax + W / 2, ay + H / 2); x.scale(S, S); solid(); draw(); x.restore();
  if (ay + H > AH) console.error('The leather sheet is full at ' + name);
  C[name] = { u0: ax / AW, v0: ay / AH, u1: (ax + W) / AW, v1: (ay + H) / AH, w: W / S, h: H / S, S: S * Q }; ax += W; ah = Math.max(ah, H);
}
const holes = () => { x.globalCompositeOperation = 'destination-out'; }, tint = c => { x.globalCompositeOperation = 'source-over'; x.fillStyle = x.strokeStyle = c; }, solid = () => tint(HIDE);
const dot = (a, b, r) => { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); };
const drop = (a, b, r, l, w) => { x.save(); x.translate(a, b); x.rotate(r); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(w, l * .6, 0, l); x.quadraticCurveTo(-w, l * .6, 0, 0); x.fill(); x.restore(); };
const gem = (a, b, w, h) => { x.beginPath(); x.moveTo(a - w, b); x.lineTo(a, b - h); x.lineTo(a + w, b); x.lineTo(a, b + h); x.closePath(); x.fill(); };
const curl = (a, b, r, dir, turns = 1.4, start = 0) => { x.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, an = start + dir * t * turns * TAU, q = r * (1 - t * .86); x.lineTo(a + Math.cos(an) * q, b + Math.sin(an) * q); } x.stroke(); };

cell('leaf', 1.3, 2, 900, () => {
  x.beginPath(); x.moveTo(0, -1); x.bezierCurveTo(.1, -.7, .62, -.25, .6, .18); x.bezierCurveTo(.58, .5, .36, .56, .34, .78); x.lineTo(-.34, .78); x.bezierCurveTo(-.36, .56, -.58, .5, -.6, .18); x.bezierCurveTo(-.62, -.25, -.1, -.7, 0, -1); x.fill(); x.fillRect(-.012, .7, .024, .3); holes();
  for (let i = 0; i < 46; i++) { const t = i / 45, s = t < .5 ? 1 : -1, k = t < .5 ? t * 2 : 2 - t * 2; dot(s * .53 * Math.pow(Math.sin(k * 2.2), .9), -.8 + k * 1.42, .011); }
  x.lineWidth = .016;
  for (const s of [1, -1]) {
    for (let r = 0; r < 6; r++) { const y = -.52 + r * .15, rr = .05 + r * .013, st = s > 0 ? Math.PI : 0; tint(GOLD); curl(s * (.12 + r * .035), y, rr, s, 1.3, st); if (r > 1) { tint(RED); curl(s * (.27 + r * .036), y + .02, rr * .8, -s, 1.3, st); } holes(); drop(s * .045, y + .1, -s, .07, .025); }
    tint(RED); for (let r = 0; r < 5; r++) drop(s * (.1 + r * .085), .52, s * -.3, .1, .03);
    tint(PALE); x.beginPath(); x.moveTo(s * .05, .7); x.lineTo(s * .05, .6); x.quadraticCurveTo(s * .11, .55, s * .17, .6); x.lineTo(s * .17, .7); x.fill();
  }
  holes(); x.lineWidth = .022; x.beginPath(); x.moveTo(0, -.72); x.lineTo(0, .5); x.stroke(); drop(0, -.92, 0, .16, .03);
});
// a figure in profile, facing right. 0 holder, 1 creator, 2 Andromalius
const figure = kind => () => {
  x.beginPath(); x.moveTo(-.1, -.36); x.quadraticCurveTo(-.34, -.36, -.36, -.2); x.quadraticCurveTo(-.2, -.12, -.15, .1); x.lineTo(-.18, .22); x.bezierCurveTo(-.42, .5, -.4, .82, -.3, 1.02); x.quadraticCurveTo(-.12, 1.1, 0, 1.02); x.quadraticCurveTo(.12, 1.12, .34, 1.02); x.bezierCurveTo(.34, .7, .24, .42, .14, .22); x.lineTo(.13, .08); x.quadraticCurveTo(.16, -.12, .32, -.22); x.quadraticCurveTo(.28, -.36, .08, -.36); x.fill();
  x.beginPath(); x.moveTo(-.07, -.33); x.quadraticCurveTo(-.02, -.5, -.09, -.58); x.quadraticCurveTo(-.17, -.78, .02, -.82); x.quadraticCurveTo(.12, -.83, .17, -.72); x.lineTo(.36, -.6); x.quadraticCurveTo(.26, -.585, .22, -.57); x.lineTo(.26, -.54); x.lineTo(.2, -.525); x.lineTo(.22, -.49); x.quadraticCurveTo(.12, -.44, .07, -.46); x.quadraticCurveTo(.04, -.4, .06, -.33); x.fill();
  x.lineWidth = .05;
  if (kind === 0) curl(-.12, -.72, .12, -1, 1, -.6);
  if (kind === 1) { curl(-.2, -.78, .2, -1, 1.2, .1); x.beginPath(); x.moveTo(-.06, -.8); x.quadraticCurveTo(.06, -.98, .14, -.76); x.fill(); }
  if (kind === 2) {
    for (let i = 0; i < 5; i++) { const a = -.13 + i * .075; x.beginPath(); x.moveTo(a - .045, -.76); x.quadraticCurveTo(a - .02 - (2 - i) * .03, -.98, a - (2 - i) * .055, -1.12 + Math.abs(i - 2) * .06); x.quadraticCurveTo(a + .05, -.94, a + .05, -.76); x.fill(); }
    curl(-.25, -.62, .16, 1, 1.2, -.4); for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * .3, -.24); x.quadraticCurveTo(s * .62, -.62, s * .5, -.86); x.quadraticCurveTo(s * .44, -.56, s * .2, -.4); x.fill(); }
  }
  x.fillRect(-.012, 1, .024, .15);
  tint(kind === 2 ? RED : PALE); x.beginPath(); x.moveTo(.06, -.655); x.quadraticCurveTo(.13, -.69, .19, -.64); x.quadraticCurveTo(.13, -.63, .06, -.655); x.fill(); solid(); dot(.13, -.655, .013); holes(); x.lineWidth = .012; x.beginPath(); x.moveTo(.04, -.71); x.quadraticCurveTo(.12, -.75, .19, -.69); x.stroke();
  tint(GOLD); for (let i = 0; i < 7; i++) dot(-.1 + i * .036, -.37 + Math.sin(i / 6 * Math.PI) * .09, .012); holes(); for (let i = 0; i < 5; i++) dot(-.13 + i * .06, .17, .014);
  // chest and shoulder cuts, then a skirt of alternating translucent leather
  tint(RED); gem(-.01, -.17, .035, .05); x.lineWidth = .013; tint(GOLD); curl(-.2, -.25, .06, 1, 1.1, 2); curl(.17, -.25, .055, -1, 1.1, 1);
  for (let r = 0; r < 6; r++) for (let q = -3 - (r > 2); q <= 3; q++) { r % 2 ? tint(kind === 1 ? GOLD : RED) : holes(); drop(q * (.045 + r * .012), .3 + r * .115, q * -.12, .07, .02); }
  tint(GOLD); for (let i = 0; i < 9; i++) dot(-.26 + i * .065, .99, .012);
  if (kind === 2) { for (let i = 0; i < 5; i++) { tint(i % 2 ? GOLD : RED); drop(-.13 + i * .075, -.92, 0, .1, .018); } tint(PALE); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) dot(s * (.36 + i * .045), -.38 - i * .1, .014); }
};
cell('folk', 1.02, 2.3, 1050, figure(0)); cell('maker', 1.5, 2.3, 890, figure(1)); cell('lord', 1.5, 2.3, 890, figure(2));
cell('urn', 1.2, 1.2, 420, () => {
  x.beginPath(); x.moveTo(-.34, -.3); x.bezierCurveTo(-.66, .02, -.5, .42, -.24, .46); x.lineTo(-.3, .56); x.lineTo(.3, .56); x.lineTo(.24, .46); x.bezierCurveTo(.5, .42, .66, .02, .34, -.3); x.fill(); x.fillRect(-.42, -.38, .84, .09);
  x.lineWidth = .02; for (const s of [-1, 1]) { tint(GOLD); curl(s * .22, .1, .13, s, 1.4, Math.PI / 2); holes(); drop(s * .41, .02, s * .1, .2, .035); } tint(RED); drop(0, -.18, 0, .5, .07); tint(PALE); for (let i = 0; i < 13; i++) dot(-.36 + i * .06, -.335, .014);
});
cell('coin', 1, 1, 200, () => { tint('#d98a12'); dot(0, 0, .46); solid(); x.lineWidth = .05; x.beginPath(); x.arc(0, 0, .445, 0, TAU); x.stroke(); x.lineWidth = .03; x.beginPath(); x.arc(0, 0, .34, 0, TAU); x.stroke(); gem(0, 0, .2, .26); tint(PALE); gem(0, 0, .1, .13); });
cell('note', 1, .7, 230, () => { x.fillRect(-.42, -.28, .84, .56); holes(); x.lineWidth = .014; x.beginPath(); x.moveTo(-.37, .23); x.lineTo(-.05, -.02); x.moveTo(.37, .23); x.lineTo(.05, -.02); x.stroke(); for (let i = 0; i < 9; i++) dot(-.32 + i * .08, .24, .008); });
cell('flap', 1, .5, 160, () => { x.beginPath(); x.moveTo(-.42, -.18); x.lineTo(.42, -.18); x.lineTo(0, .18); x.closePath(); x.fill(); holes(); x.lineWidth = .02; x.beginPath(); x.moveTo(-.36, -.17); x.lineTo(0, .13); x.lineTo(.36, -.17); x.stroke(); });
cell('slip', 1, .8, 200, () => { tint('#ffe9b0'); x.fillRect(-.34, -.36, .68, .72); tint('#c22a10'); x.lineWidth = .012; x.strokeRect(-.3, -.32, .6, .64); solid(); gem(0, -.14, .085, .12); tint(PALE); gem(0, -.14, .035, .05); });
cell('wax', 1, 1, 90, () => { tint('#e0200c'); x.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, r = .4 + Math.sin(a * 5) * .035 + Math.sin(a * 3 + 1) * .03; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); solid(); x.lineWidth = .07; curl(0, 0, .24, 1, 1.5); });
cell('arm', .3, 1, 400, () => { x.lineWidth = .09; x.beginPath(); x.moveTo(0, -.42); x.lineTo(0, .34); x.stroke(); tint(GOLD); for (let i = 0; i < 4; i++) dot(0, -.3 + i * .05, .018); });
cell('hand', .5, 1, 400, () => { x.lineWidth = .075; x.beginPath(); x.moveTo(0, -.42); x.lineTo(0, .14); x.stroke(); for (let i = 0; i < 4; i++) { x.lineWidth = .034; x.beginPath(); x.moveTo(0, .14); x.quadraticCurveTo(-.1 + i * .07, .24, -.12 + i * .085, .4 - Math.abs(i - 1.5) * .03); x.stroke(); } tint(RED); for (let i = 0; i < 3; i++) dot(0, i * .04, .014); });
// the serpent's head, in units of its half width, neck joint at the origin
cell('head', 9, 7, 380, () => {
  for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(-.9 + i * .5, -1.05); x.quadraticCurveTo(-1.7 + i * .4, -2.1, -2.5 + i * .62, -2.75 - Math.sin(i / 4 * Math.PI) * .5); x.quadraticCurveTo(-.9 + i * .5, -2.2, -.3 + i * .5, -1.3); x.fill(); }
  x.beginPath(); x.moveTo(-1.1, -1); x.bezierCurveTo(-.3, -1.95, 1.7, -2.0, 3.3, -.95); x.quadraticCurveTo(4, -.75, 3.75, -.2); x.lineTo(2.1, .1); x.lineTo(1, .45); x.lineTo(.2, 1.05); x.lineTo(-1.1, 1); x.closePath(); x.fill();
  for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(3.55 - i * .42, -.2 + i * .06); x.lineTo(3.42 - i * .42, .42 - i * .04); x.lineTo(3.2 - i * .42, -.12 + i * .06); x.fill(); }
  for (let i = 0; i < 5; i++) { tint(i % 2 ? GOLD : RED); drop(-.72 + i * .5, -1.2, Math.PI - .5 + i * .07, 1, .13); }
  tint(PALE); x.beginPath(); x.moveTo(.85, -.62); x.quadraticCurveTo(1.6, -1.35, 2.3, -.72); x.quadraticCurveTo(1.6, -.42, .85, -.62); x.fill(); tint(RED); dot(1.62, -.77, .24); solid(); drop(1.62, -1.05, 0, .56, .1);
  holes(); dot(3.3, -.6, .08); x.lineWidth = .07; for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(-.35 + i * .42, .1 - i * .06, .24, .2, 2.4); x.stroke(); }
});
cell('jaw', 8, 4, 200, () => { x.lineWidth = .13; tint('#c0170c'); x.beginPath(); x.moveTo(.5, .1); x.lineTo(2.9, -.05); x.lineTo(3.6, -.4); x.moveTo(2.9, -.05); x.lineTo(3.65, .15); x.stroke(); solid(); x.beginPath(); x.moveTo(-.9, -.35); x.lineTo(.7, .05); x.lineTo(2.7, .2); x.quadraticCurveTo(2.4, .85, 1, .95); x.quadraticCurveTo(-.4, 1, -1.2, .45); x.closePath(); x.fill(); for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(2.55 - i * .45, .22); x.lineTo(2.42 - i * .45, -.25); x.lineTo(2.2 - i * .45, .2); x.fill(); } });
cell('moth', 1, 1, 90, () => { for (const s of [-1, 1]) { x.beginPath(); x.moveTo(0, -.1); x.quadraticCurveTo(s * .3, -.48, s * .46, -.3); x.quadraticCurveTo(s * .42, 0, 0, .06); x.quadraticCurveTo(s * .34, .1, s * .28, .36); x.quadraticCurveTo(s * .1, .34, 0, .1); x.fill(); tint(GOLD); dot(s * .28, -.22, .06); solid(); } x.lineWidth = .06; x.beginPath(); x.moveTo(0, -.2); x.lineTo(0, .3); x.stroke(); });
// the theatre itself: carved posts, a scalloped valance, corner brackets, the guardian face above the gate, and curtain folds
cell('post', .5, 1, 420, () => {
  x.fillRect(-.25, -.52, .5, 1.04); holes(); for (const s of [-1, 1]) for (let i = 0; i < 10; i++) dot(s * .2, -.45 + i * .1, .014);
  x.lineWidth = .022; for (const s of [-1, 1]) for (const v of [-1, 1]) { tint(v > 0 ? GOLD : RED); curl(s * .07, v * .3, .085, s * v, 1.3, Math.PI / 2); }
  tint(PALE); gem(0, 0, .1, .17); solid(); gem(0, 0, .05, .085); tint(GOLD); drop(0, -.5, 0, .14, .04); drop(0, .5, Math.PI, .14, .04);
});
cell('crest', 1, 1.15, 300, () => { // drawn in the proportions it is hung in, so nothing on it is stretched
  x.beginPath(); x.moveTo(-.51, -.575); x.lineTo(.51, -.575); x.lineTo(.51, .09); x.bezierCurveTo(.41, .09, .37, .16, .31, .27); x.bezierCurveTo(.24, .4, .09, .43, 0, .575); x.bezierCurveTo(-.09, .43, -.24, .4, -.31, .27); x.bezierCurveTo(-.37, .16, -.41, .09, -.51, .09); x.fill();
  tint(RED); gem(0, .2, .085, .14); tint(PALE); gem(0, .2, .036, .06); x.lineWidth = .02; tint(GOLD); for (const s of [-1, 1]) curl(s * .2, .17, .06, -s, 1.2, Math.PI / 2);
  holes(); for (let i = 0; i < 17; i++) dot(-.48 + i * .06, -.02, .011);
});
cell('spandrel', 1, 1, 420, () => { // sits in the upper left corner, its right angle at the top left
  x.beginPath(); x.moveTo(-.5, -.5); x.lineTo(.5, -.5); x.bezierCurveTo(.3, -.44, .26, -.3, .06, -.27); x.bezierCurveTo(-.16, -.22, -.2, -.16, -.24, .04); x.bezierCurveTo(-.28, .26, -.44, .3, -.5, .5); x.closePath(); x.fill();
  x.lineWidth = .02; tint(GOLD); curl(-.3, -.3, .14, 1, 1.5, 0); tint(RED); curl(-.02, -.38, .075, -1, 1.3, 2); curl(-.38, -.02, .075, 1, 1.3, 1); tint(PALE); for (let i = 0; i < 5; i++) { dot(.12 + i * .06, -.44 + i * .002, .012 - i * .0012); dot(-.44 + i * .002, .12 + i * .06, .012 - i * .0012); } holes(); drop(-.16, -.16, -.8, .1, .03);
});
cell('kala', 1.4, .8, 460, () => {
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(s * (.2 + i * .06), -.2); x.quadraticCurveTo(s * (.42 + i * .06), -.42 + i * .1, s * (.62 + i * .015), -.3 + i * .15); x.quadraticCurveTo(s * (.45 + i * .02), -.14 + i * .1, s * .22, .06 + i * .03); x.fill(); }
  x.beginPath(); x.moveTo(-.3, -.36); x.quadraticCurveTo(0, -.46, .3, -.36); x.quadraticCurveTo(.42, -.08, .3, .14); x.quadraticCurveTo(.16, .26, 0, .24); x.quadraticCurveTo(-.16, .26, -.3, .14); x.quadraticCurveTo(-.42, -.08, -.3, -.36); x.fill();
  for (let i = -3; i <= 3; i++) { const l = Math.abs(i) === 2 ? .17 : .08; x.beginPath(); x.moveTo(i * .065 - .028, .2); x.lineTo(i * .065, .24 + l); x.lineTo(i * .065 + .028, .2); x.fill(); }
  for (const s of [-1, 1]) { tint(PALE); x.beginPath(); x.ellipse(s * .15, -.1, .105, .085, s * .2, 0, TAU); x.fill(); tint(RED); dot(s * .14, -.09, .055); solid(); dot(s * .135, -.085, .024); holes(); x.lineWidth = .02; x.beginPath(); x.moveTo(s * .05, -.2); x.quadraticCurveTo(s * .16, -.3, s * .28, -.17); x.stroke(); x.lineWidth = .016; tint(GOLD); curl(s * .07, .07, .05, s, 1.2, 0); curl(s * .47, -.1, .06, -s, 1.2, 1); drop(s * .56, .1, s * -.8, .1, .025); }
  tint(GOLD); drop(0, -.4, 0, .15, .04); tint(RED); for (let i = -4; i <= 4; i++) drop(i * .045, .14, 0, .06, .018);
});
cell('fold', .3, 1, 260, () => { const g = x.createLinearGradient(-.15, 0, .15, 0); g.addColorStop(0, 'rgba(30,2,8,.96)'); g.addColorStop(.45, 'rgba(176,20,22,.93)'); g.addColorStop(.62, 'rgba(214,44,30,.9)'); g.addColorStop(1, 'rgba(38,3,10,.96)'); x.fillStyle = g; x.fillRect(-.15, -.5, .3, 1); });
cell('bar', .2, 1, 200, () => x.fillRect(-.05, -.5, .1, 1));
C.fill = { ...C.bar, u0: (C.bar.u0 + C.bar.u1) / 2, u1: (C.bar.u0 + C.bar.u1) / 2, v0: (C.bar.v0 + C.bar.v1) / 2, v1: (C.bar.v0 + C.bar.v1) / 2, w: 1, h: 1 };

// The page around the stage uses the same leather: any puppet can be handed out as a picture, with its size in puppet units.
live.art = (n, trim = 0, height = 0) => { const c = C[n], m = trim * M * Q, k = document.createElement('canvas'), w = (c.u1 - c.u0) * sheet.width - 2 * m, h = (c.v1 - c.v0) * sheet.height - 2 * m, f = height ? Math.min(1, height / h) : 1, g = k.getContext('2d'); k.width = w * f; k.height = h * f; g.imageSmoothingQuality = 'high'; g.drawImage(sheet, c.u0 * sheet.width + m, c.v0 * sheet.height + m, w, h, 0, 0, k.width, k.height); 
  if (n === 'crest') { const i = g.getImageData(0, 0, k.width, k.height), d = i.data; for (let j = 0; j < d.length; j += 4) { d[j] = Math.max(31, d[j] * .94); d[j + 1] = Math.max(1, d[j + 1] * .82 - 5); d[j + 2] = Math.max(1, d[j + 2] * .74 - 9); } g.putImageData(i, 0, 0); } // the lamp warms the valance on the stage, so the one on the page is warmed too
  return { url: k.toDataURL(), w: c.w, h: c.h }; };
// an arm in two pieces, drawn straight into a picture: shoulder, target, length and which way the elbow points
const sleeve = (g, S, cx, cy, sx, sy, tx, ty, l, bend) => { const dx = tx - sx, dy = ty - sy, d = Math.min(l * 1.72, Math.hypot(dx, dy)), an = Math.atan2(dy, dx), k = Math.acos(clamp(d / (2 * l * .87), -1, 1)) * bend, ex = sx + Math.cos(an + k) * l * .87, ey = sy + Math.sin(an + k) * l * .87, hx = sx + Math.cos(an) * d, hy = sy + Math.sin(an) * d;
  for (const [n, X, Y, r] of [['arm', (sx + ex) / 2, (sy + ey) / 2, an + k], ['hand', (ex + hx) / 2, (ey + hy) / 2, Math.atan2(hy - ey, hx - ex)]]) { const c = C[n], w = c.w * l * 1.12 * S, h = c.h * l * 1.12 * S; g.save(); g.translate(cx + X * S, cy + Y * S); g.rotate(r - Math.PI / 2); g.drawImage(sheet, c.u0 * sheet.width, c.v0 * sheet.height, (c.u1 - c.u0) * sheet.width, (c.v1 - c.v0) * sheet.height, -w / 2, -h / 2, w, h); g.restore(); } };
const share = (n, m, h) => document.documentElement.style.setProperty('--' + n, `url(${live.art(n, m, h).url})`);
for (const [n, m, h] of [['folk', 0, 700], ['crest', 1, 130], ['post', 1, 120], ['lord', 0, 0]]) share(n, m, h);
// Real leather takes the place of the drawn puppet as soon as it has arrived; until then, or if it never does, the drawn one plays.
// the page hangs the same valance over its own sections, so both sides of a seam keep one rhythm
let hung = ''; const hem = (w, h) => { const v = `${w.toFixed(1)}px ${h.toFixed(1)}px`; if (v !== hung) document.documentElement.style.setProperty('--hem', hung = v); };
const PARTS = { maker: [1.5, 2.3], lord: [1.5, 2.3], arm: [.3, 1], hand: [.5, 1], head: [9, 7], jaw: [8, 4] };
const actor = async (n, url, top, bottom) => { const im = new Image(); im.src = url; await im.decode(); const c = C[n], S = c.S / Q, box = PARTS[n], h = box ? box[1] : bottom - top, w = box ? box[0] : h * im.width / im.height; x.save(); x.translate((c.u0 + c.u1) / 2 * AW, (c.v0 + c.v1) / 2 * AH); x.scale(S, S); x.clearRect(-c.w / 2, -c.h / 2, c.w, c.h); if (!box) { x.fillStyle = HIDE; x.fillRect(-.012, bottom - .03, .024, 1.15 - bottom); } x.imageSmoothingQuality = 'high'; x.drawImage(im, -w / 2, box ? -h / 2 : top, w, h); x.restore(); };

if (!gl) { document.body.classList.add('flat'); }
else {
// ---------------------------------------------------------------- graphics card setup
const prog = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;' + s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
const quadP = prog(`uniform vec2 R;layout(location=0)in vec2 a;layout(location=1)in vec2 b;layout(location=2)in vec2 c;out vec2 u;out vec2 k;void main(){u=b;k=c;gl_Position=vec4(a.x/R.x*2.-1.,1.-a.y/R.y*2.,0,1);}`,
  `uniform sampler2D S;uniform vec2 I;in vec2 u;in vec2 k;out vec4 o;void main(){if(k.x<.7){o=textureLod(S,u,k.x)*k.y;return;}vec2 e=exp2(k.x)*.62*I;o=(textureLod(S,u,k.x)*2.+textureLod(S,u+e,k.x)+textureLod(S,u-e,k.x)+textureLod(S,u+vec2(e.x,-e.y),k.x)+textureLod(S,u+vec2(-e.x,e.y),k.x))/6.*k.y;}`);
const ropeP = prog(`uniform vec2 R;layout(location=0)in vec2 a;layout(location=1)in vec2 b;layout(location=2)in vec3 c;out vec2 q;out vec3 k;void main(){q=b;k=c;gl_Position=vec4(a.x/R.x*2.-1.,1.-a.y/R.y*2.,0,1);}`,
  `in vec2 q;in vec3 k;out vec4 o;
  void main(){float v=q.y,aa=k.y,r=length(vec2(max(0.,1.-k.x),v)),a=1.-smoothstep(1.-aa,1.,r),n=floor(q.x),f=q.x-n-.5;
  float d=abs(f)*2.1+abs(v)*1.12,h=1.-smoothstep(.62-aa,.62+aa,d),c=1.-smoothstep(.27-aa,.27+aa,d);
  float e=length(vec2((.5-abs(f))*2.1,abs(v)-.46)),p=1.-smoothstep(.13-aa,.13+aa,e);
  float g=fract(q.x*5.)-.5,s=(1.-smoothstep(.0,aa+.05,abs(abs(v)-.74)-.035))*(1.-smoothstep(.2,.32,abs(g)));
  vec3 A=mod(n,2.)<1.?vec3(1.,.2,.06):vec3(1.,.72,.2),T=vec3(.075,.018,.03);float F=1.-smoothstep(.14,.5,aa);T=mix(T,A,h*(1.-c*.92)*mix(.45,1.,F));T=mix(T,vec3(1.,.8,.4),max(p,s*.75)*F);T=mix(T,vec3(1.,.86,.56),smoothstep(.88-aa*.5,.93,r)*F);o=vec4(T,1.)*a*k.z;}`);
const lampP = prog(`out vec2 p;void main(){vec2 a=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);p=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0,1);}`,
  `uniform sampler2D T,W;uniform vec2 R,L;uniform vec3 C[4];uniform float t,on,gust,D;uniform vec3 G,B;uniform float V;in vec2 p;out vec4 o;
  vec3 S(vec2 q,float l){return textureLod(T,vec2(q.x,1.-q.y),l).rgb;}
  void main(){vec2 x=p*R,m=L-x;float mx=max(R.x,R.y);
  vec2 w=vec2(sin(p.y*6.+t*.8)+.6*sin(p.x*9.-t*1.1+p.y*4.),cos(p.x*7.-t*.7)+.5*sin(p.y*12.+t*1.3))*(.0008+gust*.0042);
  vec2 q=p+w;float n=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  vec3 s=mix(S(q,0.),S(q,4.),.13),h=vec3(0);vec2 st=(L/R-p)*.09;for(int i=0;i<6;i++)h+=S(q+st*(float(i)+n),4.);h/=6.;
  float d=length(m)/(mx*.82)/mix(.05,1.,on);
  vec3 c=mix(C[0],C[1],smoothstep(0.,.35,d));c=mix(c,C[2],smoothstep(.35,.75,d));c=mix(c,C[3],smoothstep(.75,1.05,d));c*=1.-smoothstep(1.,2.4,d)*(1.-on);
  c+=vec3(.1,.1,.2)*exp(-d*d*34.)*on;
  float g=length(x-G.xy)/mx;c+=vec3(1.,.62,.16)*exp(-g*g*90.)*G.z;
  vec2 bv=x-B.xy;float b=length(bv)/min(R.x,R.y),an=atan(bv.y,bv.x),ry=.62+.38*sin(an*9.+t*.35)*sin(an*5.-t*.22);
  c+=(mix(vec3(1.,.9,.62),vec3(1.,.42,.24),V)*exp(-b*b*15.)+mix(vec3(1.,.46,.14),vec3(1.,.06,.05),V)*exp(-b*3.1)*ry*(1.+V))*B.z;
  float cl=texture(W,x/D/256.).r;c*=.9+.16*cl;c*=1.+(w.x-w.y)*(9.+gust*12.);
  vec3 z=c*pow(s,vec3(.74,1.12,1.3))*mix(vec3(1),h,.28);o=vec4(z+(n-.5)/255.,1);}`);

const tex = (min, wrap) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return t; };
gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
let sheetT; const upload = () => { sheetT ??= tex(gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); gl.bindTexture(gl.TEXTURE_2D, sheetT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet); gl.generateMipmap(gl.TEXTURE_2D); };
{ // a small swatch of linen
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#999'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 2) for (const flip of [0, 1]) for (let j = 0; j < 4; j++) { const v = rnd(i * 9 + j * 3 + flip * 77); g.fillStyle = v > .5 ? `rgba(255,255,255,${(v - .5) * .5})` : `rgba(0,0,0,${(.5 - v) * .42})`; const s = j * 64; flip ? g.fillRect(i, s, 1, 64) : g.fillRect(s, i, 64, 1); }
  var linen = tex(gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
}
const layout = (n, sizes) => { const vao = gl.createVertexArray(), b = gl.createBuffer(), data = new Float32Array(n * sizes.reduce((a, v) => a + v)); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); let o = 0; const str = data.length / n * 4; sizes.forEach((s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, str, o); o += s * 4; }); return { vao, b, data, n: 0, str: str / 4 }; };
const Qb = layout(6 * 900, [2, 2, 2]), Rb = layout(2 * 1400, [2, 2, 3]), fbo = gl.createFramebuffer();
let shade, W = 0, H = 0, D = 1, res = 1, U = 1, X0 = 0, Y0 = 0, Lx = 0, Ly = 0, zAll = 0, aAll = 1;
gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

// everything drawn between two serpents goes out in a single call
const flush = () => { if (!Qb.n) return; gl.useProgram(quadP.p); gl.uniform2f(quadP.u.R, W, H); gl.uniform2f(quadP.u.I, 1 / sheet.width, 1 / sheet.height); gl.bindVertexArray(Qb.vao); gl.bindBuffer(gl.ARRAY_BUFFER, Qb.b); gl.bufferData(gl.ARRAY_BUFFER, Qb.data.subarray(0, Qb.n * 6), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, Qb.n); Qb.n = 0; };
const quad = (c, X, Y, sx, sy, r, z, a) => { // position in pixels, size in pixels per puppet unit, z = how far from the cloth toward the lamp
  a *= aAll; if (a < .004) return; z = Math.min(.93, 1 - (1 - z) * (1 - zAll)); const k = 1 / (1 - z); X = Lx + (X - Lx) * k; Y = Ly + (Y - Ly) * k; sx *= k; sy *= k;
  const hw = c.w / 2 * sx, hh = c.h / 2 * sy, rad = Math.hypot(hw, hh); if (X + rad < 0 || X - rad > W || Y + rad < 0 || Y - rad > H || Qb.n > 5394) return;
  const lod = clamp(Math.log2(c.S / Math.max(c === C.bar ? Math.abs(sx) : Math.abs(sy), .01) * Math.max(1, z * U * .17)), 0, 5), cs = Math.cos(r), sn = Math.sin(r), d = Qb.data; let i = Qb.n * 6;
  for (let j = 0; j < 6; j++) { const l = j === 0 || j === 2 || j === 3, t = j < 2 || j === 3 ? 1 : 0, left = j === 0 || j === 2 || j === 5, top = j === 0 || j === 1 || j === 3, px = left ? -hw : hw, py = top ? -hh : hh; d[i++] = X + px * cs - py * sn; d[i++] = Y + px * sn + py * cs; d[i++] = left ? c.u0 : c.u1; d[i++] = top ? c.v0 : c.v1; d[i++] = lod; d[i++] = a; } Qb.n += 6;
};
const put = (n, X, Y, s, r = 0, flip = 1, z = 0, a = 1, vf = 1) => quad(C[n], X0 + X * U, Y0 + Y * U, s * U * flip, s * U * vf, r, z, a);
const bar = (X1, Y1, X2, Y2, w, z = 0, a = 1) => { const dx = X2 - X1, dy = Y2 - Y1; quad(C.bar, X0 + (X1 + X2) / 2 * U, Y0 + (Y1 + Y2) / 2 * U, w * 10 * U, Math.hypot(dx, dy) * U, Math.atan2(dy, dx) - Math.PI / 2, z, a); };
const rod = (X, Y, X2, z = 0, a = 1) => bar(X, Y, X2, 1.1, .011, z, a);
const arm = (sx, sy, tx, ty, l, bend, z = 0, a = 1, free = false) => { const dx = tx - sx, dy = ty - sy, d = Math.min(l * 1.72, Math.hypot(dx, dy)), an = Math.atan2(dy, dx), k = Math.acos(clamp(d / (2 * l * .87), -1, 1)) * bend, ex = sx + Math.cos(an + k) * l * .87, ey = sy + Math.sin(an + k) * l * .87, hx = sx + Math.cos(an) * d, hy = sy + Math.sin(an) * d; put('arm', (sx + ex) / 2, (sy + ey) / 2, l * 1.12, an + k - Math.PI / 2, 1, z, a); put('hand', (ex + hx) / 2, (ey + hy) / 2, l * 1.12, Math.atan2(hy - ey, hx - ex) - Math.PI / 2, 1, z, a); if (!free) rod(hx, hy, hx + .1, z, a); };
// a length of serpent: pts = [x, y, halfWidth] in stage units
const rope = (pts, crawl = 0, z = 0, a = 1) => {
  flush(); a *= aAll; if (a < .004 || pts.length < 2) return; z = Math.min(.93, 1 - (1 - z) * (1 - zAll)); const k = 1 / (1 - z), n = pts.length, d = Rb.data, P = pts.map(([X, Y, w]) => [Lx + (X0 + X * U - Lx) * k, Ly + (Y0 + Y * U - Ly) * k, w * U * k]); let len = 0; const arc = P.map((q, i) => i ? len += Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) : 0), unit = P.reduce((m, q) => Math.max(m, q[2]), 1); let i = 0;
  for (let j = 0; j < n; j++) { const A = P[Math.max(0, j - 1)], B = P[Math.min(n - 1, j + 1)], q = P[j]; let tx = B[0] - A[0], ty = B[1] - A[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const cap = j === 0 ? -q[2] : j === n - 1 ? q[2] : 0, X = q[0] + tx * cap, Y = q[1] + ty * cap, dist = cap ? 0 : 1 + Math.min(arc[j], len - arc[j]) / q[2], blur = Math.min(.8, (1.6 + z * U * .34) / q[2]); for (const v of [-1, 1]) { d[i++] = X - ty * v * q[2]; d[i++] = Y + tx * v * q[2]; d[i++] = arc[j] / (unit * 2.5) + crawl; d[i++] = v; d[i++] = dist; d[i++] = blur; d[i++] = a; } }
  gl.useProgram(ropeP.p); gl.uniform2f(ropeP.u.R, W, H); gl.bindVertexArray(Rb.vao); gl.bindBuffer(gl.ARRAY_BUFFER, Rb.b); gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, i), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, n * 2);
};
const headAt = (X, Y, an, w, open, z = 0, a = 1) => { const f = Math.cos(an) < 0 ? -1 : 1, c = Math.cos(an), s = Math.sin(an), jx = .5 * w, jy = .55 * w * f, ja = an + f * open * .62; const lx = .5 * w, ly = .35 * w * f; put('jaw', X + jx * c - jy * s + (lx * Math.cos(ja) - ly * Math.sin(ja)) * .4, Y + jx * s + jy * c + (lx * Math.sin(ja) + ly * Math.cos(ja)) * .4, w, ja, 1, z, a, f); put('head', X, Y, w, an, 1, z, a, f); };

// ---------------------------------------------------------------- title letters: cut from the same leather, laid exactly over the real heading
const h1 = $('h1'), letters = [...h1.textContent.replace(/\u00ad/g, '')]; h1.setAttribute('aria-label', letters.join('')); h1.innerHTML = letters.map(l => `<span aria-hidden="true">${l}</span>`).join(''); let glyphs = [], fm, fm2;
const word = (s, tag = 'i') => { const w = document.createElement('span'); w.className = 'w'; w.append(...[...s].map(l => { const e = document.createElement(tag); e.textContent = l; return e; })); return w; };
const heads = [...document.querySelectorAll('[data-play]')].map(el => { const h = el.querySelector('h2'), box = document.createElement('span'); h.setAttribute('aria-label', h.textContent); box.ariaHidden = 'true';
  for (const c of [...h.childNodes]) if (c.nodeName === 'BR') box.append(c); else for (const s of c.textContent.split(' ').filter(Boolean)) { const w = word(s); if (c.nodeType === 1) w.dataset.steps = ''; box.append(w, ' '); } h.replaceChildren(box); return { el, h, a: +el.dataset.a, b: +el.dataset.b, g: [], words: 0, first: 0 }; });
const cutLetters = () => { const F = 220; x.save(); x.font = `700 ${F}px "Grenze Gotisch"`; x.textAlign = 'center'; fm = x.measureText('A'); for (const l of new Set(letters)) { const w = x.measureText(l).width; cell('t' + l, w + 24, F * 1.24, 0, () => { x.fillText(l, 0, F * .4); }, 1); } x.restore(); fm = { a: fm.fontBoundingBoxAscent / F, d: fm.fontBoundingBoxDescent / F, F };
  const G = 150; x.save(); x.font = `500 ${G}px "Grenze Gotisch"`; x.textAlign = 'center'; fm2 = x.measureText('A'); for (const l of new Set(heads.map(h => h.h.textContent).join('').replace(/\s/g, '') + '0123456789%')) { const w = x.measureText(l).width; cell('h' + l, w + 16, G * 1.24, 0, () => { x.fillText(l, 0, G * .4); }, 1); } x.restore(); fm2 = { a: fm2.fontBoundingBoxAscent / G, d: fm2.fontBoundingBoxDescent / G, F: G }; };
const measureHead = h => { if (!fm2) return; const o = stage.getBoundingClientRect(), hid = h.el.style.transform; h.el.style.transform = 'none'; const ws = [...h.h.querySelectorAll('.w')]; h.words = ws.length; h.pw = (h.el.querySelector('p')?.offsetWidth || 0) / 2 + 14; h.g = ws.flatMap((w, k) => { const R = w.getBoundingClientRect(), mid = (R.left + R.right) / 2 - o.left, fs = parseFloat(getComputedStyle(w).fontSize); return [...w.children].map(e => { const r = e.getBoundingClientRect(), c = (r.top + r.bottom) / 2 - o.top; return { c: C['h' + e.textContent], x: (r.left + r.right) / 2 - o.left, y: c + (fm2.a - fm2.d) / 2 * fs - .4 * fs, s: fs / fm2.F, w: k, mid }; }); }); const at = i => h.g.find(g => g.w === i)?.y ?? 0; h.first = ws.length > 4 ? at(4) - at(0) : 0; h.el.style.transform = hid; };
const measure = () => { if (!fm) return; heads.forEach(measureHead); const o = stage.getBoundingClientRect(), fs = parseFloat(getComputedStyle(h1).fontSize), hid = h1.parentElement.style.transform; h1.parentElement.style.transform = 'none'; glyphs = [...h1.children].map((e, i) => { const r = e.getBoundingClientRect(), mid = (r.top + r.bottom) / 2 - o.top, base = mid + (fm.a - fm.d) / 2 * fs; return { c: C['t' + letters[i]], x: (r.left + r.right) / 2 - o.left, y: base - .4 * fs, s: fs / fm.F }; }); h1.parentElement.style.transform = hid; };

function resize() {
  const cw = cv.clientWidth, ch = cv.clientHeight; D = Math.min(devicePixelRatio || 1, 1.5) * res; const w = Math.round(cw * D), h = Math.round(ch * D); if (w === W && h === H) return; W = cv.width = w; H = cv.height = h;
  if (shade) gl.deleteTexture(shade); shade = tex(gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGBA8, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shade, 0); measure();
}

// ---------------------------------------------------------------- the play
const DAY = [[255, 238, 196], [253, 190, 96], [234, 106, 48], [140, 32, 32]], EVE = [[255, 194, 112], [244, 124, 58], [182, 40, 42], [84, 10, 30]], NIGHT = [[46, 8, 22], [36, 6, 20], [22, 3, 14], [12, 1, 8]];
const lamp = { x: .62, y: .42, vx: 0, vy: 0 }, mouse = { x: 0, y: 0, on: 0 }, cols = new Float32Array(12); let hush = 1, lit = K.still ? 1 : 0, shown = false, gust = 0, left = 0;
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.x = clamp((e.clientX - left) / cv.clientWidth); mouse.y = clamp(e.clientY / cv.clientHeight); mouse.on = 1; } }, { passive: true }); document.documentElement.addEventListener('pointerleave', () => { mouse.on = 0; });
const arcBand = (R, y, sag, w, grow, from = 1) => { const p = [], n = 34, a0 = .3, a1 = Math.PI - .3; for (let i = 0; i <= n; i++) { const a = mix(a0, a1, from ? i / n * grow : 1 - i / n * grow); p.push([Math.cos(a) * R, y + Math.sin(a) * sag, w]); } return p; };

function draw(p, t, dt, vel) {
  const lv = live.p !== null, tall = lv || W < H, sw = (k, a = .02, f = 1.1) => Math.sin(t * f + k) * a; lit = Math.min(1, Math.max(lit + dt / 2600, seg(p, .02, .09))); if (lit > .7 && !shown) { shown = true; document.body.classList.add('lamplit'); }
  const day = { on: K.still ? 1 : ease(hush) * ease(clamp(lit * 1.5)) * (1 + Math.sin(lit * 40) * .1 * (1 - lit)), v: vel };
  gust += (Math.min(1, Math.abs(vel) * 5) - gust) * (1 - Math.exp(-dt / 260)); const lean = clamp(vel * -.5, -.1, .1);
  // the lamp hangs on a spring and follows the visitor's hand
  const bx = tall ? .5 : .62, tx = mix(bx, mouse.x, mouse.on * .5) + (K.still ? 0 : sw(0, .012, .7)), ty = mix(.42, mouse.y, mouse.on * .4) + (K.still ? 0 : sw(2, .01, .9)) + clamp(vel * .12, -.08, .08), h = dt / 1000; lamp.vx += ((tx - lamp.x) * 22 - lamp.vx * 7.5) * h; lamp.vy += ((ty - lamp.y) * 22 - lamp.vy * 7.5) * h; lamp.x += lamp.vx * h; lamp.y += lamp.vy * h; Lx = lamp.x * W; Ly = lamp.y * H;
  U = lv ? Math.min(H * .37, W * .36) : tall ? Math.min(W * .37, H * .23) : Math.min(H * .4, W * .168, (H * .86 - 112 * D) / 1.95); const gy = H * (tall && !lv ? .83 : .86), mid = lv ? .55 : tall ? .5 : .7, dim = seg(p, .74, .79) * (1 - seg(p, .87, .91)), warm = seg(p, .57, .64) * (1 - seg(p, .87, .91)), end = seg(p, .87, .93), stepsNow = p > .7 ? 0 : K.steps(p), mx = tall ? -.93 : -1.32;
  const glow = p < .57 ? Math.max(...[0, 1, 2, 3].map(i => { const f = clamp((p - .33 - i * .055) / .055); return f > 0 && f < 1 ? Math.sin(f * Math.PI) ** 2 : 0; })) : end * .16;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, W, H); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sheetT); gl.enable(gl.BLEND);
  Y0 = gy; zAll = 0; aAll = 1;

  // opening: the tree of life, then the name falls onto the cloth letter by letter
  const open = seg(p, .06, .155); X0 = W * .5;
  if (open < 1) {
    const rise = ease(clamp(lit * 1.3 - .1)), ls = tall ? 1.9 : 2.9;
    for (const s of [-1, 1]) put('leaf', s * open * (tall ? .5 : 1.4), -.95 + (1 - rise) * .5, ls, s * open * .22 + sw(9, .008) + lean * .4, s, .1 + (1 - rise) * .4 + open * .55, (s > 0 ? 1 - Math.max(0, 1 - open * 5) : 1) * rise * mix(.34, .8, Math.min(1, open * 3)) * (1 - seg(open, .72, 1)));
    glyphs.forEach((g, i) => { const inn = K.still ? 1 : 1 - Math.pow(1 - clamp(lit * 2.1 - .35 - i * .055), 3), out = seg(p, .035 + rnd(i) * .03, .1 + rnd(i) * .035), z = Math.max((1 - inn) * .8, out * .86) + (1 - out) * (.012 + sw(i * 1.3, .008, .9)); quad(g.c, g.x * D, (g.y + sw(i * .9, 2.2, 1) * (1 - out)) * D, g.s * D, g.s * D, sw(i, .012, .8) + lean * .5 + out * (rnd(i + 5) - .5) * .9, z, inn * (1 - seg(out, .55, 1))); });
  }

  // act one: hand, gold, serpent
  const enter = seg(p, .1, .175), leave = seg(p, .555, .615), back = seg(p, .872, .925), show = p < .7 ? enter * (1 - leave) : back;
  if (show > .002) {
    X0 = W * mid; const late = p > .7; zAll = late ? (1 - back) * .55 : (1 - enter) * .6 + leave * .75; aAll = late ? back : clamp(enter * 1.4) * (1 - seg(leave, .35, 1));
    // Andromalius himself: too close to the lamp to be sharp, so he fills the cloth
    const loom = late ? back : seg(p, .12, .23); put('lord', .42 + sw(3, .02, .5), -1.32 - loom * .12 + sw(4, .015, .7), 1.75, sw(5, .012, .6) - .02, -1, mix(.62, .2, loom), .4 * loom);
    const creep = seg(p, .165, .24), snap = seg(p, .247, .262), reach = creep * (1 - snap) + (stepsNow > 0 && !late ? .5 : 0) * (1 - clamp(stepsNow - 3.8) * 5), away = seg(p, .885, .94), wrapT = lv && live.bare ? 0 : late ? 1 : clamp((p - .125) / .1);
    // gold in the urn, one layer less after each release
    for (let i = 0; i < (lv && p > .95 ? 17 * (1 - live.gone) : 17); i++) { const row = i < 6 ? 0 : i < 11 ? 1 : i < 15 ? 2 : 3, col = i - [0, 6, 11, 15][row], n = [6, 5, 4, 2][row], o = clamp(stepsNow - (3 - row)); if (o < .5) put('coin', (col - (n - 1) / 2) * .115, -.88 - row * .085 + o * .2, .15, i * 1.7, 1, 0, 1 - o * 2); }
    put('urn', 0, -.5, .95, sw(7, .004), 1);
    const o4 = [0, 1, 2, 3].map(i => clamp(stepsNow - i)), below = i => o4.slice(0, i).reduce((a, b) => a + b, 0), above = i => o4.slice(i + 1).reduce((a, b) => a + b, 0), HR = [.56, .64, .65, .56], bands = o4.map((o, i) => { const e = ease(o), slot = i - below(i), a = Math.floor(slot), RH = mix(HR[clamp(a, 0, 3)], HR[clamp(a + 1, 0, 3)], slot - a), c = above(i); return { R: mix(RH, .76 + c * .085, e), y: mix(-.16 - slot * .185, .05 + c * .05, e) - Math.sin(o * Math.PI) * .06, sag: mix(.09, .13, e), grow: ease(clamp(wrapT * 2.4 - i * .32)), e }; }), crawl = t * .05 + p * 14 + stepsNow * .8;
    const low = bands[0], tw = .088, tail = []; if (low.grow > .5) for (let i = 0; i <= 26; i++) { const s = i / 26, a = -.5 + s * 3.4; tail.push([-low.R - .02 - .3 * s - Math.sin(a) * .06 * s + .1, low.y + .07 + .05 * Math.sin(s * 3) - s * s * .1 + sw(s * 4, .012 * s, 1.6), tw * (1 - s * .93) * (low.grow - .5) * 2]); } if (tail.length) rope(tail.reverse(), crawl);
    // the neck rises from the top coil, arches, and strikes
    const top = bands[3], ng = late ? 1 : ease(clamp(wrapT * 2.2 - 1.15)), strike = late ? 0 : seg(p, .24, .256) * (1 - seg(p, .268, .31)), calm = 1 - strike, HX = mix(-.12 + sw(1, .05, .8), mx + .72, strike), HY = mix(-1.62 + sw(2, .035, 1.1) + stepsNow * .1, -1.12, strike), sx = top.R * .82, sy = top.y + .02, neck = [];
    if (ng > .02) { const c1 = [top.R + .5, sy - .3], c2 = [HX + .62 + calm * .1, HY - .28 * calm - .04], n = Math.max(4, Math.round(46 * ng)); for (let i = 0; i <= n; i++) { const s = i / n * ng, r = 1 - s, b = [r * r * r, 3 * r * r * s, 3 * r * s * s, s * s * s]; neck.push([b[0] * sx + b[1] * c1[0] + b[2] * c2[0] + b[3] * HX, b[0] * sy + b[1] * c1[1] + b[2] * c2[1] + b[3] * HY, tw * (1.02 - .16 * s) * (1 + sw(s * 9, .02, 2))]); } rope(neck, crawl); const q = neck[n], r = neck[n - 2]; headAt(q[0], q[1], Math.atan2(q[1] - r[1], q[0] - r[0]) + sw(3, .05, 1.3) * calm, tw * .98, strike * 1.05 + .1 + Math.max(0, sw(1, .14, 2.1))); }
    for (const b of bands.map((b, i) => ({ ...b, i })).sort((a, b) => a.e - b.e || b.i - a.i)) if (b.grow > .03) rope(arcBand(b.R, b.y, b.sag, tw, b.grow, b.i % 2), crawl + b.i * .37);
    // the creator
    if (away < 1) { const keep = [zAll, aAll]; if (late) { zAll = 1 - (1 - zAll) * (1 - away * .72); aAll *= 1 - away; } const hx = mx - snap * .04 * (1 - seg(p, .27, .32)), bob = sw(1, .008), r = sw(2, .014) + lean - snap * .12 * (1 - seg(p, .27, .32)) + creep * (1 - snap) * .05, tr = creep * (1 - snap) * Math.sin(t * 13) * .006; rod(hx, -.4, hx); arm(hx - .18, -1.2, hx - .34 + sw(4, .02), -.62, .42, -1); put('maker', hx, -.93 + bob, .86, r); arm(hx + .22, -1.2 + bob, mix(hx + .52, tall ? -.3 : -.44, reach) + tr, mix(-.7, -1, reach) + tr, .56, 1); [zAll, aAll] = keep; }
    // each release throws its share across to the creator's feet
    if (!late) for (let k = 0; k < 4; k++) for (let j = 0; j < 6; j++) { const f = clamp(clamp(stepsNow - k) * 1.7 - j * .13); if (f <= 0) continue; const e = f * f * (3 - 2 * f), n = 6 - k, xx = mx + .04 + (j % n - (n - 1) / 2) * .125 + (rnd(k * 7 + j) - .5) * .03, up = Math.sin(f * Math.PI); put('coin', mix((j - 2.5) * .06, xx, e), mix(-.95, .12 - k * .1 - (j >= n ? .1 : 0), e * e) - up * (.75 + rnd(j + k * 9) * .35), .155, f * 8 + j, f < 1 ? Math.cos(f * 15 + j) : 1, up * (.1 + rnd(j * 3 + k) * .22)); }
  }
  zAll = 0; aAll = 1;

  // act two: the holders rise with sealed votes; the nearest row is out of focus, like heads in front of you at a show
  const crowd = seg(p, .565, .65);
  if (crowd > 0) {
    X0 = 0; const wide = lv ? Math.max(1, W / U / 2.7) : 1, rows = tall ? [[6, .42, .0, .05, .5], [5, .52, .2, .02, 1], [3, 1.05, 1.0, .085, .97]] : [[15, .5, -.12, .05, .5], [12, .6, .12, .015, 1], [6, 1.28, 1.02, .085, .97]];
    rows.forEach(([n0, s, y0, z, a], row) => { const n = Math.round(n0 * wide), sp = W / U / n; for (let i = 0; i <= n; i++) {
      const id = i + row * 20, X = (i + (row === 1 ? .5 : row === 2 ? .3 : 0)) * sp, up = 1 - Math.pow(1 - clamp(crowd * 1.9 - rnd(id) * .8), 3), wave = Math.max(0, Math.sin(t * 1.5 - X * 1.3 + row)) * .045, y = y0 + (1 - up) * 1.7 - wave, f = rnd(id + 3) > .5 ? 1 : -1; if (up <= 0) continue;
      const raise = ease(clamp(seg(p, .615, .7) * 1.9 - rnd(id + 9) * .9)) * (1 - seg(p, .87, .9)), got = row < 2 ? ease(clamp((p - .915 - (i % 10) * .0052) / .02)) : 0;
      if (raise > 0 && row < 2 && (!lv || (row ? i : n + 2 + i) < live.voters)) { const nx = X + f * .3 * s, ny = y - s * (1.05 + raise * .52), r = sw(id + 5, .1, 1.4) + lean, q = s * .62; bar(nx, ny, nx - f * .02, y - s * .3, .014 * s, z, a); put('note', nx, ny, q, r, 1, z, a); put('flap', nx + Math.sin(r) * q * .1, ny - q * .1, q, r, 1, z, a); put('wax', nx - Math.sin(r) * q * .06, ny + q * .06, q * .24, r, 1, z, a); }
      if (got > 0) { const nx = X + f * .28 * s, ny = y - s * (1.0 + got * .5); bar(nx, ny, nx, y - s * .3, .012 * s, z, a); put('coin', nx, ny, .3 * s * got, sw(id, .3), Math.cos(t * 1.6 + id), z, a); }
      put('folk', X, y - .4 * s / .58 * .6, s, sw(id, .025) + lean, f, z, a);
      { const h = Math.max(raise > 0 && row < 2 && (!lv || (row ? i : n + 2 + i) < live.voters) ? Math.min(1, raise * 1.6) : 0, got); arm(X + f * .14 * s, y - .78 * s, X + f * mix(.21, .295, h) * s, y - mix(.2, 1.04, h) * s, .37 * s, f, z, a, true); }
    } });
  }
  // the gold comes down on everyone; near coins are large and soft
  if (end > 0) { X0 = W * mid; for (let i = 0; i < 44; i++) { const f = (rnd(i) + t * (.07 + rnd(i + 11) * .06) + p * 1.6) % 1, z = Math.pow(rnd(i + 70), 3) * .55, clear = tall && !lv ? seg((Y0 + mix(-3.7, .3, f) * U) / H, .36, .46) : 1; put('coin', (rnd(i + 40) - .5) * (tall ? 2.6 : 3.7) + Math.sin(f * 5 + i) * .08, mix(-3.7, .3, f), .15, f * 5 + i, Math.cos(t * (1.6 + rnd(i)) + i * 2), z, end * clear * (1 - seg(f, .85, 1)) * (z > .25 ? .8 : 1)); } }

  // words that belong to the play: the headings are leather too, and each one arrives in its own way
  for (const h of heads) {
    const inn = K.still ? +(p >= h.a) : clamp((p - h.a) / .05), out = h.b >= 1 ? 0 : seg(p, h.b - .025, h.b); if (lv || inn <= 0 || out >= 1 || !h.g.length) continue; X0 = Y0 = 0;
    const n = h.g.length, how = h.el.dataset.play, top = Math.min(...h.g.map(g => g.y)), low = Math.max(...h.g.map(g => g.y)), seen = new Set();
    h.g.forEach((g, i) => {
      const lag = how === 'raise' || how === 'hang' ? g.w / h.words : i / n, e = 1 - Math.pow(1 - clamp(inn * 2.3 - lag * 1.3), 3), r = 1 - e; let X = g.x * D, Y = g.y * D, rot = sw(g.w * 1.7, .012, .9) + lean * .4, z = out * .7, a = clamp(e * 1.6) * (1 - out), lone = !seen.has(g.w); seen.add(g.w);
      if (how === 'hang') { const an = r * .5 + sw(g.w * 2, .014, 1) + lean * .8, py = 80 * D, dy = Y - py; X += -dy * Math.sin(an) - r * W * .22; Y = py + dy * Math.cos(an); rot = an; if (lone && g.y - top < 4) bar((g.mid * D - dy * Math.sin(an) - r * W * .22) / U, (Y - g.s * fm2.F * .42 * D) / U, (g.mid * D - r * W * .22) / U, 60 * D / U, .008, z, a); }
      if (how === 'coil') { const an = r * TAU * .85 + i * .08 * r, R = r * U * 1.5; X += Math.sin(an) * R; Y += (1 - Math.cos(an)) * R * .5 - r * 40 * D; rot += r * 2.4; }
      if (how === 'raise') { Y += (r - Math.sin(e * Math.PI) * .07) * H * .75 + sw(g.w * 1.9, 5 * D, 1.3); rot += r * .3 * (g.w % 2 ? 1 : -1); z = Math.max(z, r * .3); if (lone && low - g.y < 4 && Math.abs(g.mid * D - W / 2) > h.pw * D) bar(g.mid * D / U, (Y + 8 * D) / U, g.mid * D / U, H * .8 / U, .01, z, a); }
      if (how === 'slip') { z = Math.max(z, r * .75); const go = g.w < 4 ? seg(p, .948, .985) : 0; X += go * W * .16; rot += go * .2; z = Math.max(z, go * .85); a *= 1 - go; if (g.w >= 4) Y -= seg(p, .955, .99) * h.first * D; }
      quad(g.c, X, Y, g.s * D, g.s * D, rot, z, a);
    });
  }
  Y0 = gy;

  // verdict: every lamp out but one, and the serpent circles it
  const Bx = W * (tall ? .5 : .7), By = H * (lv ? .45 : tall ? .6 : .43), op = seg(p, .795, .835);
  if (dim > 0) {
    X0 = Bx; const keepY = Y0; Y0 = By; aAll = dim; const m = Math.min(W / U, H / U), R = lv ? Math.min(1.15, m * .4) : tall ? .98 : Math.min(1.22, m * .37), spin = t * .16 + p * 9, ring = [], n = 150, span = TAU * .955 * seg(p, .75, .81); for (let i = 0; i <= n; i++) { const a = spin - span + i / n * span, w = .1 * Math.min(1, .1 + i / n * 3.4); ring.push([Math.cos(a) * (R + Math.sin(a * 6 - t) * .018), Math.sin(a) * (R + Math.sin(a * 6 - t) * .018), w]); } rope(ring, -t * .12); const a = spin; headAt(ring[n][0], ring[n][1], a + Math.PI / 2 + .08, .1, .55 + sw(1, .12, 1.7));
    const q = tall ? 1.05 : 1.2, r = sw(8, .025), lift = op * .05; const fl = Math.cos(op * Math.PI), flap = () => put('flap', 0, lift - q * (.28 - .18 * fl), q, r, 1, 0, 1, Math.abs(fl) < .04 ? .04 : fl); if (fl < 0) flap(); if (op > .5) put('slip', 0, lift - q * (.06 + .36 * seg(p, .815, .85)), q * .98, r); put('note', 0, lift, q, r); if (fl >= 0) flap(); const cr = seg(op, 0, .4); for (const s of [-1, 1]) if (cr < 1 || s) put('wax', s * cr * .16, q * .06 + cr * cr * .5 + lift, q * .22, s * cr * 1.4, 1, cr * .1, (1 - cr) * (s < 0 && cr === 0 ? 0 : 1)); Y0 = keepY; aAll = 1;
  }
  // moths, because there is a lamp
  if (dim < 1 && !K.still) for (let i = 0; i < 2; i++) { const a = t * (.55 + i * .2) + i * 3, r = (.16 + .07 * Math.sin(t * .7 + i * 2)) * Math.min(W, H); quad(C.moth, Lx + Math.cos(a) * r * 1.5, Ly + Math.sin(a * 1.3) * r, U * .13 * (.25 + .75 * Math.abs(Math.sin(t * 11 + i))), U * .13, a + 1.6, .22 + .1 * Math.sin(a), .75 * (1 - dim) * clamp(lit * 2 - 1)); }
  const fy = H * .962;
  { // the theatre stands in front of everything and is always in focus
    const px = D, wide = W / D > 700, fw = clamp(W * .026, 13 * px, 40 * px), vh = Math.min((wide ? 74 : 58) * px, H * .17), x0 = 0, part = ease(clamp((lit - .2) / .62)), piece = (n, X, Y, w, h, iw, ih, f = 1) => quad(C[n], X, Y, w / iw * f, h / ih, 0, 0, 1);
    zAll = 0; aAll = 1; const cw = mix((W - x0) / 2 + 12 * px, fw * 2.3, part), folds = 9, ch = fy - vh + 30 * px;
    for (const s of [0, 1]) for (let i = folds - 1; i >= 0; i--) { const d = (i + .5) / folds * cw + Math.sin(t * .9 + i * .8 + s) * px * (1.5 + part * (1 - part) * 60) + gust * Math.sin(t * 5 + i) * 3 * px; piece('fold', s ? W - d : x0 + d, (vh + fy) / 2, cw / folds * 1.7, ch, .3, 1); }
    const m = Math.max(2, Math.round((fy - vh) / (fw * 2))), mh = (fy - vh) / m; for (const s of [0, 1]) for (let i = 0; i < m; i++) piece('post', s ? W - fw / 2 : x0 + fw / 2, vh + (i + .5) * mh, fw, mh, .5, 1);
    const cs = Math.min(W * (wide ? .13 : .2), H * .2); for (const s of [0, 1]) piece('spandrel', s ? W - fw - cs / 2 + 2 : x0 + fw + cs / 2 - 2, vh + cs / 2, cs, cs, 1, 1, s ? -1 : 1);
    const vw = vh * 1.45, k = Math.max(3, Math.round(((W - x0) / vw - 1) / 2) * 2 + 1), w1 = (W - x0) / k, full = vh / .6; hem(w1 / px, full / px); for (let i = 0; i < k; i++) piece('crest', x0 + (i + .5) * w1, full / 2, w1, full, 1, 1.15);
    if (!lv) { const kw = Math.min(W * .24, 210 * px), ky = wide ? vh * 1.02 : vh * 1.28; piece('kala', W / 2, ky, kw, kw * .571, 1.4, .8); }
  }  quad(C.fill, W / 2, (fy + H) / 2 + 2, W * 1.1, H - fy + 4, 0, 0, 1); flush();

  // shine the lamp through it
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.bindTexture(gl.TEXTURE_2D, shade); gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, linen);
  const u = lampP.u, fl = K.still ? 1 : 1 + Math.sin(t * 9) * .008 + Math.sin(t * 23) * .006 + Math.sin(t * 3.1) * .014; for (let i = 0; i < 4; i++) for (let c = 0; c < 3; c++) cols[i * 3 + c] = mix(mix(DAY[i][c], EVE[i][c], warm), NIGHT[i][c], dim) / 255 * fl;
  gl.useProgram(lampP.p); gl.uniform1i(u.T, 0); gl.uniform1i(u.W, 1); gl.uniform2f(u.R, W, H); gl.uniform2f(u.L, Lx, Ly); gl.uniform3fv(u['C[0]'], cols); gl.uniform1f(u.t, t); gl.uniform1f(u.on, clamp(day.on, 0, 1.1)); gl.uniform1f(u.gust, gust); gl.uniform1f(u.D, D); gl.uniform3f(u.G, W * mid, gy - .95 * U, glow * .75); gl.uniform1f(u.V, lv ? live.red * op : 0); gl.uniform3f(u.B, Bx, By, dim * (.3 + op * .85) * fl); gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// ---------------------------------------------------------------- sound, off until asked for: small bronze keys and one gong
const btn = $('#sound'); let ac, out; let rung = 0, tune = 0, beatNo = 0, room; const strike = (f, g = .2, len = 2.2, parts = [[1, 1], [2.76, .35], [5.4, .14]], at = 0) => { if (!ac || ac.state !== 'running') return; const n = at || ac.currentTime; for (const [m, v] of parts) { const o = ac.createOscillator(), a = ac.createGain(); o.frequency.value = f * m; a.gain.setValueAtTime(0, n); a.gain.linearRampToValueAtTime(g * v, n + .006); a.gain.exponentialRampToValueAtTime(.0001, n + len / Math.sqrt(m)); o.connect(a).connect(out); o.start(n); o.stop(n + len); } };
const gong = () => strike(65, .5, 7, [[1, 1], [1.013, .7], [1.52, .45], [2.38, .3], [3.1, .12]]), scale = [293, 312, 349, 415, 440, 466, 587], cues = [[.165, () => strike(147, .3, 4)], [.25, () => { strike(900, .16, .09); strike(1240, .12, .07); }], ...[0, 1, 2, 3].flatMap(i => [0, 1, 2].map(j => [.337 + i * .055 + j * .009, () => strike(scale[(i + j * 2) % 7] * (j === 2 ? 2 : 1), .2)])), ...Array.from({ length: 9 }, (_, i) => [.615 + i * .011, () => strike(scale[(i * 3) % 7], .1, 1.4)]), [.797, gong], ...Array.from({ length: 10 }, (_, i) => [.916 + i * .0055, () => strike(scale[i % 7] * (i > 6 ? 2 : 1), .15)])];
btn.onclick = () => { if (!ac) { ac = new AudioContext(); out = ac.createDynamicsCompressor(); const v = ac.createGain(); v.gain.value = .5; out.connect(v).connect(ac.destination);
  const len = ac.sampleRate * 2.4, ir = ac.createBuffer(2, len, ac.sampleRate); for (const c of [0, 1]) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); } room = ac.createConvolver(); room.buffer = ir; const wet = ac.createGain(); wet.gain.value = .35; out.connect(room).connect(wet).connect(v); } const on = btn.getAttribute('aria-pressed') !== 'true'; btn.setAttribute('aria-pressed', on); btn.ariaLabel = btn.querySelector('.lab span').textContent = on ? 'Sound on' : 'Sound off'; clearInterval(tune); on ? ac.resume().then(() => { gong(); songs ??= load(); songs.then(mood, () => { start = ac.currentTime + 1.6; beatNo = 0; tune = setInterval(music, 250); }); }) : ac.suspend(); };
// Two recorded pieces in the same key and tempo: one for the play, one for the moment the ballots are counted. They are fetched only once somebody asks for sound.
let songs = null, theme, verdict, tense = false; const LOOP = { theme: 56, verdict: 48 };
const load = async () => { const [a, b] = await Promise.all([new URL('./media/theme.mp3', import.meta.url), new URL('./media/verdict.mp3', import.meta.url)].map(async (u, i) => { const r = await fetch(u); if (!r.ok) throw r; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = await ac.decodeAudioData(await r.arrayBuffer()); s.loop = true; s.loopStart = .12; s.loopEnd = .12 + (i ? LOOP.verdict : LOOP.theme); g.gain.value = 0; s.connect(g).connect(ac.destination); return { s, g: g.gain }; })); theme = a; verdict = b; const at = ac.currentTime + .1; a.s.start(at, .25); b.s.start(at, .25); };
const mood = () => { if (!theme) return; const n = ac.currentTime; theme.g.setTargetAtTime(tense ? 0 : .8, n, tense ? .35 : .9); verdict.g.setTargetAtTime(tense ? .9 : 0, n, tense ? .25 : .5); };
// If the recordings cannot be fetched, the score is played live: a slow melody, a faster pair of keys that interlock around it, and a gong every sixteen beats. In the verdict scene only the pulse is left.
let start = 0; const BEAT = .62, MEL = [0, 2, 3, 2, 4, 3, 2, 0, 5, 4, 3, 4, 2, 3, 2, 0], music = () => { while (start + beatNo * BEAT < ac.currentTime + .6) { const at = start + beatNo * BEAT, i = beatNo % 16, pass = Math.floor(beatNo / 16) % 4, f = scale[MEL[(i + pass * 3) % 16]]; beatNo++; if (at < ac.currentTime) continue;
  if (i === 0) strike(65, .3, 7, [[1, 1], [1.013, .7], [1.52, .45], [2.38, .3]], at); if (i === 8) strike(98, .16, 4, [[1, 1], [1.5, .3]], at); strike(147, .035, .5, [[1, 1]], at); if (tense) continue; if (i % 2 === 0) strike(f / 2, .1, 3, undefined, at); if (pass) { strike(f, .035, .9, undefined, at); strike(scale[(MEL[i] + 2) % 7], .028, .7, undefined, at + BEAT / 2); } } };
document.addEventListener('visibilitychange', () => { if (ac && btn.getAttribute('aria-pressed') === 'true') document.hidden ? ac.suspend() : ac.resume(); });

// ---------------------------------------------------------------- one loop: scroll moves a spring, the spring moves the play
const beats = [...document.querySelectorAll('.beat')].map(el => ({ el, a: +el.dataset.a, b: +el.dataset.b, o: -1 })), counter = heads.find(h => h.h.querySelector('[data-steps]')), marks = $('.marks'); let q = -1, v = 0, last = 0, reach = 1, count = '', dark = false, wasLive = false, slow = 0, avg = 16, tuned = 0, before = 0;
const size = () => { reach = Math.max(1, track.offsetHeight - innerHeight); left = cv.getBoundingClientRect().left; resize(); }; new ResizeObserver(size).observe(stage); size(); upload();
Promise.allSettled([['folk', new URL('./media/folk.webp', import.meta.url), -.86, 1.05], ['maker', new URL('./media/maker.webp', import.meta.url)], ['lord', new URL('./media/lord.webp', import.meta.url)], ['arm', new URL('./media/arm.webp', import.meta.url)], ['hand', new URL('./media/hand.webp', import.meta.url)], ['head', new URL('./media/head.webp', import.meta.url)], ['jaw', new URL('./media/jaw.webp', import.meta.url)]].map(([n, u, a, b]) => actor(n, u.href, a, b))).then(() => {
  // the arm on the far side always hangs, so it becomes part of the holder; the near one is drawn where it is needed
  const c = C.folk, W = (c.u1 - c.u0) * sheet.width, H = (c.v1 - c.v0) * sheet.height, S = H / c.h, k = document.createElement('canvas'), g = k.getContext('2d'); k.width = W; k.height = H; sleeve(g, S, W / 2, H / 2, -.135, -.368, -.19, .23, .36, 1); g.drawImage(sheet, c.u0 * sheet.width, c.v0 * sheet.height, W, H, 0, 0, W, H);
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(c.u0 * sheet.width, c.v0 * sheet.height, W, H); x.drawImage(k, c.u0 * sheet.width, c.v0 * sheet.height); x.restore();
  sleeve(g, S, W / 2, H / 2, .14, -.368, .2, .22, .36, -1); const o = document.createElement('canvas'); o.height = Math.min(700, H); o.width = W * o.height / H; const og = o.getContext('2d'); og.imageSmoothingQuality = 'high'; og.drawImage(k, 0, 0, o.width, o.height); document.documentElement.style.setProperty('--folk', `url(${o.toDataURL()})`);
  upload(); share('lord', 0, 0); live.cut++; dispatchEvent(new Event('dressed'));
});
Promise.allSettled([700, 500].map(n => document.fonts.load(`${n} 100px "Grenze Gotisch"`, 'Andromalius'))).then(() => { cutLetters(); upload(); measure(); document.body.classList.add('cut'); });
// Ink: every word is wetted from left to right through a brush edge that is painted once.
{ const c = document.createElement('canvas'); c.width = 384; c.height = 96; const g = c.getContext('2d'), im = g.createImageData(384, 96), noise = (a, b) => { const i = Math.floor(a), j = Math.floor(b), u = ease(a - i), w = ease(b - j), h = (m, n) => rnd(m * 13.7 + n * 91.3); return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), w); };
  for (let Y = 0; Y < 96; Y++) for (let X = 0; X < 384; X++) { const f = (X - 128) / 128, k = noise(X / 26, Y / 7) * .55 + noise(X / 7, Y / 5) * .3 + noise(X / 3, Y / 3) * .15; im.data[(Y * 384 + X) * 4 + 3] = 255 * ease(clamp((k * .8 + .1 - f) * 5 + .5)); }
  g.putImageData(im, 0, 0); document.documentElement.style.setProperty('--ink-edge', `url(${c.toDataURL()})`); }
const inks = [...document.querySelectorAll('.beat:not(.hero) p, .beat:not([data-play]):not(.hero) h2')].map(el => { const b = el.closest('.beat'), ws = el.textContent.split(' '), box = document.createElement('span'); el.setAttribute('aria-label', el.textContent); if (el.tagName === 'P') el.setAttribute('role', 'text'); box.ariaHidden = 'true'; ws.forEach((s, i) => { const w = document.createElement('span'); w.className = 'k'; w.textContent = s; w.style.setProperty('--n', i); box.append(w, ' '); }); el.replaceChildren(box); return { el, a: +b.dataset.a + (el.tagName === 'P' && !b.matches('.dark') ? .02 : 0), d: .035, n: ws.length, k: -1 }; });
// The scenes, as the diamonds of the serpent's skin on the dark floor. They replace the scrollbar.
marks.append(...beats.map((b, i) => { const m = document.createElement('button'); m.ariaLabel = `Scene ${i + 1}: ${(e => e.getAttribute('aria-label') || e.textContent)(b.el.querySelector('h1,h2'))}`; m.onclick = () => scrollTo({ top: (i ? (b.a + .03 + b.b) / 2 : 0) * reach, behavior: K.still ? 'auto' : 'smooth' }); return m; })); let at = -1;
const frame = now => {
  requestAnimationFrame(frame); const gap = now - last || 16; last = now; const dt = Math.min(50, gap); const lv = live.p !== null; if (!lv && scrollY > reach + innerHeight) return;
  if (lv !== wasLive) { wasLive = lv; q = -1; if (!lv) measure(); }
  const goal = lv ? live.p : clamp(scrollY / reach), was = q; if (q < 0 && lv && !K.still) q = .13;
  // On a token page the play must not run through scenes that did not happen, such as the creator being paid. A long way is a scene change: lamp out, lamp on.
  const far = q >= 0 && !K.still && Math.abs(goal - q) > .28; hush = clamp(hush + (far ? -dt / 380 : dt / 900)); if (far && !hush) q = goal;
  if (q < 0 || q === goal || K.still) { q = goal; v = 0; } else if (!far) for (let i = 0, n = Math.ceil(dt / 8), h = dt / n / 1000; i < n; i++) { v += ((goal - q) * 170 - v * 26) * h; if (lv) v = clamp(v, -.26, .26); q += v * h; } q = clamp(q);
  for (const b of beats) { const i = b.a <= 0 ? 1 : seg(q, b.a, b.a + .03), e = b.b >= 1 ? 1 : 1 - seg(q, b.b - .025, b.b), o = Math.round(i * e * 500) / 500; if (o === b.o) continue; b.o = o; const s = b.el.style; s.opacity = o; s.transform = `translate3d(0,${((1 - i) * 34 - (1 - e) * 34).toFixed(1)}px,0)`; s.visibility = o ? 'visible' : 'hidden'; }
  for (const w of inks) { const k = K.still ? 99 : clamp((q - w.a) / w.d) * (w.n + 7); if (Math.abs(k - w.k) > .01) { w.k = k; w.el.style.setProperty('--k', k.toFixed(2)); } }
  let k = 0; beats.forEach((b, i) => { if (q >= b.a - .01) k = i; }); if (k !== at) { at = k; [...marks.children].forEach((m, i) => { m.className = i < k ? 'past' : i === k ? 'here' : ''; m.ariaCurrent = i === k ? 'step' : null; }); }
  const night = lv && q > .762 && q < .888; if (night !== dark) document.body.classList.toggle('night', dark = night); if ((q > .755 && q < .888) !== tense) { tense = !tense; mood(); }
  const n = Math.round(K.steps(q)) * 25 + '%'; if (n !== count && !lv) { count = n; const w = counter.h.querySelector('[data-steps]'); w.replaceChildren(...word(n).children); measureHead(counter); }
  // A jump to another place passes many cues within a moment. Only slow movement may sound, and never two strikes at once.
  if (ac && was >= 0 && Math.abs(goal - was) < .05) for (const [c, f] of cues) if (was < c && q >= c && now - rung > 70) { rung = now; f(); }
  draw(q, K.still ? 0 : now / 1000, dt, v);
  // if this device cannot keep up, draw fewer pixels; if that does not help, the limit is elsewhere, so put them back
  if (gap < 200) avg += (gap - avg) * .05; if (++slow > 150 && !document.hidden) { slow = 0; if (before && avg > before * .88) { res = Math.min(1, res / .8); tuned = 9; before = 0; resize(); } else if (avg > 21 && tuned < 3 && res > .55) { before = avg; tuned++; res *= .8; resize(); } else before = 0; }
};
requestAnimationFrame(frame);
}
}
