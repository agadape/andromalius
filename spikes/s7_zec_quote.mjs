import { createHash, randomBytes } from 'crypto';
const A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz', sha = b => createHash('sha256').update(b).digest();
const b58c = b => { b = Buffer.concat([b, sha(sha(b)).subarray(0, 4)]); let n = BigInt('0x' + b.toString('hex')), s = ''; while (n) { s = A[Number(n % 58n)] + s; n /= 58n; } return s; };
const t1 = b58c(Buffer.concat([Buffer.from([0x1c, 0xb8]), randomBytes(20)])); // unspendable placeholder; dry quotes only
const evm = '0x7Bb432c270C003aEC5028676d24Ba158Af3e75c3', ZEC = 'nep141:zec.omft.near', USDT = 'nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near', BNB = 'nep141:bnb.omdep.near';
const q = async (name, o) => { const s = performance.now(); const r = await fetch('https://1click.chaindefuser.com/v0/quote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dry: true, swapType: 'EXACT_INPUT', slippageTolerance: 100, depositType: 'ORIGIN_CHAIN', refundType: 'ORIGIN_CHAIN', recipientType: 'DESTINATION_CHAIN', deadline: new Date(Date.now() + 36e5).toISOString(), ...o }) }); const j = await r.json(); console.log(name, r.status, Math.round(performance.now() - s) + 'ms', j.quote ? `${j.quote.amountInFormatted} -> ${j.quote.amountOutFormatted} (~${j.quote.timeEstimate}s, usd ${j.quote.amountInUsd} -> ${j.quote.amountOutUsd})` : JSON.stringify(j).slice(0, 250)); };
await q('ZEC->USDT.bsc 0.1', { originAsset: ZEC, destinationAsset: USDT, amount: '10000000', refundTo: t1, recipient: evm });
await q('ZEC->BNB.bsc 0.01', { originAsset: ZEC, destinationAsset: BNB, amount: '1000000', refundTo: t1, recipient: evm });
await q('ZEC->BNB.bsc 0.002', { originAsset: ZEC, destinationAsset: BNB, amount: '200000', refundTo: t1, recipient: evm });
await q('CONF basic ZEC->USDT', { originAsset: ZEC, destinationAsset: USDT, amount: '1000000', refundTo: t1, recipient: evm, confidentiality: 'basic' });
await q('CONF advanced ZEC->USDT', { originAsset: ZEC, destinationAsset: USDT, amount: '1000000', refundTo: t1, recipient: evm, confidentiality: 'advanced' });
await q('ZEC->BNB 0.005', { originAsset: ZEC, destinationAsset: BNB, amount: '500000', refundTo: t1, recipient: evm });
await q('USDT.bsc->ZEC(t) 20', { originAsset: USDT, destinationAsset: ZEC, amount: '20000000000000000000', refundTo: evm, recipient: t1 });
// Non-dry: reserves a deposit address, moves no funds. Never send to it: refundTo is a placeholder.
const r = await fetch('https://1click.chaindefuser.com/v0/quote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dry: false, swapType: 'EXACT_INPUT', slippageTolerance: 100, depositType: 'ORIGIN_CHAIN', refundType: 'ORIGIN_CHAIN', recipientType: 'DESTINATION_CHAIN', deadline: new Date(Date.now() + 36e5).toISOString(), originAsset: ZEC, destinationAsset: BNB, amount: '500000', refundTo: t1, recipient: evm }) }), j = await r.json();
console.log('NON-DRY', r.status, j.quote ? { deposit: j.quote.depositAddress, out: j.quote.amountOutFormatted, deadline: j.quote.deadline, refundFee: j.quote.refundFee } : j);
if (j.quote) { const s = await fetch('https://1click.chaindefuser.com/v0/status?depositAddress=' + j.quote.depositAddress); console.log('STATUS', s.status, (await s.json()).status); }
