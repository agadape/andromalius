// Asks the live Zama relayer to open values that other testnet contracts already marked as public, then checks the KMS signatures on BSC testnet.
import { createPublicClient, http, parseAbi, parseAbiItem } from 'viem'; import { bscTestnet } from 'viem/chains';
import { ZamaSDK } from '@zama-fhe/sdk'; import { node } from '@zama-fhe/sdk/node'; import { createConfig } from '@zama-fhe/sdk/viem'; import { bscTestnet as z } from '@zama-fhe/sdk/chains';
import { createWalletClient } from 'viem'; import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
setTimeout(() => { console.log('HARD STOP 85s'); process.exit(2); }, 85000);
const rpc = 'https://bsc-testnet-rpc.publicnode.com', transport = http(rpc, { timeout: 20000 });
const publicClient = createPublicClient({ chain: bscTestnet, transport }), walletClient = createWalletClient({ account: privateKeyToAccount(generatePrivateKey()), chain: bscTestnet, transport });
const event = parseAbiItem('event AllowedForDecryption(address indexed caller, bytes32[] handlesList)');
const head = await publicClient.getBlockNumber(); let logs = [];
for (let i = 0n; i < 40n && logs.length < 6; i += 8n) {
  const parts = await Promise.all([...Array(8).keys()].map(k => publicClient.getLogs({ address: z.aclContractAddress, event, fromBlock: head - (i + BigInt(k) + 1n) * 5000n + 1n, toBlock: head - (i + BigInt(k)) * 5000n }).catch(e => (console.log('getLogs', e.shortMessage ?? e.message), []))));
  logs.push(...parts.flat());
}
logs.sort((a, b) => Number(b.blockNumber - a.blockNumber));
console.log('head', head, 'public-decryption events found', logs.length, 'distinct contracts', new Set(logs.map(l => l.args.caller)).size);
const chain = { ...z, network: rpc }, sdk = new ZamaSDK(createConfig({ chains: [chain], publicClient, walletClient, relayers: { [chain.id]: node() } }));
for (const l of logs.slice(0, 3)) {
  const s = performance.now(), h = l.args.handlesList;
  try {
    const r = await sdk.decryption.decryptPublicValues(h); const ms = Math.round(performance.now() - s);
    console.log('DECRYPTED', 'contract', l.args.caller, 'tx', l.transactionHash, JSON.stringify(r.clearValues, (_, v) => typeof v === 'bigint' ? v.toString() : v), ms + 'ms');
    const ok = await publicClient.simulateContract({ address: z.kmsContractAddress, abi: parseAbi(['function verifyDecryptionEIP712KMSSignatures(bytes32[] handlesList, bytes decryptedResult, bytes decryptionProof) returns (bool)']), functionName: 'verifyDecryptionEIP712KMSSignatures', args: [h, r.abiEncodedClearValues, r.decryptionProof] }).then(x => x.result, e => 'ERR ' + e.shortMessage);
    console.log('  signatures accepted by KMS contract:', ok);
  } catch (e) { console.log('FAIL', l.transactionHash, (e.shortMessage ?? e.message).slice(0, 250)); }
}
process.exit(0);
