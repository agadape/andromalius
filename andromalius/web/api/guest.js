// POST { address }: a little test BNB for a wallet without any. The only server code of this site. It logs nothing itself and never sees a key or a ballot.
import { privateKeyToAccount } from 'viem/accounts';
import { give } from './_purse.js';

const key = process.env.PURSE_KEY, account = /^0x[0-9a-f]{64}$/i.test(key ?? '') ? privateKeyToAccount(key) : null;
const reply = ([status, body]) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export async function POST(request) {
  let from = ''; try { from = new URL(request.headers.get('origin')).host; } catch { /* none was sent */ }
  if (!from || from !== request.headers.get('host')) return reply([403, { error: 'origin' }]);
  const text = await request.text(); if (text.length > 200) return reply([400, { error: 'address' }]);
  let address; try { address = JSON.parse(text).address; } catch { /* not JSON */ }
  return reply(await give({ address, ip: request.headers.get('x-real-ip') ?? '', account, rpc: ['https://bsc-testnet-rpc.publicnode.com', 'https://data-seed-prebsc-1-s1.bnbchain.org:8545'] }));
}
