// S78: the new rule ("only while the token lives") on public BSC testnet. All wallets are ours.
// node s78_new_rule.mjs deploy          puts the new vault template on testnet. The Seal did not change, so the one already there is used, after comparing its code
// node s78_new_rule.mjs ember [token]   a token with seven-day steps, five random ballots that are not printed, and free shares in The Handout
// node s78_new_rule.mjs ash [token]     a token with two-minute steps that lives its whole life: trades, a delay, a payment, silence, ten parts for the holders. About 35 minutes
process.loadEnvFile(new URL('./.env', import.meta.url));
import fs from 'fs'; import { createPublicClient, createWalletClient, http, parseAbi, parseEther, formatEther as f, keccak256, encodePacked, parseEventLogs } from 'viem';
import { bscTestnet } from 'viem/chains'; import { privateKeyToAccount } from 'viem/accounts';
import { ZamaSDK } from '@zama-fhe/sdk'; import { node } from '@zama-fhe/sdk/node'; import { createConfig } from '@zama-fhe/sdk/viem'; import { bscTestnet as z } from '@zama-fhe/sdk/chains';
import { launchArgs } from '../andromalius/web/src/launch.js'; import { CORE, OPEN_APPROVER, WBNB, HANDOUT, PULSE_COIL } from '../andromalius/web/src/config.js'; import { closeStep } from '../andromalius/web/src/pulse.js';
// On a slow connection: ZAMA_KEYS=<folder> uses Zama's two public key files from disk (same names as in s69_keys_here.mjs) instead of fetching them once per wallet
if (process.env.ZAMA_KEYS) { const net = globalThis.fetch; globalThis.fetch = (u, o) => { const m = String(u?.url ?? u).match(/\/(PublicKey|CRS)\/(\w+)$/), file = m && `${process.env.ZAMA_KEYS}/${m[1]}_${m[2]}`; if (!m || !fs.existsSync(file)) return net(u, o); const b = fs.readFileSync(file); return Promise.resolve(new Response((o?.method ?? 'GET') === 'HEAD' ? null : b, { status: 200, headers: { 'content-length': String(b.length), etag: `"${m[2].slice(-6)}"`, 'last-modified': 'Tue, 28 Oct 2025 16:39:48 GMT' } })); }; }
const what = process.argv[2]; let token = process.argv[3]; setTimeout(() => { console.log('HARD STOP'); process.exit(2); }, what === 'ash' ? 3300000 : 400000);
const SEAL = '0xF7b78D35f4E2E808F499f1A4dBFF0E8c53C7c2cA', ROUTER = '0xD99D1c33F9fC3444f8101754aBC46c52416550D1';
const rpc = 'https://bsc-testnet-rpc.publicnode.com', t = http(rpc, { timeout: 25000, retryCount: 5 }), pub = createPublicClient({ chain: bscTestnet, transport: t, pollingInterval: 800 }); if (await pub.getChainId() !== 97) throw new Error('not testnet');
const acc = n => privateKeyToAccount(process.env[n].startsWith('0x') ? process.env[n] : '0x' + process.env[n]), creator = acc('STRANGER_KEY'), H = ['TEST_PRIVATE_KEY', 'VOTER2_KEY', 'VOTER3_KEY', 'VOTER4_KEY', 'VOTER5_KEY'].map(acc);
const spare = http('https://data-seed-prebsc-1-s1.bnbchain.org:8545', { timeout: 25000, retryCount: 2 }), as = (account, transport = t) => createWalletClient({ account, chain: bscTestnet, transport }), art = n => JSON.parse(fs.readFileSync(new URL(`../andromalius/contracts/out/${n}.sol/${n}.json`, import.meta.url))), S = art('TheSeal').abi, K = art('TheCoil').abi;
const A = parseAbi(['function createToken(bytes, bytes) payable returns (address)', 'event TokenCreated(uint256 requestId, uint256 indexed presetId, address indexed creator, address indexed token, string name, string symbol, uint256 maxSupply, uint256 saleAmount, uint256 raiseAmount, uint256 initialPrice, address quoteAsset, address vault, address curveModule, address tradeModule, address migrateModule, address customData, address tokenModule, string tokenMetaUri, uint256 flags, bytes encodedTags)',
  'function buyByBudget(address,uint256,uint256,uint256,bytes) payable', 'function founder() view returns (address)', 'function clonedVault() view returns (address)', 'function balanceOf(address) view returns (uint256)', 'function transfer(address,uint256) returns (bool)', 'function approve(address,uint256) returns (bool)', 'function dispatchTax()', 'function claimableFee(address) view returns (uint256)', 'function left(address) view returns (uint256)',
  'function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256,uint256,address[],address,uint256)', 'function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256,address[],address,uint256) payable']);
