import { getNoirWallet } from '@noir-wallet/sdk'; import { isAddress } from 'viem';
const API = 'https://1click.chaindefuser.com/v0', ZEC = 'nep141:zec.omft.near', BNB = 'nep141:bnb.omdep.near', MAX = 2_000_000n, KEY = 'zec-spike';
const $ = id => document.getElementById(id), log = m => { $('log').textContent += `${new Date().toISOString().slice(11, 19)} ${m}\n`; };
let zcash, account, order = JSON.parse(localStorage.getItem(KEY) ?? 'null'); const save = () => localStorage.setItem(KEY, JSON.stringify(order));
const zats = s => { if (!/^\d+(\.\d{1,8})?$/.test(s)) throw Error('Jumlah ZEC tidak valid'); const [a, b = ''] = s.split('.'); return BigInt(a) * 100_000_000n + BigInt(b.padEnd(8, '0')); };
const run = (id, f) => $(id).onclick = async () => { $(id).disabled = true; try { await f(); } catch (e) { log('GAGAL: ' + (e.message ?? e)); if (id !== 'send') $(id).disabled = false; } };
run('connect', async () => {
  const w = getNoirWallet(); if (!w) throw Error('Noir Wallet tidak ditemukan. Pasang ekstensinya, lalu muat ulang halaman.');
  zcash = w.zcash; account = await zcash.connect(); const b = await zcash.getBalance();
  if (!/^t[13]/.test(account.transparent)) throw Error('Wallet bukan mode Mainnet. Ubah di Developer Settings.');
  $('wallet').textContent = `Terhubung. Saldo bisa dipakai: ${b.available} ZEC`; log('wallet terhubung'); $('quote').disabled = !!order?.started;
});
run('quote', async () => {
  const amount = $('amount').value.trim(), to = $('to').value.trim(), z = zats(amount);
  if (z <= 0n || z > MAX) throw Error('Jumlah harus di atas 0 dan maksimal 0.02 ZEC'); if (!isAddress(to)) throw Error('Alamat BSC tidak valid');
  const r = await fetch(API + '/quote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dry: false, swapType: 'EXACT_INPUT', slippageTolerance: 100, originAsset: ZEC, destinationAsset: BNB, amount: String(z), depositType: 'ORIGIN_CHAIN', refundTo: account.transparent, refundType: 'ORIGIN_CHAIN', recipient: to, recipientType: 'DESTINATION_CHAIN', deadline: new Date(Date.now() + 2 * 36e5).toISOString() }) });
  const j = await r.json(); if (!r.ok) throw Error(j.message); const q = j.quote;
  if (!/^t[13]/.test(q.depositAddress) || q.amountIn !== String(z)) throw Error('Jawaban API tidak sesuai permintaan');
  order = { amount, to, deposit: q.depositAddress, out: q.amountOutFormatted, at: Date.now() }; save();
  $('q').textContent = `${amount} ZEC menjadi sekitar ${q.amountOutFormatted} BNB, dikirim ke ${to}`; log('alamat deposit ' + q.depositAddress); $('quote').disabled = false; $('send').disabled = false;
});
run('send', async () => {
  $('quote').disabled = true; if (Date.now() - order.at > 10 * 6e4) { $('quote').disabled = false; throw Error('Harga sudah lebih dari 10 menit. Minta harga lagi.'); }
  order.started = true; save(); // set before the wallet call: an unclear result must never lead to a second payment
  try { order.txid = await zcash.sendTransaction({ to: order.deposit, amount: order.amount, fundingSource: 'shielded' }); save(); log('ZEC txid ' + order.txid); }
  catch (e) { log('Wallet: ' + (e.message ?? e) + '. Cek riwayat di Noir Wallet sebelum mencoba lagi.'); }
  if (order.txid) await fetch(API + '/deposit/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ txHash: order.txid, depositAddress: order.deposit }) }).catch(() => {});
  poll();
});
let last; async function poll() {
  try { const j = await (await fetch(API + '/status?depositAddress=' + order.deposit)).json(); if (j.status !== last) { last = j.status; log('status ' + last); }
    if (['SUCCESS', 'REFUNDED', 'FAILED'].includes(last)) { log('BSC tx ' + JSON.stringify(j.swapDetails?.destinationChainTxHashes ?? [])); log('selesai dalam ' + Math.round((Date.now() - order.at) / 1000) + ' detik sejak minta harga'); localStorage.setItem(KEY + '-done', JSON.stringify(order)); localStorage.removeItem(KEY); return; } } catch (e) { log('cek status gagal, dicoba lagi'); }
  setTimeout(poll, 15000);
}
if (order?.started) { log(`melanjutkan tes sebelumnya: ${order.amount} ZEC ke ${order.deposit} ${order.txid ?? '(txid belum tercatat)'}`); poll(); }
$('reset').onclick = () => { if (order?.started && !confirm('Pastikan di riwayat Noir Wallet bahwa tidak ada pengiriman untuk tes ini. Mulai ulang?')) return; localStorage.removeItem(KEY); location.reload(); };
