import fs from 'fs'; process.loadEnvFile('.env');
import { createPublicClient, createWalletClient, http, encodeFunctionData, getContractAddress, parseEther, toHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts'; import { bscTestnet } from 'viem/chains';
import { ZamaSDK } from '@zama-fhe/sdk'; import { node } from '@zama-fhe/sdk/node'; import { createConfig } from '@zama-fhe/sdk/viem'; import { bscTestnet as z } from '@zama-fhe/sdk/chains';
setTimeout(() => { console.log('HARD STOP 85s'); process.exit(2); }, 85000);
const rpc = 'https://bsc-testnet-rpc.publicnode.com', account = privateKeyToAccount(process.env.TEST_PRIVATE_KEY), t = () => performance.now();
const publicClient = createPublicClient({ chain: bscTestnet, transport: http(rpc, { timeout: 20000 }) }), walletClient = createWalletClient({ account, chain: bscTestnet, transport: http(rpc) });
const chain = { ...z, network: rpc };
const sdk = new ZamaSDK(createConfig({ chains: [chain], publicClient, walletClient, relayers: { [chain.id]: node() } }));
console.log('balance', await publicClient.getBalance({ address: account.address }));
const contract = getContractAddress({ from: account.address, nonce: BigInt(await publicClient.getTransactionCount({ address: account.address })) });
for (const v of [1234n, 5n]) { const s = t(); const r = await sdk.encrypt({ values: [{ type: 'euint64', value: v }], contractAddress: contract, userAddress: account.address }); console.log('encrypt ok', r.encryptedValues[0], 'proof bytes', r.inputProof.length / 2 - 1, Math.round(t() - s) + 'ms'); globalThis.enc = r; }
const { abi, bytecode } = JSON.parse(fs.readFileSync('Vault.json'));
const data = encodeFunctionData({ abi, functionName: 'deposit', args: [enc.encryptedValues[0], enc.inputProof] });
try {
  const [b] = await publicClient.request({ method: 'eth_simulateV1', params: [{ blockStateCalls: [{ stateOverrides: { [account.address]: { balance: toHex(parseEther('1')) } }, calls: [{ from: account.address, data: bytecode }, { from: account.address, to: contract, data }] }], traceTransfers: false }, 'latest'] });
  b.calls.forEach((c, i) => console.log(['SIMULATED deploy', 'SIMULATED deposit'][i], c.status, 'gas', parseInt(c.gasUsed), 'logs', c.logs?.length, c.error ?? ''));
} catch (e) { console.log('simulate FAIL', e.shortMessage, e.details); }
process.exit(0);
