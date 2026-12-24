import { createPublicClient, http, toEventSelector } from 'viem'; import fs from 'fs';
setTimeout(() => { console.log('HARD STOP'); process.exit(2); }, 55000);
const src = fs.readFileSync('openfour/src/contracts/token/TaxToken.sol', 'utf8');
const sig = src.match(/event FeeDispatched\(([\s\S]*?)\);/)[1].split(',').map(x => x.trim().split(/\s+/)[0]).join(',');
const topic = toEventSelector(`FeeDispatched(${sig})`); console.log(sig, topic);
for (const u of ['https://bsc-rpc.publicnode.com', 'https://bsc.drpc.org', 'https://1rpc.io/bnb', 'https://bsc-mainnet.public.blastapi.io', 'https://binance.llamarpc.com']) {
  const c = createPublicClient({ transport: http(u, { timeout: 9000, retryCount: 0 }) });
  try { const h = await c.getBlockNumber(); console.log(u, 'head', h);
    for (const n of [2000n, 200n]) { const s = performance.now(); const r = await c.request({ method: 'eth_getLogs', params: [{ fromBlock: '0x' + (h - n).toString(16), toBlock: '0x' + h.toString(16), topics: [topic] }] }).catch(e => (e.details ?? e.message).slice(0, 110)); console.log('  range', n, Array.isArray(r) ? `${r.length} logs, ${new Set(r.map(l => l.address)).size} tokens` : r, Math.round(performance.now() - s) + 'ms'); if (Array.isArray(r)) { if (r[0]) console.log('  sample', r[0].address, r[0].data); break; } }
  } catch (e) { console.log(u, 'ERR', (e.details ?? e.message).slice(0, 90)); }
}
process.exit(0);
