// S37: finds the transactions of round 6 and says who sent each one. Read only.
import { createPublicClient, http, formatEther } from 'viem';
const c = createPublicClient({ transport: http('https://bsc-testnet-rpc.publicnode.com') }), n = await c.getBlockNumber(), seen = new Map();
for (const address of ['0x6d74Add17f827011D4350482E2a05eCFF9F589e6', '0x033608162cb02dDCa00B8e750e0C4eC1547b2218']) for (const l of await c.getLogs({ address, fromBlock: n - 4000n, toBlock: n })) seen.set(l.transactionHash, l.blockNumber);
const all = await Promise.all([...seen].sort((a, b) => Number(a[1] - b[1])).map(async ([h, b]) => { const [t, r] = await Promise.all([c.getTransaction({ hash: h }), c.getTransactionReceipt({ hash: h })]); return `${b} ${h} from ${t.from} ${r.status} gas ${r.gasUsed} fee ${formatEther(r.gasUsed * r.effectiveGasPrice)} call ${t.input.slice(0, 10)}`; }));
console.log(all.join('\n'));
