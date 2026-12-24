// S40: pictures of the local page in a separate headless Edge, so a hidden app window cannot freeze the animation.
// node s40_look.mjs <outdir> <width> <height> <url> name=js ...
import { spawn } from 'node:child_process'; import { writeFileSync } from 'node:fs';
const [out, W, H, url, ...shots] = process.argv.slice(2), port = 9300 + Math.floor(Math.random() * 500), wait = ms => new Promise(r => setTimeout(r, ms));
const b = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${out}/edge${port}`, '--hide-scrollbars', '--mute-audio', '--no-first-run', '--enable-unsafe-swiftshader', '--disable-extensions', '--disable-sync', 'about:blank'], { stdio: 'ignore' });
try {
  let page; for (let i = 0; i < 40 && !page; i++) { await wait(250); page = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(l => l.find(x => x.type === 'page')).catch(() => null); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; }); let id = 0; const wants = new Map(), errors = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { wants.get(m.id)?.(m.result ?? m.error); wants.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text); };
  const send = (method, params = {}) => new Promise(r => { wants.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async t => (await send('Runtime.evaluate', { expression: `(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),$=s=>document.querySelector(s),to=async(s,o=0)=>{$(s).scrollIntoView({behavior:'instant'});scrollBy({top:o,behavior:'instant'});await w(900)},at=async f=>{scrollTo({top:f*$('#how').offsetTop,behavior:'instant'});await w(3200)};${t}})()`, awaitPromise: true, returnByValue: true })).result?.value;
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 1, mobile: +W < 600 });
  await send('Page.navigate', { url }); await wait(5500);
  for (const s of shots) { const i = s.indexOf('='), n = s.slice(0, i), r = await js(s.slice(i + 1)); if (r !== undefined) console.log(n, JSON.stringify(r)); const p = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); writeFileSync(`${out}/${n}.jpg`, Buffer.from(p.data, 'base64')); }
  console.log(W, 'fps', await js(`let n=0,t=performance.now();await new Promise(r=>{const f=()=>{n++;performance.now()-t>1500?r():requestAnimationFrame(f)};requestAnimationFrame(f)});return n/1.5`), 'wide', await js('return [document.documentElement.scrollWidth,innerWidth]'), 'errors', errors); await send('Browser.close');
} finally { b.kill(); }
