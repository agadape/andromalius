// Is the code on BSC testnet the code in this folder?   npm run check   or   npm run check -- 0xTokenAddress
// Builds the contracts here and compares them, byte by byte, with what the chain answers. Only reads: no wallet, no key.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), CONFIG = readFileSync(join(HERE, '../web/src/config.js'), 'utf8');
const site = name => { const m = CONFIG.match(new RegExp(`export const ${name} = \\[?'(0x[0-9a-fA-F]{40}|0x[0-9a-f]{64})'`)); if (!m) throw new Error(`${name} is not in web/src/config.js`); return m[1].toLowerCase(); };
const NODES = process.env.RPC ? [process.env.RPC] : ['https://bsc-testnet-rpc.publicnode.com', 'https://data-seed-prebsc-1-s1.bnbchain.org:8545'];
const link = a => `https://testnet.bscscan.com/address/${a}`;

async function ask(method, params) {
  let last;
  for (let turn = 0; turn < 2; turn++) for (const url of NODES) try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(10_000) }), j = await r.json();
    if (j.error?.code === 3 || /revert/i.test(j.error?.message ?? '')) return null; // the contract refused, so another node will not help
    if (j.error || typeof j.result !== 'string') throw new Error(j.error?.message ?? `status ${r.status}`);
    return j.result;
  } catch (e) { last = e; }
  throw new Error(`BSC testnet did not answer (${last.message}). Nothing is proven either way, please try again.`);
}
const codeAt = async a => (await ask('eth_getCode', [a, 'latest'])).slice(2).toLowerCase();
const addressFrom = async (to, call) => { const r = await ask('eth_call', [{ to, data: call }, 'latest']); return r?.length === 66 && /^0x0{24}/.test(r) ? `0x${r.slice(26).toLowerCase()}` : null; };

let wrong = 0;
const say = (ok, text) => { if (!ok) wrong++; console.log(`${ok ? '  same ' : '  WRONG'}  ${text}`); return ok; };

/** Compares one contract. Values set at deployment are cut out of both sides and handed back, in the order the source declares them. */
async function compare(name, address) {
  const built = JSON.parse(readFileSync(join(HERE, `out/${name}.sol/${name}.json`), 'utf8')).deployedBytecode, mine = built.object.slice(2).toLowerCase(), live = await codeAt(address);
  if (live.length !== mine.length) return say(false, `${name}: ${live.length / 2} bytes on testnet, ${mine.length / 2} built here. ${link(address)}`), [];
  let a = mine, b = live, agree = true; const values = [];
  for (const [, spots] of Object.entries(built.immutableReferences ?? {}).sort((x, y) => x[0] - y[0])) {
    const found = new Set(spots.map(s => live.slice(s.start * 2, (s.start + s.length) * 2))); agree &&= found.size === 1; values.push([...found][0]);
    for (const s of spots) { const cut = t => t.slice(0, s.start * 2) + '0'.repeat(s.length * 2) + t.slice((s.start + s.length) * 2); a = cut(a); b = cut(b); }
  }
  // The compiler ends every contract with a note about how it was built. It never runs, and it differs on every computer because it holds the name of the folder.
  const note = (parseInt(mine.slice(-4), 16) + 2) * 2, runs = agree && a.slice(0, -note) === b.slice(0, -note);
  say(runs, `${name}: ${!runs ? 'the code is different' : a === b ? `all ${mine.length / 2} bytes` : `all ${(mine.length - note) / 2} bytes that run`}. ${link(address)}`);
  return runs ? values : [];
}
const BEACON = '0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50'; // where a contract of this kind keeps the address of its code
const hash = code => execFileSync('cast', ['keccak', `0x${code}`], { encoding: 'utf8' }).trim();
const copyOf = a => `363d3d373d3d3d363d73${a.slice(2)}5af43d82803e903d91602b57fd5bf3`; // the standard minimal copy, it can only pass calls on

