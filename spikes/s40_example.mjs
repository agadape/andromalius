// S40: public facts about one of our own test voters on STAND, shown on the page as a real example. Read only; prints addresses, never keys.
process.loadEnvFile(new URL('./.env', import.meta.url));
import { createPublicClient, http, parseAbi } from 'viem'; import { privateKeyToAccount } from 'viem/accounts';
const S = '0x033608162cb02dDCa00B8e750e0C4eC1547b2218', c = createPublicClient({ transport: http('https://bsc-testnet-rpc.publicnode.com') });
const abi = parseAbi(['struct Seat { uint64 locked; uint64 counted; bytes32 objects; uint256 rewardMark; }', 'function seatOf(address) view returns (Seat)']);
for (const n of [2, 3, 4, 5]) { const k = process.env[`VOTER${n}_KEY`]; if (!k) continue; const a = privateKeyToAccount(k.startsWith('0x') ? k : '0x' + k).address, s = await c.readContract({ address: S, abi, functionName: 'seatOf', args: [a] }); console.log(n, a, 'locked', String(s.locked), 'ballot', s.objects); }
