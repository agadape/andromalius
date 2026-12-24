// S49: opens our OpenFour copy on BSC testnet to every creator. Deploys and fills The Handout, then lets the page's public key approve launches.
// Every step is checked before the next one. Give the address of The Handout as an argument to continue after a stop. Never prints a key.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const web = new URL('../andromalius/web/', import.meta.url), req = createRequire(new URL('package.json', web)), get = m => import(pathToFileURL(req.resolve(m)).href);
const { createPublicClient, createWalletClient, http, parseAbi } = await get('viem'), { privateKeyToAccount } = await get('viem/accounts'), { bscTestnet: chain } = await get('viem/chains');
const config = await import(new URL('src/config.js', web));
const key = fs.readFileSync(new URL('.env', import.meta.url), 'utf8').match(/^TEST_PRIVATE_KEY=(\S+)/m)[1], account = privateKeyToAccount(key.startsWith('0x') ? key : '0x' + key);
const transport = http('https://data-seed-prebsc-1-s1.bnbchain.org:8545', { retryCount: 4 }), pub = createPublicClient({ chain, transport, pollingInterval: 1000 }), us = createWalletClient({ account, chain, transport });
const abi = parseAbi(['function owner() view returns (address)', 'function signer() view returns (address)', 'function setSigner(address)', 'function transfer(address,uint256) returns (bool)', 'function balanceOf(address) view returns (uint256)', 'function totalSupply() view returns (uint256)']);
const read = (address, functionName, args = []) => pub.readContract({ address, abi, functionName, args }), must = (ok, what) => { if (!ok) { console.error('STOP:', what); process.exit(1); } console.log('ok:', what); };
const gasPrice = 200000000n, sent = async (hash, what) => { console.log(what, hash); const r = await pub.waitForTransactionReceipt({ hash, timeout: 60000, confirmations: 2 }); must(r.status === 'success', what + ' confirmed'); return r; };
const call = async (address, functionName, args, what) => { const { request } = await pub.simulateContract({ account, address, abi, functionName, args }); return sent(await us.writeContract({ ...request, gasPrice, type: 'legacy' }), what); };

must(await pub.getChainId() === 97, 'this is BSC testnet');
must((await read(config.CORE, 'owner')) === account.address, 'we own the OpenFour copy');
const out = JSON.parse(fs.readFileSync(new URL('../andromalius/contracts/out/TheHandout.sol/TheHandout.json', import.meta.url)));
const handout = process.argv[2] ?? (await sent(await us.deployContract({ abi: out.abi, bytecode: out.bytecode.object, gasPrice, type: 'legacy' }), 'deploy The Handout')).contractAddress;
console.log('handout', handout); must(await pub.getCode({ address: handout }) === out.deployedBytecode.object, 'its code on chain equals our build');
// Public nodes can answer from a block that is a moment old, so a value gets some time to arrive.
const becomes = async (want, ...q) => { for (let i = 0; i < 10; i++) { if (await read(...q) === want) return true; await new Promise(ok => setTimeout(ok, 1500)); } return false; };
const amount = 3_000_000_000n * 10n ** 18n;
for (const token of [config.DEMO, config.QUICK]) {
  const has = await read(token, 'balanceOf', [handout]); if (has < amount) await call(token, 'transfer', [handout, amount - has], 'fill ' + token);
  must(await becomes(amount, token, 'balanceOf', [handout]), 'holds 3 billion of ' + token);
}
const approver = privateKeyToAccount(config.OPEN_APPROVER).address; must(approver !== account.address && await pub.getBalance({ address: approver }) === 0n, 'the approver is a separate, empty wallet');
if (await read(config.CORE, 'signer') !== approver) await call(config.CORE, 'setSigner', [approver], 'change the approver');
must(await becomes(approver, config.CORE, 'signer'), 'launches are approved by ' + approver); must(await read(config.CORE, 'owner') === account.address, 'we still own the copy');
