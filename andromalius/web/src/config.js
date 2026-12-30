// Everything the page trusts, per chain. Bytecode is compared against these, so a fake token cannot simply claim to be held.
import { bscTestnet } from 'viem/chains';

export const CHAIN = bscTestnet;
export const RPC = ['https://bsc-testnet-rpc.publicnode.com', 'https://data-seed-prebsc-1-s1.bnbchain.org:8545'];
export const EXPLORER = 'https://testnet.bscscan.com';
export const DEMO = '0xb6355697dCF5A3B1f7eDF66880D80418e3904Cc6'; // Ember Serpent, seven-day steps, releases only while it is traded
export const ASH = '0x46268B1A4287300A442F0eFeB090936832E78b5C'; // Ash Serpent, two-minute steps, its trading stopped
export const SILVER = '0x15d2963382c65e200Dc7C0ffc25DD8607D3e834F'; // Silver Serpent. This one and the next three have the earlier version of the vault
export const QUICK = '0x40d5A414C532ffE88B3F8Df6248EbE36a5535660'; // Quick Serpent, one step lasts two minutes
export const SILENT = '0xa3BB1AF1643503449d290F250e47c890eF6B2283'; // Silent Serpent, its creator was away for longer than its five minutes
export const STUBBORN = '0xAa9D49DeB01C2E07C42cB4bb81CDf4194fa82c88'; // Stubborn Serpent, five wallets object to everything
export const DIRECT = '0x3446FBE4fB5A8D71Dd79e8A4665A117B6A155750'; // same launch contracts, no vault
// Where the royalty of these six goes. Only a shortcut: the page asks for all parts at once instead of one after another, and drops the hint unless the chain says the same.
export const HINTS = { [DEMO]: { vault: '0x49fF8f1c8e2d422D0d37d89C8799d79AB7456783', coil: '0x2C344b856295778F7310A3E0f80c658842B412ae' }, [ASH]: { vault: '0xDd866f3acd23c6a431BDef1C78122Df683C355eA', coil: '0x4590eeFB6b9B87B8DC5E80595cDC63701A6FbC3C' },
  [SILVER]: { vault: '0x6B3a0f2B229bcb39E4A75FEEF99b755536B46Ce3', coil: '0x52182141685E2C6260f78f2Ae7d1E4C4C532a98B' }, [QUICK]: { vault: '0x6878fBA9b763E8c0d9602367b44ca2AD2f9350a5', coil: '0x73a74c3CdCF25FFA80B18CD2E8bA35Ed8EdF9De1' },
  [SILENT]: { vault: '0x0341Ce273FF04D364E3f1f9f4f293C32D2CBe0Ec', coil: '0xc30F252BB50E357b20b2A1116f21917169B7ceaE' }, [STUBBORN]: { vault: '0xd5109D56b521557b22a7942d0f291Aa9A6D755b7', coil: '0xE1ed78c6E7a6E88Ab5CeE69Cb7A3088FB5E600D1' } };
export const COIL_TEMPLATE = '0xFa9FE8e07E8A40F60649fC867F260b847eC10702'; // version 2.1, releases by time alone. It makes one copy of The Seal per vault
export const PULSE_COIL = '0x59B11ce27d28ae82cC957fC3c5363C43C774839e'; // version 3, releases only while the token is traded. New launches use it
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
