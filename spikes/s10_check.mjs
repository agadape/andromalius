import fs from 'fs'; import { createPublicClient, http, decodeEventLog } from 'viem'; setTimeout(() => process.exit(2), 55000);
const p = createPublicClient({ transport: http('https://data-seed-prebsc-1-s1.bnbchain.org:8545', { timeout: 15000 }) }), abi = ['SealedVote', 'RoyaltyVault'].flatMap(n => JSON.parse(fs.readFileSync(`vote/${n}.json`)).abi); console.log('chain', await p.getChainId());
let good = 0; const H = [...fs.readFileSync('logs/s10.txt', 'utf8').matchAll(/^OK\s+(.+?) (0x[0-9a-f]{64})/gm)];
for (const [, n, hash] of H) { const r = await p.getTransactionReceipt({ hash }); if (r.status === 'success') good++; if (r.contractAddress) console.log(n, r.contractAddress); for (const l of r.logs) try { const e = decodeEventLog({ abi, data: l.data, topics: l.topics }); console.log(n, '->', e.eventName, JSON.stringify(e.args, (_, v) => typeof v === 'bigint' ? v.toString() : v)); } catch {} }
console.log(good, 'of', H.length, 'transactions succeeded'); process.exit(0);
