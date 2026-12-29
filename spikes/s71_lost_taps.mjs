// S71. Does the ballot form survive a new ballot that arrives while somebody types or presses?
// The real page in a hidden Edge, reading a real token on BSC testnet. The arriving ballot is made up in the page. Nothing is signed or sent.
import { pathToFileURL } from 'node:url'; import { camera, nap } from './tools/cam.mjs';
const web = new URL('../andromalius/web/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replaceAll('%20', ' '); process.chdir(web);
const { createServer } = await import(pathToFileURL(web + 'node_modules/vite/dist/node/index.js')), base = (await import(pathToFileURL(web + 'vite.config.js'))).default;
const hook = { name: 'hook', enforce: 'pre', transform: (c, id) => id.replaceAll('\\', '/').endsWith('/src/app.js') ? c + `
globalThis.T = { ready: () => !!state && sure, sit: (voters, locked = 0n) => { shown = 1e9; me = '0x7Bb432c270C003aEC5028676d24Ba158Af3e75c3'; choice = null; amount = ''; again = false; state.round = null; state.voters = voters; state.counted = BigInt(voters) * state.cap; state.mine = { gas: 10n ** 18n, tokens: state.cap * 3n, locked, had: true, ballot: 0n, reward: 0n, owed: 0n }; draw(); }, more: () => { state.voters++; state.counted += state.cap; draw(); }, drop: () => { choice = null; amount = ''; draw(); }, rows: () => list?.all?.length, news: () => { const x = list.all.at(-1); x.s = { ...x.s, voters: x.s.voters + 1 }; drawList(); }, choice: () => choice, amount: () => amount };` : null };
const server = await createServer({ ...base, configFile: false, root: web, cacheDir: 'node_modules/.vite-s71', logLevel: 'error', server: { ...base.server, port: 5231, strictPort: true, host: '127.0.0.1' }, plugins: [hook] }); await server.listen();
let bad = 0; const check = (what, ok, saw = '') => { bad += !ok; console.log(ok ? 'OK  ' : 'BAD ', what, saw); };
for (const [name, W, H] of [['desktop', 1280, 720], ['phone', 390, 780]]) {
  const c = await camera({ who: name, W, H, scale: 1 }), key = t => c.send('Input.insertText', { text: t }), mouse = (type, x, y) => c.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  const spot = s => c.js(`const r=$(${JSON.stringify(s)}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`), sit = async n => { await c.js(`T.sit(${n});await w(100);const r=$('#ballot').getBoundingClientRect();scrollTo({top:scrollY+r.top-200,behavior:'instant'});await w(400)`); };
  await c.go('http://127.0.0.1:5231/#0x3446f19bD1fFEE984c789bb675B0550233e46496', 1000); await c.until('token read', 'window.T&&T.ready()', 45);
  await sit(2); { const [x, y] = await spot('#amt'); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await key('12'); await c.js('T.more();await w(60)'); await key('34'); const v = await c.js(`return [$('#amt').value,document.activeElement.id,T.amount()].join()`); check(`${name}: typing goes on while a ballot arrives`, v === '1234,amt,1234', v); }
  for (const from of [0, 2]) {
    await sit(from); const [x, y] = await spot('#act [data-do=all]'); await mouse('mousePressed', x, y); await c.js('T.more();await w(120)'); await mouse('mouseReleased', x, y); await nap(80);
    const v = await c.js('return T.amount()'); check(`${name}: a press counts when ballot ${from + 1} arrives in the middle of it`, !!v, v || 'the press was lost');
    await sit(from); const a = (await spot('#act [data-do=all]'))[1]; await c.js('T.more();await w(250)'); const b = (await spot('#act [data-do=all]'))[1]; check(`${name}: the button stays under the finger when ballot ${from + 1} arrives`, Math.abs(a - b) < 2, `moved ${Math.round(b - a)} px`);
  }
  await sit(2); { const [x, y] = await spot('#ballot label:nth-of-type(2)'); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await c.js('T.more();await w(60)'); const v = await c.js(`return [T.choice(),$('#ballot').elements.b.value].join()`); check(`${name}: the choice stays`, v === 'object,object', v); await c.js('T.drop();await w(60)'); const u = await c.js(`return $('#ballot').elements.b.value+'|'+$('#amt').value`); check(`${name}: nothing is left of it for the next wallet`, u === '|', u); }
  await sit(2); await c.js(`$('#rules details').open=true;T.more();await w(60)`); check(`${name}: rules that are being read stay open`, await c.js(`return $('#rules details').open`));
  await sit(2); await c.js(`$('#ballot').requestSubmit();await w(60)`); let v = await c.js(`return document.activeElement.name+'|'+$('#say').innerText`); check(`${name}: sealing without a choice leads to the choice`, v.startsWith('b|Choose one'), v);
  await c.js(`$('#ballot label').click();$('#ballot').requestSubmit();await w(60)`); v = await c.js(`return document.activeElement.id+'|'+$('#say').innerText`); check(`${name}: sealing without an amount leads to the amount`, v.startsWith('amt|Enter how many'), v);
  await c.js(`location.hash='check';await w(300);location.hash='held'`); await c.until('token list', 'T.rows()>3', 45);
  v = await c.js(`await w(400);const li=[...document.querySelectorAll('.toks li')],a=li.map(x=>x.outerHTML);T.news();await w(60);const now=[...document.querySelectorAll('.toks li')];return [li.length,now.length,now.filter(x=>li.includes(x)).length]`); check(`${name}: news about one token replaces only its own row`, v[0] === v[1] && v[2] === v[0] - 1, v.join());
  check(`${name}: no errors on the page`, !c.errors.length, c.errors.join(' ')); if (process.argv[2]) await c.still(`s71-${name}-${process.argv[2]}.jpg`); await c.close();
}
await server.close(); console.log(bad ? `${bad} BAD` : 'ALL OK'); process.exit(bad ? 1 : 0);
