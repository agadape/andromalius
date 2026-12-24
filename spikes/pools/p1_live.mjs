import { createPublicClient, http, parseAbi, formatEther } from 'viem';
import { bsc } from 'viem/chains';
const t = p => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout 25s')), 25000))]);
const run = async (n, f) => { const s = Date.now(); try { console.log('OK  ', n, JSON.stringify(await t(f()), (_, v) => typeof v === 'bigint' ? v.toString() : v)?.slice(0, 900), `${Date.now() - s}ms`); } catch (e) { console.log('FAIL', n, (e.shortMessage || e.message).slice(0, 250)); } };
const c = createPublicClient({ chain: bsc, transport: http('https://bsc-rpc.publicnode.com') });
const A = { PoolVault: '0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed', Entrypoint: '0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3', Keystore: '0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71', Relay: '0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461' };
const R = 'https://relayer-v2-prod-149184580131.us-east1.run.app', ASP = 'https://api-v2.0xbow.io';
await Promise.all([
  ...Object.entries(A).map(([n, address]) => run('code ' + n, async () => ((await c.getCode({ address }))?.length ?? 0) / 2)),
  run('vault BNB', async () => formatEther(await c.getBalance({ address: A.PoolVault }))),
  run('MAX_BATCH', () => c.readContract({ address: A.Relay, abi: parseAbi(['function MAX_BATCH() view returns (uint256)']), functionName: 'MAX_BATCH' })),
  run('relayer details', async () => { const r = await fetch(R + '/v1/details'); const j = await r.text(); return [r.status, j.length, j.slice(0, 700)]; }),
  run('relayer CORS', async () => (await fetch(R + '/v1/details', { headers: { origin: 'http://localhost:5173' } })).headers.get('access-control-allow-origin')),
  run('ASP public-key', async () => { const r = await fetch(ASP + '/public-key'); return [r.status, (await r.text()).slice(0, 200)]; }),
  run('sdk import', async () => { const s = await import('@0xbow/privacy-pools-v2-sdk'); return { exports: Object.keys(s).length, deployments: Object.keys(s.DEPLOYMENTS ?? {}), manifest: Object.keys(s.DEFAULT_CIRCUIT_MANIFEST ?? {}) }; }),
]);
process.exit(0);
