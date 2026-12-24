// Read-only: what bytecode do the token, its ForwardVault and its Coil really have?
import { createPublicClient, http, keccak256, parseAbi } from 'viem'; const p = createPublicClient({ transport: http('https://bsc-testnet-rpc.publicnode.com', { retryCount: 5 }) });
const A = { token: '0x61D8E3d58eb3B2D8a7568896cC0F09F853784a40', forward: '0xf11CFDADc427d38e1Fcd36aAB064461E5680497A', coil: '0x00e2994Eec2Fec80C3bBD0C885f4BB80c0887EbC' };
for (const [n, a] of Object.entries(A)) { const c = await p.getCode({ address: a }); console.log(n, c.length / 2 - 1, 'bytes', c.length < 200 ? c : keccak256(c)); }
const F = parseAbi(['function template() view returns(address)', 'function clonedVault() view returns(address)', 'function owner() view returns(address)', 'function taxVaultToken() view returns(address)', 'function authorWallet() view returns(address)']);
for (const a of [A.forward, A.coil]) for (const functionName of ['template', 'clonedVault', 'owner', 'taxVaultToken', 'authorWallet']) console.log(a.slice(0, 8), functionName, await p.readContract({ address: a, abi: F, functionName }).catch(() => 'ERR'));
