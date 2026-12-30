// npm run test:fork: the real site against a private copy of BSC testnet on this computer. Nothing reaches the public network.
// Five play wallets with 10 play BNB each. Open http://localhost:5224/?wallet=1 up to 5. Needs Foundry (anvil) and `forge build` in ../contracts.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createServer } from 'vite';
import { createPublicClient, createTestClient, createWalletClient, http, parseAbi, parseEther } from 'viem';
import { mnemonicToAccount, privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';
import * as config from '../src/config.js';
import base from '../vite.config.js';
import { walletPlugin } from './wallet-plugin.js';
import { give } from '../api/_purse.js';

const PORT = 8548, url = `http://127.0.0.1:${PORT}`, chain = bscTestnet, transport = http(url, { timeout: 90000 });
const anvil = spawn('anvil', ['--fork-url', config.RPC[0], '--chain-id', '97', '--port', String(PORT), '--retries', '8', '--silent'], { stdio: 'inherit' });
const stop = () => anvil.kill(); process.on('exit', stop); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit());
anvil.on('exit', c => { console.error('the local copy stopped', c); process.exit(1); });
const pub = createPublicClient({ chain, transport, pollingInterval: 500 }), dev = createTestClient({ mode: 'anvil', chain, transport });
for (let i = 0; ; i++) try { if (await pub.getChainId() === 97) break; } catch (e) { if (i > 40) throw e; await new Promise(r => setTimeout(r, 500)); }

const accounts = [0, 1, 2, 3, 4].map(i => mnemonicToAccount('test test test test test test test test test test test junk', { addressIndex: i })); // the well-known public test phrase
for (const a of accounts) { await dev.setBalance({ address: a.address, value: parseEther('10') }); await dev.setCode({ address: a.address, bytecode: '0x' }); }
const abi = parseAbi(['function owner() view returns (address)', 'function setSigner(address)', 'function transfer(address,uint256) returns (bool)']), as = createWalletClient({ chain, transport });
const owner = await pub.readContract({ address: config.CORE, abi, functionName: 'owner' }); await dev.impersonateAccount({ address: owner }); await dev.setBalance({ address: owner, value: parseEther('10') });
const done = async hash => { let r; for (let i = 0; !r; i++) try { r = await pub.getTransactionReceipt({ hash }); } catch (e) { if (i > 90) throw e; await new Promise(ok => setTimeout(ok, i < 10 ? 100 : 1000)); } // the connection may drop for a moment
  if (r.status !== 'success') throw new Error('setup failed'); return r; };
await done(await as.writeContract({ account: owner, address: config.CORE, abi, functionName: 'setSigner', args: [privateKeyToAccount(config.OPEN_APPROVER).address] }));
const out = JSON.parse(fs.readFileSync('../contracts/out/TheHandout.sol/TheHandout.json')), handout = (await done(await createWalletClient({ account: accounts[4], chain, transport }).deployContract({ abi: out.abi, bytecode: out.bytecode.object }))).contractAddress;
for (const t of [config.DEMO, config.QUICK]) await done(await as.writeContract({ account: owner, address: t, abi, functionName: 'transfer', args: [handout, 2_000_000_000n * 10n ** 18n] }));

