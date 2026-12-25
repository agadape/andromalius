// Makes the purse that fills guest wallets (once), and tops it up from the test wallet. BSC testnet only. Keys stay in .env and are never printed.
// node s57_purse.mjs <tBNB the purse should hold>
import { readFileSync, appendFileSync } from 'node:fs';
import { createPublicClient, createWalletClient, http, parseEther, formatEther } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';
const file = new URL('.env', import.meta.url), want = parseEther(process.argv[2] ?? '0');
if (want > parseEther('0.06')) throw Error('more than agreed');
const read = name => readFileSync(file, 'utf8').match(new RegExp(`^${name}=(0x[0-9a-fA-F]{64})\\s*$`, 'm'))?.[1];
if (!read('GUEST_PURSE_KEY')) appendFileSync(file, `${readFileSync(file, 'utf8').endsWith('\n') ? '' : '\n'}GUEST_PURSE_KEY=${generatePrivateKey()}\n`);
const from = privateKeyToAccount(read('TEST_PRIVATE_KEY')), purse = privateKeyToAccount(read('GUEST_PURSE_KEY')).address;
const transport = http('https://bsc-testnet-rpc.publicnode.com'), pub = createPublicClient({ chain: bscTestnet, transport });
if (await pub.getChainId() !== 97) throw Error('not BSC testnet');
const has = await pub.getBalance({ address: purse });
if (has < want) {
  const hash = await createWalletClient({ account: from, chain: bscTestnet, transport }).sendTransaction({ to: purse, value: want - has });
  console.log('sent', formatEther(want - has), hash, (await pub.waitForTransactionReceipt({ hash })).status);
}
console.log('purse', purse, formatEther(await pub.getBalance({ address: purse })), '| test wallet', from.address, formatEther(await pub.getBalance({ address: from.address })));
