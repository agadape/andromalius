// S55: a wallet that has never been used does everything through the live site, by pressing its buttons. Public BSC testnet.
// node s55_live_stranger.mjs <picture folder> [token to continue with]
// The wallet below stands in for MetaMask: it signs whatever the page asks and prints it. The page itself is the published one, unchanged.
import { spawn } from 'node:child_process'; import { readFileSync, appendFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const web = new URL('../andromalius/web/', import.meta.url), req = createRequire(new URL('package.json', web)), get = m => import(pathToFileURL(req.resolve(m)).href);
const { createPublicClient, createWalletClient, http, parseEther, formatEther } = await get('viem'), { privateKeyToAccount, generatePrivateKey } = await get('viem/accounts'), { bscTestnet } = await get('viem/chains');
const [out, old] = process.argv.slice(2), SITE = 'https://andromalius.vercel.app/', ENV = new URL('.env', import.meta.url), nap = ms => new Promise(r => setTimeout(r, ms)), t0 = Date.now(), log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s`, ...a);
mkdirSync(out, { recursive: true });
const key = n => readFileSync(ENV, 'utf8').match(new RegExp(`^${n}=(.+)$`, 'm'))?.[1].trim(), transport = http('https://bsc-testnet-rpc.publicnode.com', { retryCount: 4 }), pub = createPublicClient({ chain: bscTestnet, transport });
if (!key('STRANGER_KEY')) appendFileSync(ENV, `\nSTRANGER_KEY=${generatePrivateKey()}\n`);
const who = privateKeyToAccount(key('STRANGER_KEY')), mine = createWalletClient({ account: who, chain: bscTestnet, transport });
log('wallet', who.address, 'transactions so far', await pub.getTransactionCount({ address: who.address }));
if (await pub.getBalance({ address: who.address }) === 0n) {
  const from = createWalletClient({ account: privateKeyToAccount(key('TEST_PRIVATE_KEY')), chain: bscTestnet, transport }), hash = await from.sendTransaction({ to: who.address, value: parseEther('0.02') });
  await pub.waitForTransactionReceipt({ hash }); log('funded with 0.02 tBNB', hash);
}
const start = await pub.getBalance({ address: who.address }), port = 9450;
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${out}/edge${Date.now()}`, '--window-size=1440,900', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--disable-sync', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
try {
  let page; for (let i = 0; i < 40 && !page; i++) { await nap(250); page = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(l => l.find(x => x.type === 'page')).catch(() => null); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; }); let id = 0, n = 0; const wants = new Map(), errors = [];
  const send = (method, params = {}) => new Promise(r => { wants.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async t => { const r = await send('Runtime.evaluate', { expression: `(async()=>{const $=s=>document.querySelector(s);${t}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description); return r.result?.value; };
  const answer = async ({ method, params }) => {
    if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [who.address];
    if (method === 'eth_chainId') return '0x61'; if (method === 'wallet_switchEthereumChain') return null;
    if (method === 'eth_sendTransaction') { const t = params[0], hash = await mine.sendTransaction({ to: t.to, data: t.data, value: BigInt(t.value ?? 0), gas: t.gas ? BigInt(t.gas) : undefined }); log('  signed', hash, t.value && BigInt(t.value) ? formatEther(BigInt(t.value)) + ' tBNB' : ''); return hash; }
    if (/sign/i.test(method)) log('  asked to', method); return pub.request({ method, params });
  };
  ws.onmessage = async e => {
    const m = JSON.parse(e.data); if (m.id) { wants.get(m.id)?.(m.result ?? m.error); wants.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
    if (m.method === 'Runtime.bindingCalled') { const q = JSON.parse(m.params.payload); let a; try { a = { ok: await answer(q) ?? null }; } catch (x) { a = { no: x.shortMessage ?? x.message }; log('  wallet error', a.no); } js(`window.__got(${q.n},${JSON.stringify(a)})`).catch(() => {}); }
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Runtime.addBinding', { name: '__ask' });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `{let n=0;const w=new Map();window.__got=(i,a)=>{const[y,x]=w.get(i);w.delete(i);'no'in a?x(new Error(a.no)):y(a.ok)};window.ethereum={isTest:true,on(){},removeListener(){},request:q=>new Promise((y,x)=>{w.set(++n,[y,x]);__ask(JSON.stringify({n,method:q.method,params:q.params}))})}}` });
  const shot = async name => { const p = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); writeFileSync(`${out}/${String(++n).padStart(2, '0')}-${name}.jpg`, Buffer.from(p.data, 'base64')); };
  const says = () => js(`return ($('#head')?.innerText+' | '+$('#act')?.innerText+' | '+[...document.querySelectorAll('[role=status],[aria-live]')].map(e=>e.innerText).join(' ')).replace(/\\s+/g,' ')`);
  const until = async (what, test, seconds) => { for (const end = Date.now() + seconds * 1000; Date.now() < end; await nap(1500)) if (await js(`return !!(${test})`)) return log(what); await shot('stuck'); throw Error(`waited ${seconds}s for: ${what}. The page says: ${await says()}`); };
  const press = async s => { await until(`press ${s}`, `$(${JSON.stringify(s)})&&!$(${JSON.stringify(s)}).disabled`, 60); await js(`$(${JSON.stringify(s)}).click()`); };
  const type = (s, v) => js(`const e=$(${JSON.stringify(s)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}))`);
  let token = old;
  if (!token) {
    await send('Page.navigate', { url: SITE + '#launch' }); await nap(5000);
    await press('#make button'); await until('connected', `/Launch it/.test($('#make button').innerText)`, 20);
    await type('#mk-name', 'Stray Serpent'); await type('#mk-symbol', 'STRAY'); await js(`$('#make input[value=quick]').click()`); await shot('launch'); await press('#make button');
    await until('launched', `/^#0x[0-9a-fA-F]{40}$/.test(location.hash)`, 120); token = (await js('return location.hash')).slice(1); log('TOKEN', token);
  } else { await send('Page.navigate', { url: SITE + '#' + token }); await nap(6000); await press('#act [data-do=connect]'); }
  await until('token page ready', `$('#pay')||$('#ballot')||$('#act [data-do=again]')`, 40); await shot('token');
  if (await js(`return !$('#act [data-do=again]')`)) {
    if (await js(`return !$('#ballot')`)) { await type('#pay', '0.008'); await press('#buy button'); await until('bought', `$('#ballot')`, 90); await shot('bought'); }
    await js(`$('#ballot input[value=object]').click()`); await press('#ballot [data-do=all]'); await nap(800); await shot('ballot'); await press('#ballot button.wide'); await until('ballot sealed', `$('#act [data-do=again]')`, 150); await shot('sealed');
  }
  await press('#t-creator'); log('creator tab:', await js(`return $('#act').innerText.replace(/\\s+/g,' ').slice(0,300)`));
  if (await js(`return !!$('#act [data-do=bring]')`)) { await press('#act [data-do=bring]'); await until('royalty brought in', `!$('#act [data-do=bring]')`, 90); }
  await until('first step open', `$('#act [data-do=request]')`, 260); await shot('can-ask'); await press('#act [data-do=request]');
  await until('asked', `!$('#act [data-do=request]')`, 90); await shot('asked');
  await until('ballots due', `$('#act [data-do=count]')`, 300); await press('#act [data-do=count]');
  await until('settled', `!$('#act [data-do=count]')&&!/Asking Zama|Counting|Posting|Applying|Confirm|Waiting/.test($('#act').innerText+[...document.querySelectorAll('[role=status],[aria-live]')].map(e=>e.innerText).join(' '))`, 240); await nap(4000); await shot('verdict'); log('end:', await says());
  await js(`location.hash='mine'`); await nap(9000); await shot('mine'); log('your ballots:', await js(`return document.querySelector('#panel').innerText.replace(/\\s+/g,' ').slice(0,700)`));
  log('spent', formatEther(start - await pub.getBalance({ address: who.address })), 'tBNB in', await pub.getTransactionCount({ address: who.address }), 'transactions'); log('browser errors', errors.length, errors.slice(0, 5));
} finally { edge.kill(); }
