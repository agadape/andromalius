import { createPublicClient, createWalletClient, http } from 'viem'; import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'; import { bscTestnet } from 'viem/chains';
const R = window.results = [], log = (...a) => { R.push(a.join(' ')); document.getElementById('o').textContent = R.join('\n'); };
const step = async (n, f) => { const s = performance.now(); try { log(n, 'OK', await f() ?? '', Math.round(performance.now() - s) + 'ms'); } catch (e) { log(n, 'FAIL', e.message ?? e, e.cause?.message ?? '', Math.round(performance.now() - s) + 'ms'); } };
const rpc = 'https://bsc-testnet-rpc.publicnode.com';
log('isolated', crossOriginIsolated);
const zama = async () => {
  const { ZamaSDK } = await import('@zama-fhe/sdk'), { web } = await import('@zama-fhe/sdk/web'), { createConfig } = await import('@zama-fhe/sdk/viem'), { bscTestnet: z } = await import('@zama-fhe/sdk/chains');
  const account = privateKeyToAccount(generatePrivateKey()), t = http(rpc), chain = { ...z, network: rpc };
  const sdk = new ZamaSDK(createConfig({ chains: [chain], publicClient: createPublicClient({ chain: bscTestnet, transport: t }), walletClient: createWalletClient({ account, chain: bscTestnet, transport: t }), relayers: { [chain.id]: web() } }));
  for (const i of [1, 2]) await step('zama encrypt ' + i, async () => (await sdk.encrypt({ values: [{ type: 'euint64', value: 42n }], contractAddress: '0xbD875FBC6048461f703691793049Da082CeF9e78', userAddress: account.address })).encryptedValues[0]);
};
const nym = async () => {
  const { setupMixTunnel, mixFetch } = await import('@nymproject/mix-fetch');
  await step('nym tunnel', () => setupMixTunnel());
  for (const i of [1, 2, 3]) await step('nym rpc ' + i, async () => (await (await mixFetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"eth_blockNumber","params":[]}' })).json()).result);
};
await Promise.all([step('zama', zama), step('nym', nym)]); log('DONE');
