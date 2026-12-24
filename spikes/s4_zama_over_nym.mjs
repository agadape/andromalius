import process from 'process'; process.loadEnvFile('.env');
import { setupMixTunnel, mixFetch } from '@nymproject/mix-fetch';
import { createPublicClient, createWalletClient, http } from 'viem'; import { privateKeyToAccount } from 'viem/accounts'; import { bscTestnet } from 'viem/chains';
import { ZamaSDK } from '@zama-fhe/sdk'; import { node } from '@zama-fhe/sdk/node'; import { createConfig } from '@zama-fhe/sdk/viem'; import { bscTestnet as z } from '@zama-fhe/sdk/chains';
const out = (...a) => console.log('##', ...a), t = () => performance.now();
setTimeout(() => { out('HARD STOP'); process.exit(2); }, 170000);
const flows = [], real = globalThis.fetch;
const MODE = process.argv[2]; const isKey = u => !/relayer|publicnode/.test(u.host);
let s = t(); if (MODE !== 'direct') await setupMixTunnel(); out('tunnel', Math.round(t() - s) + 'ms');
// every fetch goes through the mixnet; failures are never retried in the clear
globalThis.fetch = async (u, i) => { const url = new URL(u.url ?? u), a = t(), clear = MODE === 'direct' || (MODE === 'split' && isKey(url)); const id = [clear ? 'CLEAR' : 'MIX', i?.method ?? 'GET', url.host + url.pathname.slice(0, 60)]; out('start', ...id, 'req', i?.body?.length ?? 0); try { const r = await (clear ? real : mixFetch)(u, i); const b = await r.arrayBuffer(); out('done ', ...id, r.status, 'bytes', b.byteLength, Math.round(t() - a) + 'ms'); return new Response([204, 304].includes(r.status) ? null : b, { status: r.status, headers: r.headers }); } catch (e) { out('fail ', ...id, String(e.message ?? e), Math.round(t() - a) + 'ms'); throw e; } };
const account = privateKeyToAccount(process.env.TEST_PRIVATE_KEY), rpc = 'https://bsc-testnet-rpc.publicnode.com', tr = http(rpc, { timeout: 60000 }), chain = { ...z, network: rpc };
const sdk = new ZamaSDK(createConfig({ chains: [chain], publicClient: createPublicClient({ chain: bscTestnet, transport: tr }), walletClient: createWalletClient({ account, chain: bscTestnet, transport: tr }), relayers: { [chain.id]: node() } }));
s = t(); try { const r = await sdk.encrypt({ values: [{ type: 'euint64', value: 42n }], contractAddress: '0xbD875FBC6048461f703691793049Da082CeF9e78', userAddress: account.address }); out('encrypt OK mode', MODE, r.encryptedValues[0], Math.round(t() - s) + 'ms'); } catch (e) { out('encrypt FAIL', e.message, e.cause?.message, Math.round(t() - s) + 'ms'); }
process.exit(0);
