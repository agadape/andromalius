import { createPublicClient, http, formatEther } from 'viem';
const c = createPublicClient({ transport: http('https://bsc-testnet-rpc.publicnode.com') });
console.log('tBNB', formatEther(await c.getBalance({ address: '0x7Bb432c270C003aEC5028676d24Ba158Af3e75c3' })));
