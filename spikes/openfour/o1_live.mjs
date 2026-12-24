import { createRequire } from 'module';
const { createPublicClient, http } = createRequire('C:/BNB Privacy/spikes/pools/x.js')('viem');
const c = createPublicClient({ transport: http('https://bsc-testnet-rpc.publicnode.com') });
for (const [n, address] of Object.entries({ core: '0xd6DAC7815A3B007822E0829bcDB3f193041285Db', registry: '0xE5014c0616e528B0ABF7CC120A58032c1FbE7060' })) {
  const code = await c.getCode({ address }); console.log(n, address, 'code bytes', ((code?.length ?? 2) - 2) / 2);
}
const head = await c.getBlockNumber(); let n = 0, last = null;
const rs = await Promise.all([0n, 1n, 2n, 3n].map(i => c.getLogs({ address: '0xd6DAC7815A3B007822E0829bcDB3f193041285Db', fromBlock: head - (i + 1n) * 9000n, toBlock: head - i * 9000n }).catch(e => 'ERR ' + e.message.slice(0, 80))));
rs.forEach(r => typeof r === 'string' ? console.log(r) : (n += r.length, r.length && (last ??= r.at(-1).transactionHash)));
console.log('chain', await c.getChainId(), 'core logs in last 36000 blocks:', n, 'latest tx', last);
