// Shadow Play, drawn on the graphics card.
// One physical rule drives everything: a puppet pressed to the cloth is sharp; pulled toward the lamp its shadow grows and blurs.
// Pass 1 multiplies all puppets into a "how much light gets through" picture. Pass 2 shines the lamp through it.
K.check();
{
const { clamp, mix, seg, ease, rnd } = K, TAU = Math.PI * 2, $ = q => document.querySelector(q), stage = $('.stage'), track = $('.track'), cv = $('#c');
const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
const HIDE = '#170509', RED = '#ff3a12', GOLD = '#ffb52e', PALE = '#ffe08a';
const small = Math.min(innerWidth, screen.width) < 760;

// ---------------------------------------------------------------- the leather: every puppet is cut once into one sheet
const Q = small ? .7 : 1, AW = 2048, AH = 3072, M = 40, sheet = document.createElement('canvas'), x = sheet.getContext('2d'), C = {};
sheet.width = AW * Q; sheet.height = AH * Q; x.scale(Q, Q); x.lineCap = x.lineJoin = 'round';
let ax = 0, ay = 0, ah = 0;
function cell(name, w, h, px, draw, S = px / h) {
  const W = Math.ceil(w * S) + 2 * M, H = Math.ceil(h * S) + 2 * M; if (ax + W > AW) { ax = 0; ay += ah; ah = 0; }
  x.save(); x.beginPath(); x.rect(ax, ay, W, H); x.clip(); x.translate(ax + W / 2, ay + H / 2); x.scale(S, S); solid(); draw(); x.restore();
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
cell('folk', 1.5, 2.3, 580, figure(0)); cell('maker', 1.5, 2.3, 580, figure(1)); cell('lord', 1.5, 2.3, 580, figure(2));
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
cell('bar', .2, 1, 200, () => x.fillRect(-.05, -.5, .1, 1));
C.fill = { ...C.bar, u0: (C.bar.u0 + C.bar.u1) / 2, u1: (C.bar.u0 + C.bar.u1) / 2, v0: (C.bar.v0 + C.bar.v1) / 2, v1: (C.bar.v0 + C.bar.v1) / 2, w: 1, h: 1 };

if (!gl) { cv.style.background = 'url(thumbs/shadow.jpg) center/cover'; document.body.classList.add('flat'); }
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
  `uniform sampler2D T,W;uniform vec2 R,L;uniform vec3 C[4];uniform float t,on,gust,D;uniform vec3 G,B;in vec2 p;out vec4 o;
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
  c+=(vec3(1.,.9,.62)*exp(-b*b*15.)+vec3(1.,.46,.14)*exp(-b*3.1)*ry)*B.z;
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
const Qb = layout(6 * 420, [2, 2, 2]), Rb = layout(2 * 1400, [2, 2, 3]), fbo = gl.createFramebuffer();
let shade, W = 0, H = 0, D = 1, res = 1, U = 1, X0 = 0, Y0 = 0, Lx = 0, Ly = 0, zAll = 0, aAll = 1;
gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

// everything drawn between two serpents goes out in a single call
const flush = () => { if (!Qb.n) return; gl.useProgram(quadP.p); gl.uniform2f(quadP.u.R, W, H); gl.uniform2f(quadP.u.I, 1 / sheet.width, 1 / sheet.height); gl.bindVertexArray(Qb.vao); gl.bindBuffer(gl.ARRAY_BUFFER, Qb.b); gl.bufferData(gl.ARRAY_BUFFER, Qb.data.subarray(0, Qb.n * 6), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, Qb.n); Qb.n = 0; };
const quad = (c, X, Y, sx, sy, r, z, a) => { // position in pixels, size in pixels per puppet unit, z = how far from the cloth toward the lamp
  a *= aAll; if (a < .004) return; z = Math.min(.93, 1 - (1 - z) * (1 - zAll)); const k = 1 / (1 - z); X = Lx + (X - Lx) * k; Y = Ly + (Y - Ly) * k; sx *= k; sy *= k;
  const hw = c.w / 2 * sx, hh = c.h / 2 * sy, rad = Math.hypot(hw, hh); if (X + rad < 0 || X - rad > W || Y + rad < 0 || Y - rad > H || Qb.n > 2500) return;
  const lod = clamp(Math.log2(c.S / Math.max(c === C.bar ? Math.abs(sx) : Math.abs(sy), .01) * Math.max(1, z * U * .17)), 0, 5), cs = Math.cos(r), sn = Math.sin(r), d = Qb.data; let i = Qb.n * 6;
  for (let j = 0; j < 6; j++) { const l = j === 0 || j === 2 || j === 3, t = j < 2 || j === 3 ? 1 : 0, left = j === 0 || j === 2 || j === 5, top = j === 0 || j === 1 || j === 3, px = left ? -hw : hw, py = top ? -hh : hh; d[i++] = X + px * cs - py * sn; d[i++] = Y + px * sn + py * cs; d[i++] = left ? c.u0 : c.u1; d[i++] = top ? c.v0 : c.v1; d[i++] = lod; d[i++] = a; } Qb.n += 6;
};
const put = (n, X, Y, s, r = 0, flip = 1, z = 0, a = 1, vf = 1) => quad(C[n], X0 + X * U, Y0 + Y * U, s * U * flip, s * U * vf, r, z, a);
const bar = (X1, Y1, X2, Y2, w, z = 0, a = 1) => { const dx = X2 - X1, dy = Y2 - Y1; quad(C.bar, X0 + (X1 + X2) / 2 * U, Y0 + (Y1 + Y2) / 2 * U, w * 10 * U, Math.hypot(dx, dy) * U, Math.atan2(dy, dx) - Math.PI / 2, z, a); };
const rod = (X, Y, X2, z = 0, a = 1) => bar(X, Y, X2, 1.1, .011, z, a);
const arm = (sx, sy, tx, ty, l, bend, z = 0, a = 1) => { const dx = tx - sx, dy = ty - sy, d = Math.min(l * 1.72, Math.hypot(dx, dy)), an = Math.atan2(dy, dx), k = Math.acos(clamp(d / (2 * l * .87), -1, 1)) * bend, ex = sx + Math.cos(an + k) * l * .87, ey = sy + Math.sin(an + k) * l * .87, hx = sx + Math.cos(an) * d, hy = sy + Math.sin(an) * d; put('arm', (sx + ex) / 2, (sy + ey) / 2, l * 1.12, an + k - Math.PI / 2, 1, z, a); put('hand', (ex + hx) / 2, (ey + hy) / 2, l * 1.12, Math.atan2(hy - ey, hx - ex) - Math.PI / 2, 1, z, a); rod(hx, hy, hx + .1, z, a); };
// a length of serpent: pts = [x, y, halfWidth] in stage units
const rope = (pts, crawl = 0, z = 0, a = 1) => {
  flush(); a *= aAll; if (a < .004 || pts.length < 2) return; z = Math.min(.93, 1 - (1 - z) * (1 - zAll)); const k = 1 / (1 - z), n = pts.length, d = Rb.data, P = pts.map(([X, Y, w]) => [Lx + (X0 + X * U - Lx) * k, Ly + (Y0 + Y * U - Ly) * k, w * U * k]); let len = 0; const arc = P.map((q, i) => i ? len += Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) : 0), unit = P.reduce((m, q) => Math.max(m, q[2]), 1); let i = 0;
  for (let j = 0; j < n; j++) { const A = P[Math.max(0, j - 1)], B = P[Math.min(n - 1, j + 1)], q = P[j]; let tx = B[0] - A[0], ty = B[1] - A[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const cap = j === 0 ? -q[2] : j === n - 1 ? q[2] : 0, X = q[0] + tx * cap, Y = q[1] + ty * cap, dist = cap ? 0 : 1 + Math.min(arc[j], len - arc[j]) / q[2], blur = Math.min(.8, (1.6 + z * U * .34) / q[2]); for (const v of [-1, 1]) { d[i++] = X - ty * v * q[2]; d[i++] = Y + tx * v * q[2]; d[i++] = arc[j] / (unit * 2.5) + crawl; d[i++] = v; d[i++] = dist; d[i++] = blur; d[i++] = a; } }
  gl.useProgram(ropeP.p); gl.uniform2f(ropeP.u.R, W, H); gl.bindVertexArray(Rb.vao); gl.bindBuffer(gl.ARRAY_BUFFER, Rb.b); gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, i), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, n * 2);
};
const headAt = (X, Y, an, w, open, z = 0, a = 1) => { const f = Math.cos(an) < 0 ? -1 : 1, c = Math.cos(an), s = Math.sin(an), jx = .5 * w, jy = .55 * w * f, ja = an + f * open * .62; const lx = .5 * w, ly = .35 * w * f; put('jaw', X + jx * c - jy * s + (lx * Math.cos(ja) - ly * Math.sin(ja)) * .4, Y + jx * s + jy * c + (lx * Math.sin(ja) + ly * Math.cos(ja)) * .4, w, ja, 1, z, a, f); put('head', X, Y, w, an, 1, z, a, f); };

// ---------------------------------------------------------------- title letters: cut from the same leather, laid exactly over the real heading
const h1 = $('h1'), letters = [...h1.textContent.replace(/\u00ad/g, '')]; h1.setAttribute('aria-label', letters.join('')); h1.innerHTML = letters.map(l => `<span aria-hidden="true">${l}</span>`).join(''); let glyphs = [], fm;
const cutLetters = () => { const F = 220; x.save(); x.font = `700 ${F}px "Grenze Gotisch"`; x.textAlign = 'center'; fm = x.measureText('A'); for (const l of new Set(letters)) { const w = x.measureText(l).width; cell('t' + l, w + 24, F * 1.24, 0, () => { x.fillText(l, 0, F * .4); }, 1); } x.restore(); fm = { a: fm.fontBoundingBoxAscent / F, d: fm.fontBoundingBoxDescent / F, F }; };
const measure = () => { if (!fm) return; const o = stage.getBoundingClientRect(), fs = parseFloat(getComputedStyle(h1).fontSize), hid = h1.parentElement.style.transform; h1.parentElement.style.transform = 'none'; glyphs = [...h1.children].map((e, i) => { const r = e.getBoundingClientRect(), mid = (r.top + r.bottom) / 2 - o.top, base = mid + (fm.a - fm.d) / 2 * fs; return { c: C['t' + letters[i]], x: (r.left + r.right) / 2 - o.left, y: base - .4 * fs, s: fs / fm.F }; }); h1.parentElement.style.transform = hid; };

function resize() {
  const cw = cv.clientWidth, ch = cv.clientHeight; D = Math.min(devicePixelRatio || 1, 1.5) * res; const w = Math.round(cw * D), h = Math.round(ch * D); if (w === W && h === H) return; W = cv.width = w; H = cv.height = h;
  if (shade) gl.deleteTexture(shade); shade = tex(gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGBA8, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shade, 0); measure();
}

// ---------------------------------------------------------------- the play
const DAY = [[255, 238, 196], [253, 190, 96], [234, 106, 48], [140, 32, 32]], EVE = [[255, 194, 112], [244, 124, 58], [182, 40, 42], [84, 10, 30]], NIGHT = [[46, 8, 22], [36, 6, 20], [22, 3, 14], [12, 1, 8]];
const lamp = { x: .62, y: .42, vx: 0, vy: 0 }, mouse = { x: 0, y: 0, on: 0 }, cols = new Float32Array(12); let lit = K.still ? 1 : 0, gust = 0;
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.x = e.clientX / innerWidth; mouse.y = e.clientY / innerHeight; mouse.on = 1; } }, { passive: true }); document.documentElement.addEventListener('pointerleave', () => { mouse.on = 0; });
const arcBand = (R, y, sag, w, grow, from = 1) => { const p = [], n = 34, a0 = .3, a1 = Math.PI - .3; for (let i = 0; i <= n; i++) { const a = mix(a0, a1, from ? i / n * grow : 1 - i / n * grow); p.push([Math.cos(a) * R, y + Math.sin(a) * sag, w]); } return p; };

function draw(p, t, dt, vel) {
  const tall = W < H, sw = (k, a = .02, f = 1.1) => Math.sin(t * f + k) * a; lit = Math.min(1, Math.max(lit + dt / 2600, seg(p, .02, .09)));
  const day = { on: K.still ? 1 : ease(clamp(lit * 1.5)) * (1 + Math.sin(lit * 40) * .1 * (1 - lit)), v: vel };
  gust += (Math.min(1, Math.abs(vel) * 5) - gust) * (1 - Math.exp(-dt / 260)); const lean = clamp(vel * -.5, -.1, .1);
  // the lamp hangs on a spring and follows the visitor's hand
  const bx = tall ? .5 : .62, tx = mix(bx, mouse.x, mouse.on * .5) + (K.still ? 0 : sw(0, .012, .7)), ty = mix(.42, mouse.y, mouse.on * .4) + (K.still ? 0 : sw(2, .01, .9)) + clamp(vel * .12, -.08, .08), h = dt / 1000; lamp.vx += ((tx - lamp.x) * 22 - lamp.vx * 7.5) * h; lamp.vy += ((ty - lamp.y) * 22 - lamp.vy * 7.5) * h; lamp.x += lamp.vx * h; lamp.y += lamp.vy * h; Lx = lamp.x * W; Ly = lamp.y * H;
  U = tall ? W * .37 : Math.min(H * .4, W * .168); const gy = H * (tall ? .83 : .86), mid = tall ? .5 : .7, dim = seg(p, .74, .79) * (1 - seg(p, .87, .91)), warm = seg(p, .57, .64) * (1 - seg(p, .87, .91)), end = seg(p, .87, .93), stepsNow = p > .7 ? 0 : K.steps(p), mx = tall ? -.93 : -1.32;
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
    const creep = seg(p, .165, .24), snap = seg(p, .247, .262), reach = creep * (1 - snap) + (stepsNow > 0 && !late ? .5 : 0) * (1 - clamp(stepsNow - 3.8) * 5), away = seg(p, .885, .94), wrapT = late ? 1 : clamp((p - .125) / .1);
    // gold in the urn, one layer less after each release
    for (let i = 0; i < 17; i++) { const row = i < 6 ? 0 : i < 11 ? 1 : i < 15 ? 2 : 3, col = i - [0, 6, 11, 15][row], n = [6, 5, 4, 2][row], o = clamp(stepsNow - (3 - row)); if (o < .5) put('coin', (col - (n - 1) / 2) * .115, -.88 - row * .085 + o * .2, .15, i * 1.7, 1, 0, 1 - o * 2); }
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
    X0 = 0; const rows = tall ? [[6, .42, .0, .05, .5], [5, .52, .2, .02, 1], [3, 1.05, 1.0, .085, .97]] : [[15, .5, -.12, .05, .5], [12, .6, .12, .015, 1], [6, 1.28, 1.02, .085, .97]];
    rows.forEach(([n, s, y0, z, a], row) => { const sp = W / U / n; for (let i = 0; i <= n; i++) {
      const id = i + row * 20, X = (i + (row === 1 ? .5 : row === 2 ? .3 : 0)) * sp, up = 1 - Math.pow(1 - clamp(crowd * 1.9 - rnd(id) * .8), 3), wave = Math.max(0, Math.sin(t * 1.5 - X * 1.3 + row)) * .045, y = y0 + (1 - up) * 1.7 - wave, f = rnd(id + 3) > .5 ? 1 : -1; if (up <= 0) continue;
      const raise = ease(clamp(seg(p, .615, .7) * 1.9 - rnd(id + 9) * .9)) * (1 - seg(p, .87, .9)), got = row < 2 ? ease(clamp((p - .915 - (i % 10) * .0052) / .02)) : 0;
      if (raise > 0 && row < 2) { const nx = X + f * .3 * s, ny = y - s * (1.05 + raise * .52), r = sw(id + 5, .1, 1.4) + lean, q = s * .62; bar(nx, ny, nx - f * .02, y - s * .3, .014 * s, z, a); put('note', nx, ny, q, r, 1, z, a); put('flap', nx + Math.sin(r) * q * .1, ny - q * .1, q, r, 1, z, a); put('wax', nx - Math.sin(r) * q * .06, ny + q * .06, q * .24, r, 1, z, a); }
      if (got > 0) { const nx = X + f * .28 * s, ny = y - s * (1.0 + got * .5); bar(nx, ny, nx, y - s * .3, .012 * s, z, a); put('coin', nx, ny, .3 * s * got, sw(id, .3), Math.cos(t * 1.6 + id), z, a); }
      put('folk', X, y - .4 * s / .58 * .6, s, sw(id, .025) + lean, f, z, a);
    } });
  }
  // the gold comes down on everyone; near coins are large and soft
  if (end > 0) { X0 = W * mid; for (let i = 0; i < 44; i++) { const f = (rnd(i) + t * (.07 + rnd(i + 11) * .06) + p * 1.6) % 1, z = Math.pow(rnd(i + 70), 3) * .55, clear = tall ? seg((Y0 + mix(-3.7, .3, f) * U) / H, .36, .46) : 1; put('coin', (rnd(i + 40) - .5) * (tall ? 2.6 : 3.7) + Math.sin(f * 5 + i) * .08, mix(-3.7, .3, f), .15, f * 5 + i, Math.cos(t * (1.6 + rnd(i)) + i * 2), z, end * clear * (1 - seg(f, .85, 1)) * (z > .25 ? .8 : 1)); } }

  // verdict: every lamp out but one, and the serpent circles it
  const Bx = W * (tall ? .5 : .7), By = H * (tall ? .6 : .43), op = seg(p, .795, .835);
  if (dim > 0) {
    X0 = Bx; const keepY = Y0; Y0 = By; aAll = dim; const m = Math.min(W / U, H / U), R = tall ? .98 : Math.min(1.22, m * .37), spin = t * .16 + p * 9, ring = [], n = 150, span = TAU * .955 * seg(p, .75, .81); for (let i = 0; i <= n; i++) { const a = spin - span + i / n * span, w = .1 * Math.min(1, .1 + i / n * 3.4); ring.push([Math.cos(a) * (R + Math.sin(a * 6 - t) * .018), Math.sin(a) * (R + Math.sin(a * 6 - t) * .018), w]); } rope(ring, -t * .12); const a = spin; headAt(ring[n][0], ring[n][1], a + Math.PI / 2 + .08, .1, .55 + sw(1, .12, 1.7));
    const q = tall ? 1.05 : 1.2, r = sw(8, .025), lift = op * .05; const fl = Math.cos(op * Math.PI), flap = () => put('flap', 0, lift - q * (.28 - .18 * fl), q, r, 1, 0, 1, Math.abs(fl) < .04 ? .04 : fl); if (fl < 0) flap(); if (op > .5) put('slip', 0, lift - q * (.06 + .36 * seg(p, .815, .85)), q * .98, r); put('note', 0, lift, q, r); if (fl >= 0) flap(); const cr = seg(op, 0, .4); for (const s of [-1, 1]) if (cr < 1 || s) put('wax', s * cr * .16, q * .06 + cr * cr * .5 + lift, q * .22, s * cr * 1.4, 1, cr * .1, (1 - cr) * (s < 0 && cr === 0 ? 0 : 1)); Y0 = keepY; aAll = 1;
  }
  // moths, because there is a lamp
  if (dim < 1 && !K.still) for (let i = 0; i < 2; i++) { const a = t * (.55 + i * .2) + i * 3, r = (.16 + .07 * Math.sin(t * .7 + i * 2)) * Math.min(W, H); quad(C.moth, Lx + Math.cos(a) * r * 1.5, Ly + Math.sin(a * 1.3) * r, U * .13 * (.25 + .75 * Math.abs(Math.sin(t * 11 + i))), U * .13, a + 1.6, .22 + .1 * Math.sin(a), .75 * (1 - dim) * clamp(lit * 2 - 1)); }
  const fy = H * .962; quad(C.fill, W / 2, (fy + H) / 2 + 2, W * 1.1, H - fy + 4, 0, 0, 1); flush();

  // shine the lamp through it
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.bindTexture(gl.TEXTURE_2D, shade); gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, linen);
  const u = lampP.u, fl = K.still ? 1 : 1 + Math.sin(t * 9) * .008 + Math.sin(t * 23) * .006 + Math.sin(t * 3.1) * .014; for (let i = 0; i < 4; i++) for (let c = 0; c < 3; c++) cols[i * 3 + c] = mix(mix(DAY[i][c], EVE[i][c], warm), NIGHT[i][c], dim) / 255 * fl;
  gl.useProgram(lampP.p); gl.uniform1i(u.T, 0); gl.uniform1i(u.W, 1); gl.uniform2f(u.R, W, H); gl.uniform2f(u.L, Lx, Ly); gl.uniform3fv(u['C[0]'], cols); gl.uniform1f(u.t, t); gl.uniform1f(u.on, clamp(day.on, 0, 1.1)); gl.uniform1f(u.gust, gust); gl.uniform1f(u.D, D); gl.uniform3f(u.G, W * mid, gy - .95 * U, glow * .75); gl.uniform3f(u.B, Bx, By, dim * (.3 + op * .85) * fl); gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// ---------------------------------------------------------------- sound, off until asked for: small bronze keys and one gong
const btn = $('#sound'); let ac, out; const strike = (f, g = .2, len = 2.2, parts = [[1, 1], [2.76, .35], [5.4, .14]]) => { if (!ac || ac.state !== 'running') return; const n = ac.currentTime; for (const [m, v] of parts) { const o = ac.createOscillator(), a = ac.createGain(); o.frequency.value = f * m; a.gain.setValueAtTime(0, n); a.gain.linearRampToValueAtTime(g * v, n + .006); a.gain.exponentialRampToValueAtTime(.0001, n + len / Math.sqrt(m)); o.connect(a).connect(out); o.start(n); o.stop(n + len); } };
const gong = () => strike(65, .5, 7, [[1, 1], [1.013, .7], [1.52, .45], [2.38, .3], [3.1, .12]]), scale = [293, 312, 349, 415, 440, 466, 587], cues = [[.165, () => strike(147, .3, 4)], [.25, () => { strike(900, .16, .09); strike(1240, .12, .07); }], ...[0, 1, 2, 3].flatMap(i => [0, 1, 2].map(j => [.337 + i * .055 + j * .009, () => strike(scale[(i + j * 2) % 7] * (j === 2 ? 2 : 1), .2)])), ...Array.from({ length: 9 }, (_, i) => [.615 + i * .011, () => strike(scale[(i * 3) % 7], .1, 1.4)]), [.797, gong], ...Array.from({ length: 10 }, (_, i) => [.916 + i * .0055, () => strike(scale[i % 7] * (i > 6 ? 2 : 1), .15)])];
btn.onclick = () => { if (!ac) { ac = new AudioContext(); out = ac.createDynamicsCompressor(); const v = ac.createGain(); v.gain.value = .5; out.connect(v).connect(ac.destination); } const on = btn.getAttribute('aria-pressed') !== 'true'; btn.setAttribute('aria-pressed', on); btn.textContent = on ? 'Sound on' : 'Sound off'; on ? ac.resume().then(gong) : ac.suspend(); };

// ---------------------------------------------------------------- one loop: scroll moves a spring, the spring moves the play
const beats = [...document.querySelectorAll('.beat')].map(el => ({ el, a: +el.dataset.a, b: +el.dataset.b, o: -1 })), counter = $('[data-steps]'); let q = -1, v = 0, last = 0, reach = 1, count = '', slow = 0, avg = 16, tuned = 0, before = 0;
const size = () => { reach = track.offsetHeight - innerHeight; resize(); }; new ResizeObserver(size).observe(stage); size(); upload();
document.fonts.load('700 100px "Grenze Gotisch"', 'Andromalius').catch(() => {}).then(() => { cutLetters(); upload(); measure(); document.body.classList.add('cut'); });
const frame = now => {
  requestAnimationFrame(frame); const gap = now - last || 16; last = now; const dt = Math.min(50, gap); if (scrollY > reach + innerHeight) return;
  const goal = clamp(scrollY / reach), was = q; if (q < 0 || K.still) { q = goal; v = 0; } else for (let i = 0, n = Math.ceil(dt / 8), h = dt / n / 1000; i < n; i++) { v += ((goal - q) * 170 - v * 26) * h; q += v * h; } q = clamp(q);
  for (const b of beats) { const i = b.a <= 0 ? 1 : seg(q, b.a, b.a + .03), e = b.b >= 1 ? 1 : 1 - seg(q, b.b - .025, b.b), o = Math.round(i * e * 500) / 500; if (o === b.o) continue; b.o = o; const s = b.el.style; s.opacity = o; s.transform = `translate3d(0,${((1 - i) * 34 - (1 - e) * 34).toFixed(1)}px,0)`; s.visibility = o ? 'visible' : 'hidden'; }
  const n = Math.round(K.steps(q)) * 25 + '%'; if (n !== count) counter.textContent = count = n;
  if (ac && was >= 0) for (const [c, f] of cues) if (was < c && q >= c && q - was < .05) f();
  draw(q, K.still ? 0 : now / 1000, dt, v);
  // if this device cannot keep up, draw fewer pixels; if that does not help, the limit is elsewhere, so put them back
  if (gap < 200) avg += (gap - avg) * .05; if (++slow > 150 && !document.hidden) { slow = 0; if (before && avg > before * .88) { res = Math.min(1, res / .8); tuned = 9; before = 0; resize(); } else if (avg > 21 && tuned < 3 && res > .55) { before = avg; tuned++; res *= .8; resize(); } else before = 0; }
};
requestAnimationFrame(frame); window.SHADOW = { draw, get res() { return res; }, gl };
}
}
