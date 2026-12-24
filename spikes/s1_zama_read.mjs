import { createPublicClient, http, parseAbi } from 'viem';
import { bscTestnet as z } from '@zama-fhe/sdk/chains';
const c = createPublicClient({ transport: http('https://bsc-testnet-rpc.publicnode.com', { timeout: 15000 }) });
const A = { ACL: z.aclContractAddress, EXEC: '0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08', KMS: z.kmsContractAddress, INPUT: z.inputVerifierContractAddress, REG: z.registryAddress, cUSDC: '0xbD875FBC6048461f703691793049Da082CeF9e78', USDC: '0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC' };
console.log('chain', await c.getChainId(), 'block', await c.getBlockNumber());
await Promise.all(Object.entries(A).map(async ([k, a]) => console.log(k, a, 'bytes', ((await c.getCode({ address: a })) ?? '0x').length / 2 - 1)));
const abi = parseAbi(['function getVersion() view returns (string)', 'function name() view returns (string)', 'function symbol() view returns (string)', 'function decimals() view returns (uint8)']);
for (const [k, fs] of [['ACL', ['getVersion']], ['EXEC', ['getVersion']], ['KMS', ['getVersion']], ['cUSDC', ['name', 'symbol', 'decimals']], ['USDC', ['name', 'symbol', 'decimals']]])
  for (const f of fs) console.log(k, f, await c.readContract({ address: A[k], abi, functionName: f }).catch(e => 'ERR ' + e.shortMessage));
