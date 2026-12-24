const { createCanvas } = require('@napi-rs/canvas'), fs = require('fs');
const src = fs.readFileSync('C:/BNB Privacy/andromalius/web/src/stage.js', 'utf8').replace(/\r\n/g, '\n');
const pick = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
const code = pick("const HIDE", "const small") + "\nconst TAU=Math.PI*2; const cells={}; let x; function cell(n,w,h,px,draw){cells[n]={w,h,draw}}\n" + pick("const holes = ()", "cell('leaf'") + pick("// a figure in profile", "cell('folk'") + "cell('maker',1.5,2.3,0,figure(1));cell('lord',1.5,2.3,0,figure(2));\n" + pick("cell('arm'", "cell('moth'").split('\n').filter(l => !l.startsWith('cell(\'folk')).join('\n') + "\nreturn {cells,set:c=>x=c,solid};";
const { cells, set, solid } = new Function(code)(); 
const G = '#ffb52e', P = '#ffe08a', R = '#ff3a12', HID = '#170509';
function deco(x, lord) {   // chisel work, painted only where there already is leather
  x.setLineDash([]); x.globalCompositeOperation = 'source-atop'; const line = (c, w, f) => { x.setLineDash([]); x.strokeStyle = c; x.lineWidth = w; x.beginPath(); f(); x.stroke(); }, dots = (c, r, gap, f) => { x.setLineDash([0, gap]); x.strokeStyle = c; x.lineWidth = r * 2; x.beginPath(); f(); x.stroke(); x.setLineDash([]); }, disc = (c, a, b, r) => { x.fillStyle = c; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }, gem = (c, a, b, w, h) => { x.fillStyle = c; x.beginPath(); x.moveTo(a - w, b); x.lineTo(a, b - h); x.lineTo(a + w, b); x.lineTo(a, b + h); x.fill(); };
  const spiral = (a, b, r, d, n, s) => { for (let i = 0; i <= 60; i++) { const t = i / 60, q = r * (1 - t * .85), k = s + d * t * n * 6.283; x.lineTo(a + Math.cos(k) * q, b + Math.sin(k) * q); } };
  // necklace tiers and chest
  dots(P, .0042, .0165, () => { x.moveTo(-.2, -.345); x.quadraticCurveTo(-.01, -.165, .18, -.345); }); if (lord) dots(G, .0062, .021, () => { x.moveTo(-.235, -.33); x.quadraticCurveTo(-.01, -.085, .215, -.325); });
  for (const s of [-1, 1]) { dots(P, .0042, .0165, () => { x.moveTo(s * .2 - .01, -.13); x.quadraticCurveTo(s * .09 - .01, -.02, s * .095 - .01, .1); }); dots(G, .0042, .0165, () => { x.moveTo(s * .055 - .01, -.13); x.quadraticCurveTo(s * .085 - .01, -.04, s * .035 - .01, .1); }); x.save(); x.translate(s * .14 - .01, -.06); for (let i = 0; i < 7; i++) disc(P, Math.cos(i * .9) * .017, Math.sin(i * .9) * .017, .0036); x.restore(); }
  dots(P, .004, .015, () => { x.moveTo(-.01, -.1); x.lineTo(0, .1); });
  // belt: two bands and a buckle
  for (const y of [.122, .222]) line(G, .011, () => { x.moveTo(-.4, y); x.lineTo(.4, y); });
  x.globalCompositeOperation = 'source-over'; disc(HID, -.002, .172, .05); x.globalCompositeOperation = 'source-atop'; if (lord) { gem(G, -.002, .172, .034, .045); gem(R, -.002, .172, .022, .032); } else { disc(G, -.002, .172, .041); line(HID, .005, () => x.arc(-.002, .172, .031, 0, 7)); gem(HID, -.002, .172, .012, .018); }
  // pleats between the rows of drops, then the hem
  for (let q = -4; q < 4; q++) dots(q % 2 ? P : G, .0036, .0148, () => { x.moveTo((q + .5) * .042, .262); x.lineTo((q + .5) * .108, .935); });
  line(G, .008, () => { x.moveTo(-.5, .962); x.lineTo(.5, .962); }); dots(P, .0036, .0148, () => { x.moveTo(-.4, 1.012); x.quadraticCurveTo(-.12, 1.07, -.03, 1.005); x.moveTo(.4, 1.005); x.quadraticCurveTo(.13, 1.09, .03, 1.005); });
  // hair, headband, ear
  line(G, .012, () => { x.moveTo(-.125, -.752); x.quadraticCurveTo(0, -.79, .17, -.725); }); dots(HID, .003, .014, () => { x.moveTo(-.125, -.752); x.quadraticCurveTo(0, -.79, .17, -.725); });
  if (!lord) for (const k of [1]) dots(P, .0042, .0155, () => { x.moveTo(-.07, -.795); x.quadraticCurveTo(-.02, -.83, .07, -.79); });
  line('#3b2013', .006, () => x.ellipse(-.03, -.615, .036, .056, .25, 0, 7)); dots(G, .0044, .0155, () => x.ellipse(-.03, -.615, .029, .048, .25, 0, 7)); line(P, .006, () => spiral(-.03, -.622, .017, 1, 1.1, 0)); gem(R, -.012, -.545, .011, .02);
  dots(P, .004, .0155, () => { x.moveTo(.035, -.655); x.quadraticCurveTo(.03, -.56, .1, -.5); }); dots(P, .004, .0155, () => { x.moveTo(-.035, -.5); x.quadraticCurveTo(-.02, -.43, -.06, -.385); }); dots(G, .004, .0155, () => { x.moveTo(.02, -.5); x.quadraticCurveTo(.02, -.43, .04, -.385); });
  if (lord) { line(G, .012, () => { x.moveTo(-.2, -.785); x.lineTo(.25, -.785); }); dots(R, .0075, .034, () => { x.moveTo(-.2, -.785); x.lineTo(.25, -.785); }); }
  x.globalCompositeOperation = 'source-over';
}
const K = { maker: 600, lord: 600, arm: 1000, hand: 1000, head: 130, jaw: 130 };
for (const n in K) { const c = cells[n], k = createCanvas(Math.round(c.w * K[n]), Math.round(c.h * K[n])), g = k.getContext('2d'); set(g); g.lineCap = g.lineJoin = 'round'; g.translate(k.width / 2, k.height / 2); g.scale(K[n], K[n]); solid(); c.draw(); if (n === 'maker' || n === 'lord') deco(g, n === 'lord'); fs.writeFileSync(n + '.png', k.toBuffer('image/png')); console.log(n, k.width, k.height); }
