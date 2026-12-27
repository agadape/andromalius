// S60: the creator goes silent, on public BSC testnet. A new token with the same contracts as SILVER, but only five minutes of patience.
// The creator launches it and never comes back. Then anyone shares the held royalty with all holders in ten parts. All wallets are ours.
// node s60_silent.mjs [token to continue with]     takes about 17 minutes: 5 of silence, then ten parts one minute apart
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
const refused = (who, address, functionName) => pub.simulateContract({ account: who, address, abi: K, functionName }).then(() => 'ACCEPTED', e => e.walk?.(x => x.data?.errorName)?.data?.errorName ?? e.shortMessage);
const E18 = 10n ** 18n; let token = process.argv[2];
if (!token) {
  PACES.silent = { step: 120, vote: 60, absent: 300 };
  const args = launchArgs({ name: 'Silent Serpent', symbol: 'SILENT', pace: 'silent', creator: creator.address, now: Number(await now()), id: BigInt(Date.now()) * 1000000n + 60n });
  const raw = keccak256(encodePacked(['string', 'uint256', 'address', 'bytes32'], ['createOpenFourToken', 97n, creator.address, keccak256(args)])), sig = await privateKeyToAccount(OPEN_APPROVER).signMessage({ message: { raw } });
  const r = await tx(creator, 'creator launches, and is never seen again', CORE, A, 'createToken', [args, sig]);
  token = parseEventLogs({ abi: A, logs: r.logs, eventName: 'TokenCreated' }).find(l => l.address.toLowerCase() === CORE).args.token; log('TOKEN', token); await sleep(3000);
}
const coil = await rd(await rd(token, A, 'founder'), A, 'clonedVault'), seal = await rd(coil, K, 'seal'), st = () => rd(coil, K, 'status'); log('coil', coil, 'seal', seal);
if (await rd(token, A, 'balanceOf', [H[0].address]) === 0n) {
  await tx(H[0], 'a holder buys everything on sale', CORE, A, 'buyByBudget', [token, parseEther('0.012'), 0n, 0n, '0x'], parseEther('0.012')); await sleep(2500);
  for (const [i, n] of [[1, 2000000000n], [2, 1000000000n], [3, 500000000n], [4, 100000000n]]) await tx(H[0], `passes ${n} tokens to holder ${i + 1}`, token, A, 'transfer', [H[i].address, n * E18]);
  await sleep(2000); const sdk = new ZamaSDK(createConfig({ chains: [{ ...z, network: rpc }], publicClient: pub, walletClient: as(H[4]), relayers: { 97: node() } })), e = await sdk.encrypt({ values: [{ type: 'ebool', value: true }], contractAddress: seal, userAddress: H[4].address });
  await tx(H[4], 'holder 5 lets The Seal take tokens', token, A, 'approve', [seal, 100000000n * E18]); await sleep(2000);
  await tx(H[4], 'holder 5 locks all of them with a sealed ballot', seal, S, 'join', [100000000n, e.encryptedValues[0], e.inputProof]);
  await tx(H[0], 'the tax inside the token moves on to The Coil', token, A, 'dispatchTax').catch(e => log('nothing to move:', e.shortMessage));
}
await sleep(2000); let s = await st(); const N = [...H.slice(0, 4).map(h => h.address), seal], names = ['holder 1', 'holder 2', 'holder 3', 'holder 4', 'The Seal, for holder 5'];
log('held', f(s.balance), 'tBNB, paid to the creator', f(s.paid), '| creator last seen at launch', s.start, '| silent after', s.absentAfter);
if (!s.abandoned) {
  if (await now() <= s.absentAfter) log('sharing before the deadline:', await refused(H[2], coil, 'shareWithHolders'));
  while (await now() <= s.absentAfter + 1n) await sleep(3000);
}
const due = () => Promise.all(N.map(a => rd(token, A, 'claimableFee', [a]))), before = await due(), all = s.balance; let shared = 0n;
for (let part = 1; part <= 10; part++) {
  while (s.nextDripAt && await now() < s.nextDripAt + 1n) await sleep(2000);
  const had = s.balance; await tx(H[1 + part % 4], `part ${part}, sent by holder ${2 + part % 4}`, coil, K, 'shareWithHolders'); await sleep(2500); s = await st(); shared += had - s.balance; log('     shared', f(had - s.balance), 'left', f(s.balance), 'parts left in the contract', s.dripsLeft);
  if (part === 1) { log('the creator comes back and asks:', await refused(creator, coil, 'request')); log('the creator checks in:', await refused(creator, coil, 'checkIn')); }
  if (!s.balance) break;
}
const after = await due(); let sum = 0n; for (let i = 0; i < N.length; i++) { const got = after[i] - before[i], h = await rd(token, A, 'balanceOf', [N[i]]); sum += got; log(names[i].padEnd(24), 'holds', String(h / E18).padStart(11), 'gets', f(got)); }
log('held before', f(all), '| shared', f(shared), '| reached the holders', f(sum), `| ${(Number(sum) / Number(shared) * 100).toFixed(2)}%`);
await tx(H[1], 'holder 2 collects', token, A, 'claimFee', [[H[1].address]]); await tx(H[4], 'holder 5 collects through The Seal, tokens still locked', seal, S, 'claimReward'); await sleep(2000);
for (const [n, h] of [['holder 2', H[1]], ['holder 5', H[4]]]) log(n, 'now has', f(await rd(WBNB, A, 'balanceOf', [h.address])), 'wrapped test BNB'); process.exit(0);
