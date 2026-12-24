// S51b: which contract makes the ForwardVaults, and can their addresses be worked out from its counter?
import fs from 'node:fs'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const web = new URL('../andromalius/web/', import.meta.url), req = createRequire(new URL('package.json', web)), get = m => import(pathToFileURL(req.resolve(m)).href);
const { createPublicClient, http, parseAbi, getContractAddress, getAddress } = await get('viem'); const c = await import(new URL('src/config.js', web));
const pub = createPublicClient({ transport: http(c.RPC[1], { retryCount: 3, timeout: 9000 }) }), T = parseAbi(['function founder() view returns (address)']);
const book = fs.readFileSync(new URL('./openfour/src/developer/fork-deploy/out/fork-deployment.json', import.meta.url), 'utf8'), all = [...new Set((book.match(/0x[0-9a-fA-F]{40}\b/g) ?? []).map(a => getAddress(a.toLowerCase())))];
const want = Object.fromEntries(await Promise.all([['SILVER', c.DEMO], ['QUICK', c.QUICK]].map(async ([n, t]) => [await pub.readContract({ address: t, abi: T, functionName: 'founder' }), n + ' vault'])));
want[c.DEMO] = 'SILVER token'; want[c.QUICK] = 'QUICK token'; console.log('known contracts', all.length, 'looking for', want);
await Promise.all(all.map(async m => { const n = await pub.getTransactionCount({ address: m }); if (n > 1) console.log(m, 'has made', n - 1); for (let i = 1; i < Math.min(n, 2000); i++) { const a = getContractAddress({ from: m, nonce: BigInt(i) }); if (want[a]) console.log('FOUND', want[a], 'made by', m, 'at', i, 'of', n - 1, '|', book.split('\n').find(l => l.toLowerCase().includes(m.toLowerCase()))?.trim()); } }));
