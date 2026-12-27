// Everything the page trusts, per chain. Bytecode is compared against these, so a fake token cannot simply claim to be held.
import { bscTestnet } from 'viem/chains';

export const CHAIN = bscTestnet;
export const RPC = ['https://bsc-testnet-rpc.publicnode.com', 'https://data-seed-prebsc-1-s1.bnbchain.org:8545'];
export const EXPLORER = 'https://testnet.bscscan.com';
export const DEMO = '0x15d2963382c65e200Dc7C0ffc25DD8607D3e834F'; // Silver Serpent
export const QUICK = '0x40d5A414C532ffE88B3F8Df6248EbE36a5535660'; // Quick Serpent, one step lasts two minutes
export const SILENT = '0xa3BB1AF1643503449d290F250e47c890eF6B2283'; // Silent Serpent, its creator was away for longer than its five minutes
export const STUBBORN = '0xAa9D49DeB01C2E07C42cB4bb81CDf4194fa82c88'; // Stubborn Serpent, five wallets object to everything
export const DIRECT = '0x3446FBE4fB5A8D71Dd79e8A4665A117B6A155750'; // same launch contracts, no vault
export const COIL_TEMPLATE = '0xFa9FE8e07E8A40F60649fC867F260b847eC10702'; // it makes one copy of The Seal per vault
export const GAP_COIL = '0xF11E5B71E01bE99A0E6535EbDd3118E49B90ff50'; // same calls, but a creator can avoid the count, see SECURITY.md F1
export const FIRST_COIL = '0x590b236A547AE644FEe7152425134F1267F6a206'; // version 1, other voting rules
// Our own copy of OpenFour, see openfour-testnet.json
export const TOKEN_TEMPLATES = ['0x2e2ffb402ecc90a83392e345eb004affdc5e755c'];
export const CORE = '0xb9a687325b36675c9ed7c4a717458d488b7d0b28';
export const TOOLS = '0xae9c5cf76ed6bd62f32821be15756e5c5d0bf2c6';
export const VAULTS = '0x08477C50B5831cc22c33C8efAb8FbC97f3ec5864'; // OpenFour's registry on testnet. It makes every royalty vault, one after another.
export const PRESET = 1778027615723n; // the tax token with a bonding curve
export const WBNB = '0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd';
// OpenFour only accepts a launch that its approver has signed. On BNB Chain that is Four.meme. On our testnet copy it is this key (0xaC46C24789653f8c74ED806CCC660435D41e9B9A).
// It is public on purpose, so that anybody can launch without a server of ours. It owns nothing and can do nothing else.
export const OPEN_APPROVER = '0x27d193235c90fcf3a35dfc8d6016bfaa7507d9cb080238d1398d129655581861';
export const HANDOUT = '0xe4d306bf32fc4da57ba1798cd97cdc751b4cfa9f'; // The Handout, free test tokens. Empty: the page does not offer them.
export const FORWARD_CODE = '0xccdb294b118791ee2af12a75f5bda560ab96f51a3320878bc3ef7fa133266686';
export const FORWARD_BEACON = '0xba624567366c686573d933b3c129733f9f1fe2c1';
// Only for rewinding real tokens. A public BNB Chain mainnet node that keeps old state and answers browsers.
export const ARCHIVE = 'https://bsc-mainnet.public.blastapi.io';
