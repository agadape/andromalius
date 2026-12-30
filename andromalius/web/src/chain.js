// Reads and writes. No keys, no server: the page talks to a public BSC node and to the visitor's own wallet.
import { createPublicClient, createWalletClient, custom, http, parseAbi, keccak256, getAddress, getContractAddress, isAddress, zeroHash, BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { fetchKey } from './key.js';
import { CHAIN, RPC, COIL_TEMPLATE, PULSE_COIL, GAP_COIL, FIRST_COIL, TOKEN_TEMPLATES, VAULTS, CORE, TOOLS, HANDOUT, FORWARD_CODE, FORWARD_BEACON, HINTS } from './config.js';

// Public nodes are sometimes slow. If one is silent for 2.5 seconds the next is asked as well, then both once more, because a lost connection stays silent while a new one works.
// The first answer counts, however late, and the node that gave it is asked first from then on.
let best = 0; const nodes = RPC.map(u => http(u, { timeout: 15000, batch: { batchSize: 40 } })({ chain: CHAIN, retryCount: 0 }));
const ask = args => new Promise((ok, no) => {
  const once = [best, ...nodes.keys()].filter((n, i, l) => l.indexOf(n) === i), order = [...once, ...once]; let next = 0, waiting = 0, timer;
  const go = () => {
    clearTimeout(timer); if (next >= order.length) return; const n = order[next++]; waiting++; timer = setTimeout(go, 2500);
    nodes[n].request(args).then(r => { clearTimeout(timer); best = n; ok(r); }, e => { waiting--; if (e.code === 3 || /revert/i.test(e.message)) { clearTimeout(timer); no(e); } else if (next < order.length) go(); else if (!waiting) no(e); });
  };
  go();
});
const relay = custom({ request: ask }, { retryCount: 1 });
export const pub = createPublicClient({ chain: CHAIN, transport: relay, pollingInterval: 1500, batch: { multicall: { batchSize: 4096 } } });
const UNIT = 10n ** 18n, BEACON_SLOT = '0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50';

const TOKEN = parseAbi(['function name() view returns (string)', 'function symbol() view returns (string)', 'function totalSupply() view returns (uint256)', 'function founder() view returns (address)', 'function rateHolder() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)', 'function allowance(address,address) view returns (uint256)', 'function approve(address,uint256) returns (bool)', 'function claimableFee(address) view returns (uint256)', 'function claimFee()', 'function rateFounder() view returns (uint256)', 'function feeAccumulated() view returns (uint256)', 'function feeToFounder() view returns (uint256)', 'function minDispatchQuote() view returns (uint256)', 'function dispatchTax()']);
const FORWARD = parseAbi(['function clonedVault() view returns (address)']);
const STATUS = 'address creator; uint256 balance; uint256 paid; uint256 unlocked; uint256 pending; uint256 roundId; uint8 delays; uint8 dripsLeft; bool abandoned; uint64 start; uint64 stepTime; uint64 voteTime; uint64 absentAfter; uint64 nextRequestAt; uint64 nextDripAt;';
const PULSE = parseAbi([`struct Status { ${STATUS} uint256 received; uint256 held; uint256 stepRoyalty; uint256 stepTax; uint256 forHolders; uint8 quiet; }`, 'function status() view returns (Status)']); // since version 3
const COIL = parseAbi([`struct Status { ${STATUS} }`,
  'function status() view returns (Status)', 'function taxVaultToken() view returns (address)', 'function seal() view returns (address)', 'function request()', 'function settle()', 'function checkIn()', 'function shareWithHolders()',
  'error NotCreator()', 'error VaultAbandoned()', 'error RequestPending()', 'error NothingUnlocked()', 'error NothingPending()', 'error VoteRunning()', 'error TooEarly()', 'error CreatorStillHere()', 'error NothingForHolders()']);
const SEALABI = parseAbi(['struct Round { uint64 end; uint64 closedAt; uint64 counted; uint32 voters; uint8 state; bytes32 verdict; }', 'struct Seat { uint64 locked; uint64 counted; bytes32 objects; uint256 rewardMark; }',
  'function round(uint256) view returns (Round)', 'function seatOf(address) view returns (Seat)', 'function rewardOf(address) view returns (uint256)', 'function counted() view returns (uint64)', 'function voters() view returns (uint32)', 'function cap() view returns (uint64)', 'function quorum() view returns (uint64)', 'function totalLocked() view returns (uint256)', 'function waitingRemovals() view returns (uint256)',
  'function join(uint64 wholeTokens, bytes32 ballot, bytes proof)', 'function sealAgain(bytes32 ballot, bytes proof)', 'function leave()', 'function claimReward()', 'function close()', 'function finalize(bytes,bytes)', 'function removeLeft(uint256)',
  'error WrongState()', 'error TooEarly()', 'error WindowRunning()', 'error CloseFirst()', 'error RemoveFirst()', 'error AlreadyJoined()', 'error NotJoined()', 'error NothingLocked()', 'error TokenTakesFee()']);
export const ROUND = { None: 0, Open: 1, Counting: 2, Released: 3, Objected: 4 };

// A new token is first sold on OpenFour's own curve. Once enough is raised it moves to an exchange pool.
const TRADING = 1, MARKET = parseAbi(['function tokens(address) view returns (uint32, address, uint256, address, string, string, uint256, uint256, uint256, address, address, address, address, address, address, address, uint256, bool, bool, bool)', 'function buyByBudget(address,uint256,uint256,uint256,bytes) payable', 'function phase() view returns (uint8)', 'function totalRaised() view returns (uint256)',
  'function estimateBuyByBudget(address,address,uint256,uint256,bytes) returns ((uint256 curveQuote, uint256 totalFee, uint256 userPays, uint256 userReceives, uint256 tokenAmount, uint256 executionPrice))']);
const FREE = parseAbi(['function left(address) view returns (uint256)', 'function taken(address,address) view returns (bool)', 'function take(address)', 'error TakenAlready()', 'error Empty()']);
const clone = a => `0x363d3d373d3d3d363d73${a.slice(2).toLowerCase()}5af43d82803e903d91602b57fd5bf3`;
const read = (address, abi, functionName, args = []) => pub.readContract({ address, abi, functionName, args });
const pause = ms => new Promise(ok => setTimeout(ok, ms));

const checked = new Map(); // what makes a token held is code that cannot change, so one visit checks each token once
/** Is this token's royalty really held? Answers with a reason, and never trusts what the token says about itself. */
export async function inspect(input, guess) {
  const a = isAddress(input, { strict: false }) ? getAddress(input.toLowerCase()) : '', t = checked.get(a) ?? await examine(input, guess ?? HINTS[a]);
  if (t.ok) checked.set(a, t); return t;
}
// `guess` names the vault contracts before the token has. It only saves waiting: it is dropped unless the chain gives the same addresses.
async function examine(input, guess) {
  if (!isAddress(input, { strict: false })) return { ok: false, why: 'address' };
  // asked in parallel because each trip to a public node is slow; nothing is believed until the code checks pass
  const token = getAddress(input.toLowerCase()), maybe = p => p.catch(() => undefined), soon = p => { p?.catch(() => {}); return p; };
  const vaultOf = a => Promise.all([pub.getCode({ address: a }), pub.getStorageAt({ address: a, slot: BEACON_SLOT }), maybe(read(a, FORWARD, 'clonedVault'))]);
  const coilOf = a => Promise.all([pub.getCode({ address: a }), maybe(read(a, COIL, 'taxVaultToken')), maybe(read(a, COIL, 'seal'))]);
  const vaultSoon = soon(guess && vaultOf(guess.vault)), coilSoon = soon(guess && coilOf(guess.coil));
  const termsSoon = soon(Promise.all([read(CORE, MARKET, 'tokens', [token]), read(token, TOKEN, 'rateFounder'), read(token, TOKEN, 'minDispatchQuote')]));
  const [code, name, symbol, founder, supply, holderShare] = await Promise.all([pub.getCode({ address: token }), ...['name', 'symbol', 'founder', 'totalSupply', 'rateHolder'].map(f => maybe(read(token, TOKEN, f)))]);
  if (!code) return { ok: false, why: 'empty', token };
  const base = { token, name, symbol };
  if (!TOKEN_TEMPLATES.some(t => clone(t) === code.toLowerCase())) return { ok: false, why: 'unknown', ...base };
  if (!founder || supply === undefined || holderShare === undefined) throw new Error('incomplete answer');
  const [fcode, beacon, coil] = await (guess?.vault === founder ? vaultSoon : vaultOf(founder));
  if (!fcode || keccak256(fcode) !== FORWARD_CODE || !beacon?.toLowerCase().endsWith(FORWARD_BEACON.slice(2))) return { ok: false, why: 'direct', ...base };
  if (!coil) throw new Error('incomplete answer');
  const [ccode, bound, seal] = await (guess?.coil === coil ? coilSoon : coilOf(coil));
  if (ccode?.toLowerCase() === clone(FIRST_COIL) && bound === token) return { ok: false, why: 'first', ...base };
  const runs = a => !!a && ccode?.toLowerCase() === clone(a), gap = runs(GAP_COIL), pulse = runs(PULSE_COIL);
  if (!gap && !pulse && !runs(COIL_TEMPLATE) || bound !== token) return { ok: false, why: 'other', ...base };
  if (!seal) throw new Error('incomplete answer');
  const [deal, royalty, least] = await termsSoon;
  return { ok: true, gap, pulse, royalty, least, sale: deal[17] ? { vault: deal[10], goal: deal[8] } : null, vault: founder, coil, seal, supply: supply / UNIT, holderShare: Number(holderShare), ...base };
}

// ---------------------------------------------------------------- every held token
// One contract of OpenFour makes all royalty vaults, so their addresses follow from its counter. That needs no server, no list of ours and no old logs, which public nodes throw away.
const known = new Map(), many = async (addresses, abi, functionName) => {
  const out = []; for (let i = 0; i < addresses.length; i += 400) { const r = await pub.multicall({ contracts: addresses.slice(i, i + 400).map(address => ({ address, abi, functionName })), batchSize: 0 }); if (r.every(x => x.error)) throw new Error('incomplete answer'); out.push(...r.map(x => x.result)); } return out; };
/** Every token held by The Coil, newest first. A vault says which token it serves, and each one still has to pass `inspect`. `missed` counts those that could not be read. */
let scan = null;
export const held = () => scan ??= search().finally(() => { scan = null; });
async function search() {
  const made = await pub.getTransactionCount({ address: VAULTS }), vaults = Array.from({ length: made - 1 }, (_, i) => getContractAddress({ from: VAULTS, nonce: BigInt(made - 1 - i) }));
  // An old vault keeps its token for good. The newest are read again each time, in case one was still being made.
  const unread = vaults.filter((v, i) => i < 10 || !known.has(v)), clones = unread.length ? await many(unread, FORWARD, 'clonedVault') : [], pairs = unread.map((vault, i) => ({ vault, coil: clones[i] })).filter(x => x.coil), coils = pairs.map(x => x.coil);
  const [seals, bound] = coils.length ? await Promise.all([many(coils, COIL, 'seal'), many(coils, COIL, 'taxVaultToken')]) : [[], []];
  for (const v of unread) known.set(v, null); pairs.forEach((x, i) => { if (bound[i] && seals[i]) known.set(x.vault, { ...x, token: bound[i] }); });
  const found = vaults.map(v => known.get(v)).filter(Boolean); let missed = 0;
  const tokens = await Promise.all(found.map(x => inspect(x.token, x).catch(() => { missed++; })));
  return { tokens: tokens.filter(t => t?.ok), missed };
}
/** The state of many tokens at one moment. */
export async function glance(tokens, me) {
  const block = pub.getBlock(), gas = me ? pub.getBalance({ address: me }) : 0n;
  return Promise.all(tokens.map(async t => ({ t, s: await load(t, me, { block, gas }) })));
}

/** Current state of the vault, its sealed ballots, the latest release and, when a wallet is connected, that wallet's part in it. */
export async function load(t, me, shared) {
  const seal = (f, args) => read(t.seal, SEALABI, f, args), [block, s, tax, owed, counted, voters, cap, quorum] = await Promise.all([shared?.block ?? pub.getBlock(), read(t.coil, t.pulse ? PULSE : COIL, 'status'), ...['feeAccumulated', 'feeToFounder'].map(f => read(t.token, TOKEN, f)), ...['counted', 'voters', 'cap', 'quorum'].map(f => seal(f))]);
  const coming = ((tax >= t.least ? tax * t.royalty / 100n : 0n) + owed) * 94n / 100n; // OpenFour keeps 6% apart for the makers of the vault
  // a round that is over never changes, so only new ones are asked for
  const past = t.past ??= new Map(), last = Number(s.roundId), first = Math.max(1, last - 199), over = r => r.state > ROUND.Counting;
  const rounds = async () => { await Promise.all(Array.from({ length: last - first + 1 }, (_, i) => first + i).filter(i => !past.has(i)).map(async i => { const r = await seal('round', [BigInt(i)]); if (over(r)) past.set(i, { ...r, id: i, end: Number(r.end), closedAt: Number(r.closedAt), blank: r.verdict === zeroHash }); })); return [...past.values()].sort((a, b) => a.id - b.id); };
  const [r, mine, sale, free, history] = await Promise.all([s.roundId ? seal('round', [s.roundId]) : null, me ? part() : null, t.sale && market(), HANDOUT ? read(HANDOUT, FREE, 'left', [t.token]) : 0n, shared ? [] : rounds()]);
  async function market() { const [phase, raised] = await Promise.all(['phase', 'totalRaised'].map(f => read(t.sale.vault, MARKET, f))); return phase === TRADING ? { raised, goal: t.sale.goal } : null; }
  async function part() {
    const [gas, had, tokens, claimable, seat, known, total, unclaimed] = await Promise.all([shared ? shared.gas : pub.getBalance({ address: me }), HANDOUT ? read(HANDOUT, FREE, 'taken', [t.token, me]) : true, read(t.token, TOKEN, 'balanceOf', [me]), read(t.token, TOKEN, 'claimableFee', [me]), seal('seatOf', [me]), seal('rewardOf', [me]), seal('totalLocked'), read(t.token, TOKEN, 'claimableFee', [t.seal])]);
    return { gas, had, tokens: tokens / UNIT, claimable, locked: seat.locked, counted: seat.counted, ballot: seat.objects, reward: known + (total ? unclaimed * seat.locked / total : 0n), creator: me.toLowerCase() === s.creator.toLowerCase() };
  }
  const n = Number; // the values below are unix times or small counts
  // the contract fixes both limits when the first holder joins
  return { ...s, now: n(block.timestamp), at: Date.now(), start: n(s.start), stepTime: n(s.stepTime), voteTime: n(s.voteTime), absentAfter: n(s.absentAfter), nextRequestAt: n(s.nextRequestAt), nextDripAt: n(s.nextDripAt), counted, voters, cap: cap || t.supply / 100n, quorum: quorum || t.supply / 100n * 5n, round: r && { ...r, id: s.roundId, end: n(r.end), closedAt: n(r.closedAt) }, mine, sale, free, coming, history, cut: first > 1 };
}

/** Fewest other wallets that would have to give away their ballots before one opened answer shows yours. Same rule as The Seal: 60% of what is counted. */
export function helpers(total, mine, cap) {
  const need = (total * 6000n + 9999n) / 10000n, up = (a, b) => a <= 0n ? 0n : (a + b - 1n) / b;
  const passed = total - mine < need ? 0n : (total - mine - need) / cap + 1n, failed = up(need - mine, cap);
  return Number(passed < failed ? passed : failed);
}

// ---------------------------------------------------------------- wallet
const found = new Map();
export const wallets = () => { const l = [...found.values()]; return l.length ? l : window.ethereum ? [{ info: { name: 'Browser wallet', uuid: 'injected' }, provider: window.ethereum }] : []; };
export const discover = () => { addEventListener('eip6963:announceProvider', e => found.set(e.detail.info.uuid, e.detail)); dispatchEvent(new Event('eip6963:requestProvider')); };
let wallet = null;
export async function connect(provider, onChange) {
  const use = a => { wallet = a ? createWalletClient({ account: getAddress(a), chain: CHAIN, transport: custom(provider) }) : null; return wallet?.account.address ?? null; };
  const [account] = await provider.request({ method: 'eth_requestAccounts' });
  provider.on?.('accountsChanged', a => { if (wallet) onChange(use(a[0])); });
  return use(account);
}
// A guest wallet, for visitors without one. Its key is made here and stays in this browser. It is worth nothing, and it signs without asking.
const SPARE = 'andromalius.guest'; let spare = null;
export const LOW = 150000000000000n; // less than this does not pay for a first ballot
export const isGuest = () => !!spare && wallet?.account.address === spare.address;
const kept = () => { try { const k = localStorage.getItem(SPARE); return /^0x[0-9a-f]{64}$/.test(k ?? '') ? k : null; } catch { return null; } };
export const hasGuest = () => !!kept();
/** Asks this site for a little test BNB and waits until it is there. */
export async function gift(address, say) {
  say('Fetching a little test BNB. This takes a few seconds.');
  const r = await fetch('/api/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address }) }).catch(() => null), sent = r?.ok ? await r.json().catch(() => null) : null;
  if (!sent?.hash && r?.status !== 409) throw Object.assign(new Error('no gift'), { gift: r?.status ?? 0 });
  for (let i = 0; i < 20; i++) { if (await gas(address) >= LOW) return sent?.hash ?? null; await pause(1500); }
  throw Object.assign(new Error('no gift'), { gift: 0 });
}
export async function guest(say) {
  let key = kept(); if (!key) { key = generatePrivateKey(); try { localStorage.setItem(SPARE, key); } catch { /* then it lasts until the page is closed */ } }
  spare = privateKeyToAccount(key); const has = await gas(spare.address); if (has < LOW) await gift(spare.address, say).catch(e => { if (!has) throw e; });
  const own = createWalletClient({ account: spare, chain: CHAIN, transport: relay }); let next = 0;
  return { request: async ({ method, params }) => {
    if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [spare.address];
    if (method === 'eth_chainId') return `0x${CHAIN.id.toString(16)}`;
    if (method === 'wallet_switchEthereumChain') return null;
    if (method !== 'eth_sendTransaction') return pub.request({ method, params });
    const [t] = params, nonce = Math.max(next, await pub.getTransactionCount({ address: spare.address, blockTag: 'pending' })), raw = await own.signTransaction(await own.prepareTransactionRequest({ to: t.to, data: t.data, value: BigInt(t.value ?? 0), nonce })), hash = keccak256(raw); // public nodes can lag a block behind
    try { await own.sendRawTransaction({ serializedTransaction: raw }); } catch (e) { if (!/already known/i.test(e.message)) throw e; } // one node took it, and the next one has heard of it
    next = nonce + 1; return hash;
  } };
}
export const disconnect = () => { wallet = null; };
export const onTestnet = async () => await wallet?.getChainId() === CHAIN.id;
export const gas = me => pub.getBalance({ address: me });
export const height = () => pub.getBlockNumber({ cacheTime: 0 });
export async function rightChain() {
  if (await wallet.getChainId() === CHAIN.id) return;
  try { await wallet.switchChain({ id: CHAIN.id }); } catch (e) { if (rejected(e)) throw e; await wallet.addChain({ chain: CHAIN }); await wallet.switchChain({ id: CHAIN.id }); }
}
// Every write is tried on a read-only node first, so a mistake costs no gas.
export async function send(address, abi, functionName, args = [], say = () => {}, value = 0n) {
  if (!wallet) throw new Error('no wallet');
  await rightChain(); const account = wallet.account;
  await pub.simulateContract({ account: account.address, address, abi, functionName, args, value });
  say(isGuest() ? 'Sending it from your guest wallet.' : 'Confirm in your wallet.'); const hash = await wallet.writeContract({ address, abi, functionName, args, value });
  say('Waiting for BNB Chain.', hash); const r = await pub.waitForTransactionReceipt({ hash, timeout: 90000 }); if (r.status !== 'success') throw new Error('reverted'); return hash;
}

// ---------------------------------------------------------------- sealed ballot
// The Zama kit is large, so it loads only when someone starts a ballot or opens a verdict. It gets a throwaway account, never the visitor's wallet.
let kit = null; const nobody = privateKeyToAccount(generatePrivateKey());
const zama = () => kit ??= (async () => {
  const [{ ZamaSDK }, { web }, { createConfig }, { bscTestnet: z }] = await Promise.all([import('@zama-fhe/sdk'), import('@zama-fhe/sdk/web'), import('@zama-fhe/sdk/viem'), import('@zama-fhe/sdk/chains')]);
  const chain = { ...z, network: RPC[0] };
  return new ZamaSDK(createConfig({ chains: [chain], publicClient: pub, walletClient: createWalletClient({ account: nobody, chain: CHAIN, transport: relay }), relayers: { [chain.id]: web() }, telemetry: 'off' }));
})().catch(e => { kit = null; throw e; });
const encrypt = async (seal, objects, who) => (await zama()).encrypt({ values: [{ type: 'ebool', value: objects }], contractAddress: seal, userAddress: who });

// The first ballot costs far more time than later ones: the key, the kit, and its start. All of it happens while the holder gets a wallet and fills in the form.
// It ends with a throwaway ballot (always "no", never sent to BNB Chain). Zama writes the wallet of every sealed ballot on its own public chain,
// so this one is made for the throwaway account, and looking at the form does not name anybody.
let ready = null, loaded = null, tell = () => {}; export const key = { step: '', here: 0, all: 0 }, onKey = f => { tell = f; };
const at = (step, here = key.here, all = key.all) => tell(Object.assign(key, { step, here, all }));
const fetched = () => loaded ??= (async () => { at('load', 0, 0); await fetchKey((here, all) => at('load', here, all)); })().catch(() => { loaded = null; }); // then the kit tries by itself
export const prepare = t => ready ??= (async () => {
  try { await fetched(); at('start'); await encrypt(t.seal, false, nobody.address); at('done'); } catch { ready = null; at(''); }
})();

/** Locks tokens with a first ballot, or replaces the ballot of a wallet that is already in. */
export async function ballot(t, whole, objects, say) {
  const me = wallet.account.address, allowed = async () => await read(t.token, TOKEN, 'allowance', [me, t.seal]) >= whole * UNIT;
  prepare(t); let over = false, late;
  // Sealing and the leave to lock tokens do not need each other, so they run side by side.
  const sealing = fetched().then(() => encrypt(t.seal, objects, me)).then(r => [r.encryptedValues[0], r.inputProof], e => { console.error(e); throw Object.assign(new Error('not sealed'), { unsealed: true }); }).finally(() => { over = true; }); sealing.catch(() => {});
  const sealed = async () => {
    if (!over && key.step === 'load') { say('Getting ready to seal. Your ballot is sealed right after this.', null, true, true); await fetched(); }
    if (!over) { say('Sealing your ballot in this browser. This can take half a minute.'); late = setTimeout(() => say('Still sealing. Older phones and slow connections need longer. Keep this page open.'), 30000); }
    try { return await sealing; } finally { clearTimeout(late); }
  };
  if (!whole) return send(t.seal, SEALABI, 'sealAgain', await sealed(), (m, h) => say(`Replacing your sealed ballot. ${m}`, h));
  if (!await allowed()) {
    await send(t.token, TOKEN, 'approve', [t.seal, whole * UNIT], (m, h) => say(`Step 1 of 2: allow The Seal to lock your tokens. ${m}`, h));
    for (let i = 0; i < 8 && !await allowed(); i++) await pause(1500); // public nodes can lag a block behind
  }
  const b = await sealed();
  return send(t.seal, SEALABI, 'join', [whole, ...b], (m, h) => say(`Last step: send the sealed ballot. ${m}`, h));
}

/** Counts the ballots, opens the one public answer and applies it. Picks up wherever the last visitor stopped. */
export async function count(t, id, say, refresh) {
  const round = async not => { let r; for (let i = 0; i < 8; i++) { r = await read(t.seal, SEALABI, 'round', [id]); if (r.state !== not) break; await pause(1500); } return r; };
  let r = await round();
  if (r.state === ROUND.Open) {
    if (await read(t.seal, SEALABI, 'waitingRemovals')) await send(t.seal, SEALABI, 'removeLeft', [20n], (m, h) => say(`Taking out ballots of holders who left. ${m}`, h));
    await send(t.seal, SEALABI, 'close', [], (m, h) => say(`Counting the sealed ballots. ${m}`, h)); r = await round(ROUND.Open); await refresh();
  }
  if (r.state === ROUND.Counting) {
    say('Asking Zama to open the verdict, and nothing else.'); const sdk = await zama(); let d;
    for (let i = 0; !d; i++) try { d = await sdk.decryption.decryptPublicValues([r.verdict]); } catch (e) { if (i > 8) throw e; await pause(3000); }
    await send(t.seal, SEALABI, 'finalize', [d.abiEncodedClearValues, d.decryptionProof], (m, h) => say(`Posting the signed verdict. ${m}`, h)); await round(ROUND.Counting); await refresh();
  }
  return send(t.coil, COIL, 'settle', [], (m, h) => say(`Applying the verdict. ${m}`, h));
}
export const leave = (t, say) => send(t.seal, SEALABI, 'leave', [], say);
export const reward = (t, say) => send(t.seal, SEALABI, 'claimReward', [], say);
export const request = (t, say) => send(t.coil, COIL, 'request', [], say);
export const checkIn = (t, say) => send(t.coil, COIL, 'checkIn', [], say);
export const share = (t, say) => send(t.coil, COIL, 'shareWithHolders', [], say);
export const claim = (t, say) => send(t.token, TOKEN, 'claimFee', [], say);
/** Tax waits inside the token until the next transfer. Anyone may move it on at once. */
export const bring = (t, say) => send(t.token, TOKEN, 'dispatchTax', [], say);
export const take = (t, say) => send(HANDOUT, FREE, 'take', [t.token], say);
export const account = () => wallet?.account.address ?? null;
/** Buys on the curve for at most `budget`, and accepts 1% less than the estimate if somebody else is faster. */
export async function buy(t, budget, say) {
  const { result } = await pub.simulateContract({ address: TOOLS, abi: MARKET, functionName: 'estimateBuyByBudget', args: [t.token, account(), budget, 0n, '0x'] });
  if (!result.tokenAmount) throw new Error('nothing to buy');
  return send(CORE, MARKET, 'buyByBudget', [t.token, budget, result.tokenAmount * 99n / 100n, 0n, '0x'], say, budget);
}

const WORDS = { TakenAlready: 'This wallet already had its free tokens.', Empty: 'The free tokens have run out.', NotCreator: 'Only the creator can do that.', VaultAbandoned: 'The creator was away too long. This royalty now belongs to the holders.', RequestPending: 'A release is already being decided.', NothingUnlocked: 'There is nothing to release yet.', NothingPending: 'This was already applied.', VoteRunning: 'The ballots are not counted yet.', TooEarly: 'It is too early for that. Wait for the timer.', CreatorStillHere: 'The creator is still active.', NothingForHolders: 'Nothing belongs to the holders yet. Look at the state above.', WrongState: 'Someone else was faster. The page now shows the new state.', WindowRunning: 'A release is being decided. You can leave when it ends.', CloseFirst: 'The ballots of this release have to be counted first.', RemoveFirst: 'Someone left in the meantime. Try once more.', AlreadyJoined: 'This wallet already has a ballot in place.', NotJoined: 'This wallet has no ballot here.', NothingLocked: 'That is less than one token.', TokenTakesFee: 'This token takes a fee on transfers, so it cannot be locked.' };
const rejected = e => e?.code === 4001 || (e instanceof BaseError && !!e.walk(x => x instanceof UserRejectedRequestError || x?.code === 4001));
export function explain(e) {
  if (rejected(e)) return 'You cancelled it in your wallet. Nothing was sent.';
  if (e?.gift !== undefined) return e.gift === 429 ? 'Too many guest wallets were made from your connection in the last hour. Try again later, or connect a wallet of your own.' : 'No test BNB could be sent right now. Try again in a minute, or connect a wallet of your own.';
  if (e?.unsealed) return 'Your ballot could not be sealed, so no ballot was sent. Check your connection and try again.';
  if (e?.code === -32002) return 'Your wallet already has a request open. Finish it there.';
  if (e instanceof BaseError) {
    const name = e.walk(x => x instanceof ContractFunctionRevertedError)?.data?.errorName; if (WORDS[name]) return WORDS[name];
    if (/insufficient funds/i.test(e.message)) return 'This wallet needs a little test BNB for gas.';
    if (/txpool|pool is full|transaction creation failed/i.test(e.message)) return 'BSC testnet is busy and did not take the transaction. Wait a minute, then try again.';
    if (/exceeds balance/i.test(e.message)) return 'This wallet does not hold that many tokens.';
  }
  console.error(e); return 'No clear answer came back. Look at the state above before you try again.';
}
