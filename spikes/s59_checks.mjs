// S59: the faster check still refuses everything it refused before. Reads public testnet only. node s59_checks.mjs
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const web = new URL('../andromalius/web/', import.meta.url), { createServer } = await import(pathToFileURL(createRequire(new URL('package.json', web)).resolve('vite')).href.replace('index.cjs', 'dist/node/index.js'));
const server = await createServer({ root: web.pathname.slice(1).replaceAll('%20', ' '), server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const fresh = async () => { server.moduleGraph.invalidateAll(); return server.ssrLoadModule('/src/chain.js'); }, C = await server.ssrLoadModule('/src/config.js');
const real = (await (await fresh()).held()).tokens, silver = real.find(t => t.token === C.DEMO), quick = real.find(t => t.token === C.QUICK), kind = t => t.ok ? (t.gap ? 'held, old contracts' : 'held') : t.why;
if (await fresh() === await fresh()) throw Error('answers of an earlier check would be reused'); let bad = 0; const is = (what, got, want) => { if (got !== want) bad++; console.log(got === want ? 'ok  ' : 'BAD ', what, '->', got); };
const vault = async t => (await (await fresh()).pub.readContract({ address: t.token, abi: [{ type: 'function', name: 'founder', inputs: [], outputs: [{ type: 'address' }], stateMutability: 'view' }], functionName: 'founder' }));
const S = { vault: await vault(silver), coil: silver.coil }, look = async (a, g) => kind(await (await fresh()).inspect(a, g));
for (const [what, a, g, want] of [['Silver Serpent', C.DEMO, undefined, 'held'], ['Silver Serpent, right guess', C.DEMO, S, 'held'], ['Silver Serpent, guess of another vault', C.DEMO, { vault: await vault(quick), coil: quick.coil }, 'held'],
  ['Silver Serpent, right vault and wrong coil', C.DEMO, { vault: S.vault, coil: quick.coil }, 'held'], ['token without a vault', C.DIRECT, undefined, 'direct'], ['token without a vault, with the guess of a real one', C.DIRECT, S, 'direct'],
  ['a contract that is no token', C.CORE, S, 'unknown'], ['The Coil itself', C.COIL_TEMPLATE, S, 'unknown'], ['an empty address', '0x000000000000000000000000000000000000dEaD', S, 'empty'], ['not an address', '0x12', S, 'address']]) is(what, await look(a, g).catch(e => e.message), want);
const n = await fresh(), wrong = await n.inspect(C.DEMO, { vault: await vault(quick), coil: quick.coil }); is('a wrong guess does not change the vault', wrong.coil, silver.coil); is('a wrong guess does not change The Seal', wrong.seal, silver.seal);
await n.inspect(C.DIRECT); is('a refused token is asked again', kind(await n.inspect(C.DIRECT)), 'direct');
console.log(real.length, 'held tokens:', real.map(t => `${t.symbol} ${kind(t)}`).join(', ')); console.log(bad ? `${bad} BAD` : 'all as expected'); await server.close(); process.exit(bad ? 1 : 0);
