// S57: a phone without any wallet makes a guest wallet on the page and seals a ballot. Only taps, nothing is signed here.
// node s57_guest.mjs <picture folder> <site> <token>
import { spawn } from 'node:child_process'; import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
const [out, SITE, token] = process.argv.slice(2), nap = ms => new Promise(r => setTimeout(r, ms)), port = 9460 + Math.floor(Math.random() * 30), t0 = Date.now(), log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s`, ...a), dir = `${out}/edge${port}`;
mkdirSync(out, { recursive: true });
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--disable-extensions', '--disable-sync', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
try {
  let page; for (let i = 0; i < 40 && !page; i++) { await nap(250); page = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(l => l.find(x => x.type === 'page')).catch(() => null); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; }); let id = 0, n = 0, taps = 0; const wants = new Map(), errors = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { wants.get(m.id)?.(m.result ?? m.error); wants.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`); };
  const send = (method, params = {}) => new Promise(r => { wants.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async t => { const r = await send('Runtime.evaluate', { expression: `(async()=>{const $=s=>document.querySelector(s);${t}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description); return r.result?.value; };
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
  const shot = async name => { const p = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); writeFileSync(`${out}/${++n}-${name}.jpg`, Buffer.from(p.data, 'base64')); };
  const says = () => js(`return ($('#head').innerText+' | '+$('#act').innerText+' | '+$('#say').innerText).replace(/\\s+/g,' ')`);
  const until = async (what, test, seconds) => { for (const end = Date.now() + seconds * 1000; Date.now() < end; await nap(500)) if (await js(`return !!(${test})`)) return log(what); await shot('stuck'); throw Error(`waited ${seconds}s for: ${what}. The page says: ${await says()} ${errors}`); };
  const tap = async s => { // a real tap in the middle of the button, so anything lying on top of it would be found
    await until(`tap ${s}`, `$(${JSON.stringify(s)})&&!$(${JSON.stringify(s)}).disabled`, 60);
    const [x, y, hit] = await js(`const e=$(${JSON.stringify(s)});e.scrollIntoView({block:'center',behavior:'instant'});await new Promise(r=>setTimeout(r,500));const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,h=document.elementFromPoint(x,y);return [x,y,h===e||e.contains(h)||h?.contains(e)]`);
    if (!hit) { await shot('covered'); throw Error(`something covers ${s}`); } taps++;
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  };
  await send('Page.navigate', { url: `${SITE}#${token}` }); await until('token page', `$('#act [data-do=connect]')`, 60);
  await shot('page'); await tap(process.env.FROM ?? '#act [data-do=connect]'); await until('dialog', `$('#none').open`, 5); await shot('dialog');
  await tap('#none [data-guest]'); await until('guest wallet has free tokens and a form', `$('#ballot')&&$('#amt').value&&!$('#ballot button.wide').disabled`, 90); await shot('ready'); log(await says());
  await tap('#ballot label:nth-of-type(2)'); await tap('#ballot button.wide'); await until('ballot sealed', `$('#act [data-do=again]')`, 150); await shot('sealed'); log(await says());
  await tap('#wallet'); await nap(1500); await shot('menu'); log('menu:', await js(`return $('#purse').innerText.replace(/\\s+/g,' ')`));
  await send('Page.reload'); await nap(1500); await until('back after a reload', `$('#act [data-do=connect]')`, 60); await tap('#act [data-do=connect]'); await until('dialog', `$('#none').open`, 5); log(await js(`return $('#none [data-guest]').innerText`)); await tap('#none [data-guest]'); await until('same ballot is still there', `$('#act [data-do=again]')`, 40);
  log('taps', taps, 'errors', errors.length, errors.slice(0, 4), 'wide', await js('return document.documentElement.scrollWidth'));
} finally { edge.kill(); await nap(800); try { rmSync(dir, { recursive: true, force: true }); } catch { /* Edge still holds a file */ } }
