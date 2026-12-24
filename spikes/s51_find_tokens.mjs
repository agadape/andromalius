// S51: can a page without a server find every token launched on our OpenFour copy? Two ways, read only.
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const web = new URL('../andromalius/web/', import.meta.url), req = createRequire(new URL('package.json', web)), get = m => import(pathToFileURL(req.resolve(m)).href);
const { createPublicClient, http, parseAbi, parseAbiItem, getContractAddress } = await get('viem'); const c = await import(new URL('src/config.js', web));
const ev = parseAbiItem('event TokenCreated(uint256 requestId, uint256 indexed presetId, address indexed creator, address indexed token, string name, string symbol, uint256 maxSupply, uint256 saleAmount, uint256 raiseAmount, uint256 initialPrice, address quoteAsset, address vault, address curveModule, address tradeModule, address migrateModule, address customData, address tokenModule, string tokenMetaUri, uint256 flags, bytes encodedTags)');
await Promise.all([...c.RPC, 'https://data-seed-prebsc-2-s1.bnbchain.org:8545', 'https://bsc-testnet.drpc.org', 'https://bsc-testnet.public.blastapi.io'].map(async url => {
  const pub = createPublicClient({ transport: http(url, { timeout: 12000, retryCount: 0 }) }); let out = '';
  try { const to = await pub.getBlockNumber(); for (const span of [5000n, 45000n, 400000n]) { const t = Date.now(); try { const l = await pub.getLogs({ address: c.CORE, event: ev, fromBlock: to - span, toBlock: to }); out += `\n  last ${span}: ${l.length} launches, ${Date.now() - t} ms`; } catch (e) { out += `\n  last ${span}: ${(e.details ?? e.shortMessage ?? '').slice(0, 110)}`; } } } catch (e) { out = ' no answer'; }
  console.log(new URL(url).host + out);
}));
const pub = createPublicClient({ transport: http(c.RPC[1], { retryCount: 3 }) }), T = parseAbi(['function founder() view returns (address)']), F = parseAbi(['function clonedVault() view returns (address)']), M = parseAbi(['function tokens(address) view returns (uint32, address, uint256, address, string, string, uint256, uint256, uint256, address, address, address, address, address, address, address, uint256, bool, bool, bool)']);
for (const token of [c.DEMO, c.QUICK, c.DIRECT]) {
  const deal = await pub.readContract({ address: c.CORE, abi: M, functionName: 'tokens', args: [token] }), founder = await pub.readContract({ address: token, abi: T, functionName: 'founder' }), coil = await pub.readContract({ address: founder, abi: F, functionName: 'clonedVault' }).catch(() => null);
  const makers = [...new Set([c.CORE, founder, token, ...deal.filter(x => /^0x[0-9a-fA-F]{40}$/.test(String(x)))])], seen = {};
  for (const m of makers) { const n = await pub.getTransactionCount({ address: m }); for (let i = 1; i <= Math.min(n, 400); i++) { const a = getContractAddress({ from: m, nonce: BigInt(i) }); if (a === token) seen.token = [m, i, n]; if (a === founder) seen.forward = [m, i, n]; if (coil && a === coil) seen.coil = [m, i, n]; } }
  console.log(token, JSON.stringify(seen));
}
