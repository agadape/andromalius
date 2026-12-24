// Everything the page trusts, per chain. Bytecode is compared against these, so a fake token cannot simply claim to be held.
import { bscTestnet } from 'viem/chains';

export const CHAIN = bscTestnet;
export const RPC = ['https://bsc-testnet-rpc.publicnode.com', 'https://data-seed-prebsc-1-s1.bnbchain.org:8545'];
export const EXPLORER = 'https://testnet.bscscan.com';
export const DEMO = '0x4977f6bCfcE997a29e69738C74B61C80B9abD46b'; // Copper Serpent
export const QUICK = '0xC0d18e4D811bd4cbd2AADBb1e3e9CA00BF590450'; // Standing Test, one step lasts two minutes
export const DIRECT = '0x3446FBE4fB5A8D71Dd79e8A4665A117B6A155750'; // same launch contracts, no vault
export const COIL_TEMPLATE = '0xF11E5B71E01bE99A0E6535EbDd3118E49B90ff50'; // it makes one copy of The Seal per vault
export const FIRST_COIL = '0x590b236A547AE644FEe7152425134F1267F6a206'; // version 1, other voting rules
// Our own copy of OpenFour, see openfour-testnet.json
export const TOKEN_TEMPLATES = ['0x2e2ffb402ecc90a83392e345eb004affdc5e755c'];
export const FORWARD_CODE = '0xccdb294b118791ee2af12a75f5bda560ab96f51a3320878bc3ef7fa133266686';
export const FORWARD_BEACON = '0xba624567366c686573d933b3c129733f9f1fe2c1';
// Only for rewinding real tokens. A public BNB Chain mainnet node that keeps old state and answers browsers.
export const ARCHIVE = 'https://bsc-mainnet.public.blastapi.io';
