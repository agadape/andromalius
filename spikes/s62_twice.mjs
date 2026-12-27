// S62: the most that holders can do, on public BSC testnet. Five wallets object once and never change their minds.
// Two requests are delayed by a real encrypted count. The third is paid at once and without a count. All wallets are ours.
// node s62_twice.mjs [token to continue with]     takes about 11 minutes, because the steps and windows are real time
process.loadEnvFile(new URL('./.env', import.meta.url));
import fs from 'fs'; import { createPublicClient, createWalletClient, http, parseAbi, parseEther, formatEther as f, keccak256, encodePacked, parseEventLogs, decodeErrorResult } from 'viem';
import { bscTestnet } from 'viem/chains'; import { privateKeyToAccount } from 'viem/accounts';
import { ZamaSDK } from '@zama-fhe/sdk'; import { node } from '@zama-fhe/sdk/node'; import { createConfig } from '@zama-fhe/sdk/viem'; import { bscTestnet as z } from '@zama-fhe/sdk/chains';
import { launchArgs, PACES } from '../andromalius/web/src/launch.js'; import { CORE, TOOLS, OPEN_APPROVER, WBNB } from '../andromalius/web/src/config.js';
setTimeout(() => { console.log('HARD STOP'); process.exit(2); }, 1500000);
const rpc = 'https://bsc-testnet-rpc.publicnode.com', t = http(rpc, { timeout: 25000, retryCount: 5 }), pub = createPublicClient({ chain: bscTestnet, transport: t, pollingInterval: 800 }); if (await pub.getChainId() !== 97) throw new Error('not testnet');
const acc = n => privateKeyToAccount(process.env[n].startsWith('0x') ? process.env[n] : '0x' + process.env[n]), creator = acc('STRANGER_KEY'), H = ['TEST_PRIVATE_KEY', 'VOTER2_KEY', 'VOTER3_KEY', 'VOTER4_KEY', 'VOTER5_KEY'].map(acc);
const spare = http('https://data-seed-prebsc-1-s1.bnbchain.org:8545', { timeout: 25000, retryCount: 2 }), as = (account, transport = t) => createWalletClient({ account, chain: bscTestnet, transport }), load = n => JSON.parse(fs.readFileSync(new URL(`../andromalius/contracts/out/${n}.sol/${n}.json`, import.meta.url))).abi, S = load('TheSeal'), K = load('TheCoil');
const A = parseAbi(['function createToken(bytes, bytes) payable returns (address)', 'event TokenCreated(uint256 requestId, uint256 indexed presetId, address indexed creator, address indexed token, string name, string symbol, uint256 maxSupply, uint256 saleAmount, uint256 raiseAmount, uint256 initialPrice, address quoteAsset, address vault, address curveModule, address tradeModule, address migrateModule, address customData, address tokenModule, string tokenMetaUri, uint256 flags, bytes encodedTags)',
  'function buyByBudget(address,uint256,uint256,uint256,bytes) payable', 'function founder() view returns (address)', 'function clonedVault() view returns (address)', 'function balanceOf(address) view returns (uint256)', 'function transfer(address,uint256) returns (bool)', 'function approve(address,uint256) returns (bool)', 'function dispatchTax()', 'function claimableFee(address) view returns (uint256)', 'function claimFee(address[])']);
