// TEST ONLY, never part of the built site. Stands in for a browser wallet, with the five throwaway testnet wallets.
// Keys stay in this Node process. It signs for BSC testnet only, only for the project's own contracts, and never sends BNB.
import fs from 'node:fs';
import { createWalletClient, http, keccak256 } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';
import { RPC } from '../src/config.js';

const testnet = () => { const env = Object.fromEntries(fs.readFileSync('../../spikes/.env', 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])); return ['TEST_PRIVATE_KEY', 'VOTER2_KEY', 'VOTER3_KEY', 'VOTER4_KEY', 'VOTER5_KEY'].map(k => privateKeyToAccount(env[k])); };
const ALLOWED = ['0x15d2963382c65e200Dc7C0ffc25DD8607D3e834F', '0x52182141685E2C6260f78f2Ae7d1E4C4C532a98B', '0xe4d24A2E48E0d7122FFd7c97ce7F7F374eD73De0', '0x40d5A414C532ffE88B3F8Df6248EbE36a5535660', '0x73a74c3CdCF25FFA80B18CD2E8bA35Ed8EdF9De1', '0xE5f94938790FdCF6856bb8098737927d8754C353', '0x4977f6bCfcE997a29e69738C74B61C80B9abD46b', '0xb7A1F6Ae46739B870326EcbEdEc67aA80c2ea27b', '0x085042B7110743136534F77b13C710CFEd3E9bE8', '0xC0d18e4D811bd4cbd2AADBb1e3e9CA00BF590450', '0x6d74Add17f827011D4350482E2a05eCFF9F589e6', '0x033608162cb02dDCa00B8e750e0C4eC1547b2218'] // each token with its vault and its Seal
 .map(a => a.toLowerCase());
const PASS = ['eth_estimateGas', 'eth_gasPrice', 'eth_getTransactionCount', 'eth_blockNumber', 'eth_call', 'eth_getBlockByNumber', 'eth_maxPriorityFeePerGas', 'eth_feeHistory'];

async function answer(w, method, params = [], free = false) {
  if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [w.account.address];
  if (method === 'eth_chainId') return '0x61';
  if (method === 'eth_sendTransaction') {
    const t = params[0]; if (!free && (!ALLOWED.includes(t.to?.toLowerCase()) || BigInt(t.value ?? 0) !== 0n)) throw new Error('refused by the test wallet');
    const raw = await w.signTransaction(await w.prepareTransactionRequest({ to: t.to, data: t.data, value: BigInt(t.value ?? 0) })), hash = keccak256(raw);
    try { await w.sendRawTransaction({ serializedTransaction: raw }); } catch (e) { if (!/already known|nonce too low/i.test(e.message + e.details)) throw e; } // a retry after a slow answer
    return hash;
  }
  if (PASS.includes(method)) return w.request({ method, params });
  throw new Error('not supported by the test wallet: ' + method);
}

const CLIENT = `{
const n = +(new URLSearchParams(location.search).get('wallet') ?? 0);
if (n) {
  const provider = { on() {}, request: async ({ method, params }) => {
    const r = await fetch('/__wallet/' + n, { method: 'POST', headers: { 'content-type': 'application/json', 'x-test-wallet': '1' }, body: JSON.stringify({ method, params }) }), j = await r.json();
    if (j.error) throw Object.assign(new Error(j.error), { code: -32000 }); return j.result;
  } };
  window.addEventListener('eip6963:requestProvider', () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info: { uuid: 'test' + n, name: 'Test wallet ' + n, icon: '', rdns: 'test' }, provider }) })));
}}`;

/** `free` lifts the limits on what is signed. Only for the private copy of the chain, where the BNB is not real. */
export const walletPlugin = (accounts, url, free = false) => { const W = accounts.map(account => createWalletClient({ account, chain: bscTestnet, transport: http(url, { retryCount: 4, timeout: 90000 }) })), serve = server => serving(server, W, free); return {
  name: 'test-wallet',
  // lets a test seal a ballot while no vote is open
  transform: (code, id) => id.replaceAll('\\', '/').endsWith('/src/chain.js') ? code + '\nglobalThis.testSeal = encrypt;' : null,
  transformIndexHtml: () => [{ tag: 'script', children: CLIENT, injectTo: 'head-prepend' }],
  configureServer: serve, configurePreviewServer: serve,
}; };
export default () => walletPlugin(testnet(), RPC[0]);
function serving(server, W, free) {
    server.middlewares.use('/__wallet/', async (req, res) => {
      res.setHeader('content-type', 'application/json');
      try {
        let b = ''; for await (const c of req) b += c;
        // the custom header makes other sites need a CORS preflight, which is never granted
        if (req.method !== 'POST' || req.headers['x-test-wallet'] !== '1' || !/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host)) throw new Error('refused');
        const w = W[+req.url.replace(/\D/g, '') - 1], { method, params } = JSON.parse(b);
        res.end(JSON.stringify({ result: await answer(w, method, params, free) }, (k, v) => typeof v === 'bigint' ? String(v) : v));
      } catch (e) { res.end(JSON.stringify({ error: (e.shortMessage ?? e.message).slice(0, 200) })); }
    });
}