const t0 = Date.now(), log = (...a) => console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(5)}s`, ...a), sleep = ms => new Promise(r => setTimeout(r, ms)), E18 = 10n ** 18n, one = 100000000n;
const rd = async (address, abi, functionName, args = []) => { for (let k = 0; ; k++) try { return await pub.readContract({ address, abi, functionName, args }); } catch (e) { if (k > 40 || !/HTTP request failed|took too long/i.test(e.message)) throw e; await sleep(3000); } }, // waits out a lost connection
  now = async () => { for (let k = 0; ; k++) try { return (await pub.getBlock()).timestamp; } catch (e) { if (k > 40) throw e; await sleep(3000); } }, closed = []; let coil, seal;
const tx = async (who, say, address, abi, functionName, args = [], value = 0n) => {
  for (let k = 0; ; k++) try { await pub.simulateContract({ account: who, address, abi, functionName, args, value }); break; } catch (e) { if (k > 4) throw e; await sleep(1500); } // public nodes can lag a block behind
  const go = n => as(who, n).writeContract({ address, abi, functionName, args, value }), hash = await go(t).catch(e => { if (!/txpool is full|HTTP request failed|took too long/i.test(e.message)) throw e; return go(spare); }), r = await pub.waitForTransactionReceipt({ hash }); if (r.status !== 'success') { log('FAIL', say, hash); throw new Error(say); }
  const told = coil ? parseEventLogs({ abi: K, logs: r.logs }).filter(l => l.address.toLowerCase() === coil.toLowerCase() && !/Received|CheckedIn/.test(l.eventName)) : []; closed.push(...told.filter(l => l.eventName === 'StepClosed').map(l => l.args));
  log('OK  ', say, hash, told.map(l => `${l.eventName}(${Object.values(l.args ?? {}).join(', ')})`).join(' ')); return r;
};
const refused = (who, functionName) => pub.simulateContract({ account: who, address: coil, abi: K, functionName }).then(() => 'ACCEPTED', e => e.walk?.(x => x.data?.errorName)?.data?.errorName ?? e.shortMessage);

if (what === 'deploy') {
  const cut = c => c.slice(0, -(parseInt(c.slice(-4), 16) + 2) * 2), mine = art('TheSeal').deployedBytecode.object, live = await pub.getCode({ address: SEAL }); if (cut(live) !== cut(mine)) throw new Error('The Seal on testnet is not the one in this folder'); log('The Seal on testnet equals the one in this folder');
  const c = art('TheCoil'), hash = await as(H[0]).deployContract({ abi: K, bytecode: c.bytecode.object, args: [SEAL, WBNB, H[0].address, 60n, 60n] }), r = await pub.waitForTransactionReceipt({ hash }); log(r.status, 'gas', String(r.gasUsed), hash); await sleep(3000);
  const at = r.contractAddress, [a, b, v, d] = await Promise.all(['sealTemplate', 'wrappedNative', 'minVoteTime', 'dripTime'].map(n => rd(at, K, n))); if (a !== SEAL || b.toLowerCase() !== WBNB.toLowerCase() || v !== 60n || d !== 60n) throw new Error('set up wrongly'); log('TEMPLATE', at); process.exit(0);
}
if (!PULSE_COIL) throw new Error('PULSE_COIL is empty'); const ember = what === 'ember'; if (!ember && what !== 'ash') throw new Error('deploy, ember or ash');
if (!token) {
  const args = launchArgs({ name: ember ? 'Ember Serpent' : 'Ash Serpent', symbol: ember ? 'EMBER' : 'ASH', pace: ember ? 'week' : 'quick', creator: creator.address, now: Number(await now()), id: BigInt(Date.now()) * 1000000n + 78n });
  const raw = keccak256(encodePacked(['string', 'uint256', 'address', 'bytes32'], ['createOpenFourToken', 97n, creator.address, keccak256(args)])), sig = await privateKeyToAccount(OPEN_APPROVER).signMessage({ message: { raw } }), r = await tx(creator, 'the creator launches', CORE, A, 'createToken', [args, sig]);
  token = parseEventLogs({ abi: A, logs: r.logs, eventName: 'TokenCreated' }).find(l => l.address.toLowerCase() === CORE).args.token; log('TOKEN', token); await sleep(3000);
}
const forward = await rd(token, A, 'founder'); coil = await rd(forward, A, 'clonedVault'); seal = await rd(coil, K, 'seal'); const st = () => rd(coil, K, 'status'); log('forward', forward, 'coil', coil, 'seal', seal);
const show = async w => { const s = await st(); log('     ', w, '| received', f(s.received), 'held', f(s.held), 'can ask', f(s.unlocked), 'paid', f(s.paid), 'quiet', s.quiet, 'for holders', f(s.forHolders)); return s; };
if (await rd(token, A, 'balanceOf', [H[0].address]) === 0n) {
  await tx(H[0], 'a holder buys everything on sale', CORE, A, 'buyByBudget', [token, parseEther('0.012'), 0n, 0n, '0x'], parseEther('0.012')); await sleep(2500);
  for (const [i, h] of H.slice(1).entries()) await tx(H[0], `passes 1% to holder ${i + 2}`, token, A, 'transfer', [h.address, one * E18]);
  if (ember) await tx(H[0], 'puts 30% into The Handout for visitors', token, A, 'transfer', [HANDOUT, 3000000000n * E18]);
  await tx(H[1], 'the tax moves on to The Coil', token, A, 'dispatchTax').catch(e => log('nothing to move:', e.shortMessage)); await sleep(2000);
}
const sdk = w => new ZamaSDK(createConfig({ chains: [{ ...z, network: rpc }], publicClient: pub, walletClient: as(w), relayers: { 97: node() } })), enc = async (h, value) => { for (let k = 0; ; k++) try { return await sdk(h).encrypt({ values: [{ type: 'ebool', value }], contractAddress: seal, userAddress: h.address }); } catch (e) { if (k > 7) throw new Error(`${e.message} ${e.cause?.cause?.message?.slice(0, 80) ?? ''}`); await sleep(4000); } }; // a bad connection only costs time
const vote = i => ember ? crypto.getRandomValues(new Uint8Array(1))[0] < 128 : i > 0;
if (await rd(seal, S, 'voters') < 5) { const got = await Promise.allSettled(H.map(async (h, i) => { if (await rd(token, A, 'balanceOf', [h.address]) < one * E18) return; const e = await enc(h, vote(i)); await tx(h, `holder ${i + 1} lets The Seal take tokens`, token, A, 'approve', [seal, one * E18]); await sleep(2000); await tx(h, `holder ${i + 1} locks 1% with a sealed ballot`, seal, S, 'join', [one, e.encryptedValues[0], e.inputProof]); })), bad = got.find(g => g.status === 'rejected'); if (bad) throw bad.reason; await sleep(2500); }
log('ballots', String(await rd(seal, S, 'voters')), 'counted', String(await rd(seal, S, 'counted')), 'needed', String(await rd(seal, S, 'quorum'))); let s = await show('now');
if (ember) { log('free shares in The Handout', String(await rd(HANDOUT, A, 'left', [token]))); process.exit(0); }

if (!s.paid) { // a run that was cut off after the payment goes on below
const step = async () => Number((await now() - s.start) / s.stepTime); let alive = true;
const trading = (async () => { let last = -1, ok = false; while (alive) { const k = await step(); if (k === last) { await sleep(3000); continue; } last = k; const had = await rd(token, A, 'balanceOf', [H[0].address]);
  await tx(H[0], `step ${k + 1}: buys on PancakeSwap`, ROUTER, A, 'swapExactETHForTokensSupportingFeeOnTransferTokens', [0n, [WBNB, token], H[0].address, 99999999999n], parseEther('0.004')); if (!ok) { await tx(H[0], 'lets PancakeSwap take tokens', token, A, 'approve', [ROUTER, 2n ** 255n]); ok = true; } await sleep(2000);
  const got = await rd(token, A, 'balanceOf', [H[0].address]) - had; if (got > 0n) await tx(H[0], `step ${k + 1}: sells them again`, ROUTER, A, 'swapExactTokensForETHSupportingFeeOnTransferTokens', [got, 0n, [token, WBNB], H[0].address, 99999999999n]); await tx(H[2], `step ${k + 1}: the tax moves on`, token, A, 'dispatchTax').catch(e => log('nothing to move:', e.shortMessage)); await sleep(2000); await show(`step ${k + 1} so far`); } })(); trading.catch(e => log('TRADING FAILED', e.shortMessage ?? e.message));
for (const round of [1, 2]) {
  while (!(s = await st()).unlocked || await now() < s.nextRequestAt + 1n) await sleep(3000);
  if (round === 2) await Promise.all([3, 4].map(async i => { const e = await enc(H[i], false); await tx(H[i], `holder ${i + 1} seals a new ballot`, seal, S, 'sealAgain', [e.encryptedValues[0], e.inputProof]); }));
  await tx(creator, `request ${round}`, coil, K, 'request'); await sleep(2500); const id = (await st()).roundId, end = (await rd(seal, S, 'round', [id])).end; while (await now() <= end + 1n) await sleep(2000);
  await tx(H[1], 'the ballots are counted without opening them', seal, S, 'close'); await sleep(2500); const r = await rd(seal, S, 'round', [id]); let d; for (let i = 0; !d; i++) try { d = await sdk(H[1]).decryption.decryptPublicValues([r.verdict]); } catch (e) { if (i > 20) throw e; await sleep(2500); }
  await tx(H[1], 'Zama opens the one answer', seal, S, 'finalize', [d.abiEncodedClearValues, d.decryptionProof]); await sleep(2000); await tx(H[1], 'the answer is applied', coil, K, 'settle'); await sleep(2000);
}
alive = false; await trading; log('NOBODY TRADES FROM HERE ON');
} else for (const m of fs.readFileSync(new URL('./logs/s78_ash.txt', import.meta.url), 'utf8').matchAll(/StepClosed\((\d+), (\d+), (\d+), (\d+), (\d+)\)/g)) { const [step, royalty, tax, freed, held] = m.slice(1).map(BigInt); closed.push({ step, royalty, tax, freed, held }); }
 s = await show('last trade'); if (!s.forHolders) { log('sharing now:', await refused(H[1], 'shareWithHolders')); await tx(creator, 'the creator checks in and stays', coil, K, 'checkIn'); } let q = -1; while (!(s = await st()).forHolders) { if (s.quiet !== q) { q = s.quiet; await show(`quiet steps ${q}`); } await sleep(4000); }
s = await show('trading stopped'); log('creator still there:', !s.abandoned, '| asking for what was free before:', s.unlocked ? await refused(creator, 'request') : 'nothing left to ask for');
const N = [...H.map(h => h.address), seal], due = () => Promise.all(N.map(a => rd(token, A, 'claimableFee', [a]))), before = await due(), all = s.forHolders; let first = true;
while (s.forHolders) { while (await now() <= s.nextDripAt) await sleep(2000); await tx(H[1 + s.dripsLeft % 4], `part ${11 - s.dripsLeft} of ten for the holders`, coil, K, 'shareWithHolders'); await sleep(2500); s = await st(); if (first) { first = false; log('again at once:', await refused(H[1], 'shareWithHolders')); } }
const after = await due(), sum = after.reduce((n, x, i) => n + x - before[i], 0n); s = await show('all parts shared'); log('for the holders', f(all), '| reached our five holders and The Seal', f(sum), `| ${(Number(sum) / Number(all) * 100).toFixed(1)}%`);
let held = 0n, quiet = 0, same = 0; for (const c of closed) { const p = closeStep({ held, royalty: c.royalty, tax: c.tax, quiet }); if (p.freed === c.freed) same++; held = c.held; quiet = p.quiet; } log(`the page's own rule and the contract agree on what was freed in ${same} of ${closed.length} closed steps`);
log('every BNB accounted for:', await pub.getBalance({ address: coil }) === s.received - s.paid - all); process.exit(0);