const t0 = Date.now(), log = (...a) => console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s`, ...a), sleep = ms => new Promise(r => setTimeout(r, ms));
const rd = (address, abi, functionName, args = []) => pub.readContract({ address, abi, functionName, args }), now = async () => (await pub.getBlock()).timestamp;
const tx = async (who, what, address, abi, functionName, args = [], value = 0n) => {
  for (let k = 0; ; k++) try { await pub.simulateContract({ account: who, address, abi, functionName, args, value }); break; } catch (e) { if (k > 4) throw e; await sleep(1500); } // public nodes can lag a block behind
  const go = n => as(who, n).writeContract({ address, abi, functionName, args, value }), hash = await go(spare).catch(e => { if (!/txpool is full|HTTP request failed|took too long/i.test(e.message)) throw e; return go(t); }), r = await pub.waitForTransactionReceipt({ hash }); log(r.status === 'success' ? 'OK  ' : 'FAIL', what, hash); if (r.status !== 'success') throw new Error(what); return r;
};
const E18 = 10n ** 18n, one = 100000000n; let token = process.argv[2];
if (!token) {
  const args = launchArgs({ name: 'Stubborn Serpent', symbol: 'STUBBORN', pace: 'quick', creator: creator.address, now: Number(await now()), id: BigInt(Date.now()) * 1000000n + 62n });
  const raw = keccak256(encodePacked(['string', 'uint256', 'address', 'bytes32'], ['createOpenFourToken', 97n, creator.address, keccak256(args)])), sig = await privateKeyToAccount(OPEN_APPROVER).signMessage({ message: { raw } });
  const r = await tx(creator, 'creator launches', CORE, A, 'createToken', [args, sig]);
  token = parseEventLogs({ abi: A, logs: r.logs, eventName: 'TokenCreated' }).find(l => l.address.toLowerCase() === CORE).args.token; log('TOKEN', token); await sleep(3000);
}
const coil = await rd(await rd(token, A, 'founder'), A, 'clonedVault'), seal = await rd(coil, K, 'seal'), st = () => rd(coil, K, 'status'); log('coil', coil, 'seal', seal);
if (await rd(token, A, 'balanceOf', [H[0].address]) === 0n) {
  await tx(H[0], 'a holder buys everything on sale', CORE, A, 'buyByBudget', [token, parseEther('0.012'), 0n, 0n, '0x'], parseEther('0.012')); await sleep(2500);
  for (const h of H.slice(1)) { await tx(H[0], 'passes 1% to another holder', token, A, 'transfer', [h.address, one * E18]); if (await pub.getBalance({ address: h.address }) < parseEther('0.001')) { const hash = await as(H[0], spare).sendTransaction({ to: h.address, value: parseEther('0.0015') }); await pub.waitForTransactionReceipt({ hash }); log('OK   gas for that holder'); } }
  await tx(H[0], 'the tax inside the token moves on to The Coil', token, A, 'dispatchTax').catch(e => log('nothing to move:', e.shortMessage)); await sleep(2000);
}
const sdk = w => new ZamaSDK(createConfig({ chains: [{ ...z, network: rpc }], publicClient: pub, walletClient: as(w), relayers: { 97: node() } }));
const joined = await rd(seal, S, 'voters').catch(() => 0n);
if (!joined) { const got = await Promise.allSettled(H.map(async (h, i) => { const e = await sdk(h).encrypt({ values: [{ type: 'ebool', value: true }], contractAddress: seal, userAddress: h.address }); await tx(h, `holder ${i + 1} lets The Seal take tokens`, token, A, 'approve', [seal, one * E18]); await sleep(2000); await tx(h, `holder ${i + 1} locks 1% and objects`, seal, S, 'join', [one, e.encryptedValues[0], e.inputProof]); })); const bad = got.find(g => g.status === 'rejected'); if (bad) throw bad.reason; await sleep(2000); }
const names = ['Requested', 'Delayed', 'Paid', 'PaymentFailed'], told = r => parseEventLogs({ abi: K, logs: r.logs }).filter(l => l.address.toLowerCase() === coil.toLowerCase()).map(l => `${l.eventName}(${Object.values(l.args ?? {}).join(', ')})`).join(' ');
let s = await st(); log('held', f(s.balance), 'paid', f(s.paid), 'delays', s.delays);
for (let k = 0; k < 3 && !s.paid; k++) {
  const open = s.pending ? 0n : s.nextRequestAt || s.start + s.stepTime; while (await now() < open + 1n) await sleep(3000);
  const rounds = s.roundId, was = await pub.getBalance({ address: creator.address });
  if (!s.pending) { const r = await tx(creator, `request, after ${s.delays} delays in a row`, coil, K, 'request'); log('     ', told(r)); await sleep(2500); s = await st();
    if (s.paid) { const fee = r.gasUsed * r.effectiveGasPrice, got = await pub.getBalance({ address: creator.address }) - was + fee; log('paid at once', f(s.paid), '| reached the creator', f(got), '| new count opened:', s.roundId !== rounds, '| left in the vault', f(s.balance), '| delays now', s.delays); break; } }
  const id = s.roundId, r0 = await rd(seal, S, 'round', [id]); while (await now() <= r0.end + 1n) await sleep(2500);
  if (r0.state === 1) { await tx(H[1], 'the ballots are counted without opening them', seal, S, 'close'); await sleep(2500); }
  const r = await rd(seal, S, 'round', [id]); let d; for (let i = 0; !d; i++) try { d = await sdk(H[1]).decryption.decryptPublicValues([r.verdict]); } catch (e) { if (i > 14) throw e; await sleep(2500); }
  await tx(H[1], 'Zama opens the one answer', seal, S, 'finalize', [d.abiEncodedClearValues, d.decryptionProof]); await sleep(2000); const e = await tx(H[1], 'the answer is applied', coil, K, 'settle'); log('     ', told(e)); await sleep(2500); s = await st(); log('delays in a row', s.delays, '| paid', f(s.paid), '| next request', String(s.nextRequestAt));
}
log('ballots still in place', String((await rd(seal, S, 'voters').catch(() => '?')))); process.exit(0);
