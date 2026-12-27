// Gives a new wallet enough test BNB to vote a few times or launch one token. BSC testnet only, and never more than the purse holds.
import { createPublicClient, createWalletClient, fallback, http, isAddress, parseEther } from 'viem';
import { bscTestnet } from 'viem/chains';

export const GIFT = parseEther('0.001'), ENOUGH = parseEther('0.0002'), PER_HOUR = 6;
const HOUR = 3600e3, asked = new Map(); // address on the internet => times, only in memory and only for an hour
let line = Promise.resolve(); // one gift after another, so that two of them never use the same number

/** Returns [status, body]. `account` signs, `ip` is only counted, `rpc` is one node or several to try in turn. */
export async function give({ address, ip, account, rpc, now = Date.now(), tries = 3 }) {
  if (typeof address !== 'string' || !isAddress(address)) return [400, { error: 'address' }];
  if (!account) return [503, { error: 'closed' }];
  for (const [k, v] of asked) if (now - v.at(-1) > HOUR) asked.delete(k);
  const times = (asked.get(ip) ?? []).filter(t => now - t < HOUR); if (times.length >= PER_HOUR) return [429, { error: 'busy' }];
  const nodes = [rpc].flat().map(u => http(u, { retryCount: tries, timeout: 8000 })), chain = bscTestnet, pub = createPublicClient({ chain, transport: fallback(nodes) });
  asked.set(ip, [...times, now]);
  const job = line.then(async () => {
    if (await pub.getChainId() !== bscTestnet.id) return [503, { error: 'closed' }];
    const [theirs, ours] = await Promise.all([pub.getBalance({ address }), pub.getBalance({ address: account.address })]);
    if (theirs >= ENOUGH) return [409, { error: 'enough' }];
    if (ours < GIFT + ENOUGH) return [503, { error: 'empty' }];
    for (let i = 0; ; i++) try { const transport = nodes[i % nodes.length]; // a node with a full queue answers questions and still refuses every payment
      return [200, { hash: await createWalletClient({ account, chain, transport }).sendTransaction({ to: address, value: GIFT, gas: 21000n, nonce: await createPublicClient({ chain, transport }).getTransactionCount({ address: account.address, blockTag: 'pending' }) }) }]; } // a contract would need more gas, and gets nothing
    catch (e) { if (i >= tries) return [503, { error: 'retry' }]; await new Promise(r => setTimeout(r, 1200)); }
  }).catch(() => [503, { error: 'retry' }]);
  line = job; return job;
}