try {
  const only = process.argv[2]?.toLowerCase();
  if (only && !/^0x[0-9a-f]{40}$/.test(only)) throw new Error('That is not a token address. Example: npm run check -- 0xb6355697dCF5A3B1f7eDF66880D80418e3904Cc6');
  console.log('Building the contracts in this folder. The first time takes a minute.');
  try { execFileSync('forge', ['build', '--skip', 'test', '--skip', 'script'], { cwd: HERE, stdio: ['ignore', 'ignore', 'pipe'] }); }
  catch (e) { throw new Error(e.code === 'ENOENT' ? 'Foundry is missing, see https://getfoundry.sh' : `The build failed. Did "bash setup.sh" run?\n${e.stderr}`); }
  if (parseInt(await ask('eth_chainId', []), 16) !== 97) throw new Error('That node is not BSC testnet.');

  console.log('\nThe contracts the website trusts');
  const coil = site('PULSE_COIL'), before = site('COIL_TEMPLATE'), values = await compare('TheCoil', coil);
  let seal;
  if (values.length === 5) {
    const [sealWord, wbnb, vote, drip, author] = values, addr = w => `0x${w.slice(24)}`; seal = addr(sealWord);
    await compare('TheSeal', seal);
    say(addr(wbnb) === site('WBNB'), `TheCoil was set up with WBNB ${addr(wbnb)}`);
    console.log(`         and with: shortest count ${BigInt(`0x${vote}`)} s, time between shared parts ${BigInt(`0x${drip}`)} s, author ${addr(author)}`);
  }
  await compare('TheHandout', site('HANDOUT'));

  console.log('\nThe tokens');
  if (!seal) console.log('  skipped, because the contracts above are not the ones in this folder');
  else for (const [name, token] of only ? [['Your token', only]] : [['Ember Serpent', site('DEMO')], ['Ash Serpent', site('ASH')], ...[['Silver Serpent', 'SILVER'], ['Quick Serpent', 'QUICK'], ['Silent Serpent', 'SILENT'], ['Stubborn Serpent', 'STUBBORN']].map(([n, k]) => [n, site(k)])]) {
    // A token can say anything about itself, so its own code and that of the part which passes the royalty on have to be the known ones first.
    if (await codeAt(token) !== copyOf(site('TOKEN_TEMPLATES'))) { say(false, `${name}: not a token of the OpenFour copy that the website uses. ${link(token)}`); continue; }
    const vault = await addressFrom(token, '0x4d853ee5'); // founder(), who gets the royalty
    const pass = vault && await codeAt(vault), known = pass && hash(pass) === site('FORWARD_CODE') && (await ask('eth_getStorageAt', [vault, BEACON, 'latest'])).toLowerCase().endsWith(site('FORWARD_BEACON').slice(2));
    const held = known && await addressFrom(vault, '0xf3a7c7fe'); // clonedVault()
    if (!held) { say(false, `${name}: its royalty does not go to The Coil. ${link(token)}`); continue; }
    const [code, bound] = [await codeAt(held), await addressFrom(held, '0xb07d5f98')]; // taxVaultToken()
    const old = code === copyOf(before);
    if (!old && code !== copyOf(coil) || bound !== token) { say(false, `${name}: its royalty goes to another kind of vault. ${link(held)}`); continue; }
    const box = await addressFrom(held, '0x3fb27b85'); // seal()
    say(!!box && await codeAt(box) === copyOf(seal), `${name}: its vault is a copy of ${old ? 'the earlier version 2.1 (source in archive/v2.1, not compared here)' : 'TheCoil above'}, its ballot box a copy of TheSeal above. ${link(held)}`);
  }
  console.log(wrong ? `\n${wrong} did not match.` : '\nEverything matches.');
  console.log('Not checked here: what the contracts of OpenFour and Zama do. The tokens only have to use the OpenFour ones the website knows.');
  process.exitCode = wrong ? 1 : 0;
} catch (e) { console.error(`\n${e.message}`); process.exitCode = 2; }