const local = { name: 'local-copy', enforce: 'pre', transform: (code, id) => id.replaceAll('\\', '/').endsWith('/src/config.js') ? code.replace(/export const RPC = .*/, `export const RPC = ['${url}'];`).replace(/export const HANDOUT = '.*?'/, `export const HANDOUT = '${handout}'`).replace(/export const PULSE_COIL = '.*?'/, `export const PULSE_COIL = '${pulse}'`) : null };
// The vault that needs trading is not on testnet yet, so this copy gets it here, with three tokens to look at: one that is traded, one that is getting quiet and one where trading stopped.
const art = n => JSON.parse(fs.readFileSync(`../contracts/out/${n}.sol/${n}.json`)), maker = createWalletClient({ account: accounts[3], chain, transport }), deploy = async (n, args) => (await done(await maker.deployContract({ abi: art(n).abi, bytecode: art(n).bytecode.object, args }))).contractAddress;
const pulse = await deploy('TheCoil', [await deploy('TheSeal', []), config.WBNB, accounts[3].address, 60n, 60n]);
// The copy fetches what it does not know one by one, and all 256 vaults would take minutes. So only here the list looks at the 12 newest.
const NEWEST = 'length: made - 1 }', newest = { name: 'newest-vaults', enforce: 'pre', transform: (code, id) => { if (!id.replaceAll('\\', '/').endsWith('/src/chain.js')) return null; if (!code.includes(NEWEST)) throw new Error('the list changed, look at test/fork.mjs'); if (!code.includes('timeout: 15000')) throw new Error('the waiting time changed, look at test/fork.mjs'); return code.replace(NEWEST, 'length: Math.min(made - 1, 12) }').replace('timeout: 15000', 'timeout: 90000'); } }; // the copy is slow, so it also gets more time to answer
// The same gift code as on the real site, paid from a play wallet. Network fees are ten times higher on this copy than on testnet, so the gift is too.
const gifts = { name: 'gifts', configureServer: s => { s.middlewares.use('/api/guest', async (req, res) => { let b = ''; for await (const c of req) b += c; const [status, body] = await give({ address: JSON.parse(b).address, ip: 'local', account: accounts[2], rpc: url }); if (status === 200) { const { address } = JSON.parse(b); await pub.waitForTransactionReceipt({ hash: body.hash }); await dev.setBalance({ address, value: parseEther('0.01') }); } res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); }); } };
const server = await createServer({ ...base, configFile: false, cacheDir: 'node_modules/.vite-fork', server: { ...base.server, port: 5224, strictPort: true, host: '127.0.0.1' }, plugins: [local, newest, gifts, walletPlugin(accounts, url, true)] });
await server.listen();
// The first launch has to fetch everything it touches from the public network, so one is tried ahead of time.
await pub.request({ method: 'eth_blockNumber' }); { const { launchArgs } = await server.ssrLoadModule('/src/launch.js'); const { encodePacked, keccak256 } = await import('viem'), creator = accounts[4].address, args = launchArgs({ name: 'Warm up', symbol: 'WARM', pace: 'quick', creator, now: Number((await pub.getBlock()).timestamp), id: BigInt(Date.now()) }), raw = keccak256(encodePacked(['string', 'uint256', 'address', 'bytes32'], ['createOpenFourToken', 97n, creator, keccak256(args)]));
  await pub.simulateContract({ account: creator, address: config.CORE, abi: parseAbi(['function createToken(bytes, bytes) payable returns (address)']), functionName: 'createToken', args: [args, await privateKeyToAccount(config.OPEN_APPROVER).signMessage({ message: { raw } })] }).catch(e => console.error('warm-up', e.shortMessage)); }
{ const { launchArgs, PACES } = await server.ssrLoadModule('/src/launch.js'), { closeStep } = await import('../src/pulse.js'), { encodePacked, keccak256, parseEventLogs } = await import('viem'); PACES.hour = { step: 3600, vote: 60, absent: 60 * 86400 };
  const coilAbi = art('TheCoil').abi, x = parseAbi(['function createToken(bytes, bytes) payable returns (address)', 'function buyByBudget(address,uint256,uint256,uint256,bytes) payable', 'function dispatchTax()', 'function founder() view returns (address)', 'function clonedVault() view returns (address)',
    'event TokenCreated(uint256 requestId, uint256 indexed presetId, address indexed creator, address indexed token, string name, string symbol, uint256 maxSupply, uint256 saleAmount, uint256 raiseAmount, uint256 initialPrice, address quoteAsset, address vault, address curveModule, address tradeModule, address migrateModule, address customData, address tokenModule, string tokenMetaUri, uint256 flags, bytes encodedTags)']);
  const creator = accounts[4], rd = (address, functionName) => pub.readContract({ address, abi: x, functionName }), tx = async (account, address, functionName, args = [], value = 0n) => done(await as.writeContract({ account, address, abi: x, functionName, args, value, gas: 8_000_000n })), all = {};
  for (const [name, symbol] of [['Lively Serpent', 'LIVE'], ['Fading Serpent', 'FADE'], ['Still Serpent', 'STILL']]) {
    const args = launchArgs({ name, symbol, pace: 'hour', creator: creator.address, now: Number((await pub.getBlock()).timestamp), id: BigInt(Date.now()) }), raw = keccak256(encodePacked(['string', 'uint256', 'address', 'bytes32'], ['createOpenFourToken', 97n, creator.address, keccak256(args)]));
    const r = await tx(creator, config.CORE, 'createToken', [args, await privateKeyToAccount(config.OPEN_APPROVER).signMessage({ message: { raw } })]), token = parseEventLogs({ abi: x, logs: r.logs, eventName: 'TokenCreated' })[0].args.token; all[symbol] = { token, coil: await rd(await rd(token, 'founder'), 'clonedVault') };
  }
  const trade = async (s, much) => { await tx(accounts[0], config.CORE, 'buyByBudget', [all[s].token, parseEther(much), 0n, 0n, '0x'], parseEther(much)); await tx(accounts[0], all[s].token, 'dispatchTax'); }, state = s => pub.readContract({ address: all[s].coil, abi: coilAbi, functionName: 'status' });
  const hour = async () => { // the rule in src/pulse.js has to say exactly what the contract then does
    const before = {}; for (const s in all) before[s] = await state(s); await dev.increaseTime({ seconds: 3600 }); await dev.mine({ blocks: 1 });
    for (const s in all) { const b = before[s], a = await state(s), c = closeStep({ held: b.held, royalty: b.stepRoyalty, tax: b.stepTax, quiet: b.quiet }); if (a.held !== c.held || a.quiet !== c.quiet || a.forHolders - b.forHolders !== c.lost) throw new Error(`the page and the contract disagree about ${s}`); } };
  await trade('STILL', '0.004'); await hour(); await trade('FADE', '0.004'); await hour(); await hour(); await trade('LIVE', '0.003'); await hour(); await trade('LIVE', '0.002'); await hour(); await trade('LIVE', '0.001'); await trade('FADE', '0.00005');
  console.log('page and contract agree on 15 steps'); for (const s in all) console.log(s.padEnd(6), `http://localhost:5224/#${all[s].token}`); }
{ const t = Date.now(); console.log('list:', (await (await server.ssrLoadModule('/src/chain.js')).held()).tokens.length, 'held tokens in', Date.now() - t, 'ms'); }
await dev.setAutomine(false); await dev.setIntervalMining({ interval: 2 }); // blocks came at once so far, to finish sooner
console.log(`ready: http://localhost:5224/?wallet=1  handout ${handout}`);
