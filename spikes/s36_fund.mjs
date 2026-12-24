// S36: give a tester 1% of STAND and a little test BNB. Testnet only, checked by chain id.
process.loadEnvFile(new URL('./.env', import.meta.url));
import { createPublicClient, createWalletClient, http, parseAbi, formatEther, parseEther, getAddress, isAddress } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';
const to = process.argv[2]; if (!isAddress(to, { strict: true })) throw new Error('bad checksum');
const T = '0xC0d18e4D811bd4cbd2AADBb1e3e9CA00BF590450', abi = parseAbi(['function balanceOf(address) view returns(uint256)', 'function transfer(address,uint256) returns(bool)']);
const k = process.env.TEST_PRIVATE_KEY, account = privateKeyToAccount(k.startsWith('0x') ? k : '0x' + k), transport = http('https://bsc-testnet-rpc.publicnode.com');
const pub = createPublicClient({ chain: bscTestnet, transport }), w = createWalletClient({ account, chain: bscTestnet, transport });
if (await pub.getChainId() !== 97) throw new Error('not testnet');
const show = async l => console.log(l, 'tBNB', formatEther(await pub.getBalance({ address: to })), 'STAND', formatEther(await pub.readContract({ address: T, abi, functionName: 'balanceOf', args: [to] })), 'code', await pub.getCode({ address: to }) ?? 'none');
await show('before'); console.log('from', account.address);
if (process.argv[3] === 'send') {
  const want = 100_000_000n * 10n ** 18n;
  if (await pub.readContract({ address: T, abi, functionName: 'balanceOf', args: [to] }) < want) { const h = await w.writeContract({ address: T, abi, functionName: 'transfer', args: [to, want] }); console.log('token', h, (await pub.waitForTransactionReceipt({ hash: h })).status); }
  if (await pub.getBalance({ address: to }) < parseEther('0.005')) { const h = await w.sendTransaction({ to, value: parseEther('0.01') }); console.log('gas', h, (await pub.waitForTransactionReceipt({ hash: h })).status); }
  await new Promise(r => setTimeout(r, 3000)); await show('after');
}
