# Andromalius

**The 72nd seal. Creators get paid for staying.**

On Four.meme, a tax token pays its creator from every trade, starting on day one. Andromalius holds that royalty from launch and releases it in four steps. Holders lock tokens once with a sealed ballot. It counts before every release, and nobody can see how much objection is waiting, not even the creator. If the creator disappears, the held royalty goes to all holders.

It holds money before it can be taken. It does not recover stolen money, and it does not stop a creator from selling their own tokens.

> Status: the contracts described here (version 2) run on BSC testnet. So does the website in this folder, published at [andromalius.vercel.app](https://andromalius.vercel.app) on 23 December 2026. Not audited.

## Why

We looked at 1,104 graduated Four.meme tax tokens on 22 December 2026. The sample favours larger tokens.

- 794 of the 825 creator-paying tokens older than 30 days had no trades in the last 24 hours.
- Among the 435 tokens whose payout could be read, the median creator had already received 4.35 BNB.

Most tokens are over quickly. In a small random sample of 13, trading had practically ended within a week for 9. The royalty had already been paid out by then.

## How it works

1. The creator launches a tax token on OpenFour with **The Coil** as royalty receiver. It cannot be added later.
2. Royalty collects in The Coil. A quarter unlocks after each step.
3. Holders lock tokens in **The Seal** with an encrypted ballot: object or not. They do this once, at any time. They can seal the ballot again or leave whenever no release is being decided. Sealing again works during a release too.
4. The creator asks for the unlocked part. That starts a window, and the ballots in place at its end are counted.
5. Only one bit is opened: did the objection pass?
   - Too few tokens locked, or no objection: the creator is paid.
   - Objection passed: the release waits a full step. After two delays in a row, the next request is paid without a count.
6. If the creator is silent for too long, anyone can share the held royalty with all holders, one tenth at a time.

| Rule | Value |
| --- | --- |
| One wallet counts for | at most 1% of supply, it may lock more |
| Tokens needed for a count | 5% of supply |
| Objection passes at | 60% of the counted tokens |
| Questions a creator can ask | one per step |
| Steps | 4 |
| Delays in a row | at most 2 |
| Shares after the creator disappears | 10 parts |

Holder rewards that the token pays for locked tokens go to the people who locked them.

Step, window and absence times are set at launch and cannot be changed.

## What is private

| Public | Sealed |
| --- | --- |
| Wallets, locked amounts, and when someone joins, seals again or leaves | Each ballot, and whether it changed |
| Total locked and number of holders | How many tokens object, before, during and after a release |
| Whether the objection passed | How close the result was |
| Every royalty payment | |

Read [PRIVACY.md](PRIVACY.md) for what can still be guessed.

## Contracts

- [`TheCoil.sol`](contracts/src/TheCoil.sol): royalty vault, used as a template by OpenFour's ForwardVault.
- [`TheSeal.sol`](contracts/src/TheSeal.sol): standing sealed ballots on [Zama FHEVM](https://docs.zama.org). Every vault gets its own copy.
- [`archive/v1`](contracts/archive/v1): the first version, used by BRASS.

ForwardVault sends 6% of the royalty to the template author. That is how the project earns. There is no other fee.

## Website

It does three things: checks whether a token's royalty is really held, lets holders seal a ballot, change it or leave, and lets the creator ask for a release. There is no server and no account. The page reads a public BSC node and uses your own wallet.

The check does not trust what a token says. It compares the code of the token, its ForwardVault and its Coil with the known contracts.

```bash
cd web
npm install
npm run dev
```

Then open http://localhost:5220. `npm run build` writes a static site to `web/dist`. [vercel.json](web/vercel.json) holds the headers for hosting. They limit which servers the page may contact and make sealing a ballot faster. To publish, run `vercel build --prod` and then `vercel deploy --prebuilt --prod` in `web`.

## Run the tests

Needs git, Node.js and [Foundry](https://getfoundry.sh). On Windows, use Git Bash.

```bash
cd contracts
bash setup.sh
forge test
```

## Evidence

- 52 contract tests, including fake results, borrowed tokens, dust questions, an encryption outage and random stories checked against a plain copy of the rules. Seven faults put in on purpose were all caught.
- Version 2 on BSC testnet with real Zama decryption: five wallets sealed once. [The first release was delayed](https://testnet.bscscan.com/tx/0x6f2223a7ac3c6c72383f0fbc65b1fe58296867bbbbe5d8b005c2a14ad253e478), one ballot changed, and [the second release was paid](https://testnet.bscscan.com/tx/0xed01226c03233087a02c37311c9f9183c7d354660ae228485b93f43173cee802) without anybody voting again. All five wallets belong to us.
- Version 2 through the buttons of the website, on 23 December 2026 with test wallets in place of a browser extension: five wallets sealed once, [the first release was delayed](https://testnet.bscscan.com/tx/0x446d63cc6fe89917b0cf728dbe2a9af4c8551009a76b25c1badafa8d749dc112), two wallets sealed again, one of them with a new answer, and [the second release was paid](https://testnet.bscscan.com/tx/0xaee1d8a054a5c0db38baa4b700c5d852eea95c85693061bbb7a05980375af280). Collecting rewards and taking tokens back worked too.
- Version 1: a full round on BSC testnet with real Zama decryption: three wallets locked tokens and voted, [only the verdict was opened](https://testnet.bscscan.com/tx/0x69d2d8491d63eddcf269f75d926202951e337c0db326813e546176e5fc2f4cb3), and [the creator was paid](https://testnet.bscscan.com/tx/0x4508d1fa0266b37b90a9a29df002e49c3dcf82391e1258a54eebdda65d424ab5). All three wallets belong to us.
- Version 1: two more rounds went through the website on 23 December 2026, with a test wallet in place of a browser extension. Both objections passed, so the royalty stayed in the vault: [ballot](https://testnet.bscscan.com/tx/0xaec1af3c3c52e55329c9b735968a5e8a9488967d65c0db91cd50c9a99a862953), [verdict](https://testnet.bscscan.com/tx/0xdcebc4c620c7d6cda6ce847ca44ed48e48a65d442c82eb8102b9b157994804b2), [delay](https://testnet.bscscan.com/tx/0xd2a970a2e2e8493572b951e97f0e880bbf237feb8d486fde0779d4fa89812589). The voters took their tokens back afterwards.
- Sharing with holders after a creator disappears ran only in a local copy of BSC testnet.

## BSC testnet addresses

| Contract | Address |
| --- | --- |
| The Seal, template (version 2) | [0x5957788064b0C9C70660A7674C48b7EF028c47e9](https://testnet.bscscan.com/address/0x5957788064b0C9C70660A7674C48b7EF028c47e9) |
| The Coil, template (version 2) | [0xF11E5B71E01bE99A0E6535EbDd3118E49B90ff50](https://testnet.bscscan.com/address/0xF11E5B71E01bE99A0E6535EbDd3118E49B90ff50) |
| Test token of version 2, 2-minute steps | [0xC0d18e4D811bd4cbd2AADBb1e3e9CA00BF590450](https://testnet.bscscan.com/address/0xC0d18e4D811bd4cbd2AADBb1e3e9CA00BF590450) |
| Demo token, Copper Serpent (COPPER) | [0x4977f6bCfcE997a29e69738C74B61C80B9abD46b](https://testnet.bscscan.com/address/0x4977f6bCfcE997a29e69738C74B61C80B9abD46b) |
| The Coil of COPPER | [0xb7A1F6Ae46739B870326EcbEdEc67aA80c2ea27b](https://testnet.bscscan.com/address/0xb7A1F6Ae46739B870326EcbEdEc67aA80c2ea27b) |
| The Seal of COPPER | [0x085042B7110743136534F77b13C710CFEd3E9bE8](https://testnet.bscscan.com/address/0x085042B7110743136534F77b13C710CFEd3E9bE8) |
| The Seal (version 1) | [0x5D5E8E60087c78a09e6Ffac97E07328DAb3Fe4Ef](https://testnet.bscscan.com/address/0x5D5E8E60087c78a09e6Ffac97E07328DAb3Fe4Ef) |
| The Coil, template (version 1) | [0x590b236A547AE644FEe7152425134F1267F6a206](https://testnet.bscscan.com/address/0x590b236A547AE644FEe7152425134F1267F6a206) |
| Demo token of version 1, Brass Serpent (BRASS) | [0x16283b625F3B7110F182F1BA146080F68eB81c59](https://testnet.bscscan.com/address/0x16283b625F3B7110F182F1BA146080F68eB81c59) |
| The Coil of BRASS | [0xCECe74C14B65F21Fb2b2Ae07D49cf872162572A0](https://testnet.bscscan.com/address/0xCECe74C14B65F21Fb2b2Ae07D49cf872162572A0) |
| Fast test token, used for the rounds above | [0x61D8E3d58eb3B2D8a7568896cC0F09F853784a40](https://testnet.bscscan.com/address/0x61D8E3d58eb3B2D8a7568896cC0F09F853784a40) |
| A token that pays its creator directly, for comparison | [0x3446FBE4fB5A8D71Dd79e8A4665A117B6A155750](https://testnet.bscscan.com/address/0x3446FBE4fB5A8D71Dd79e8A4665A117B6A155750) |
| The Coil of the fast test token | [0x00e2994Eec2Fec80C3bBD0C885f4BB80c0887EbC](https://testnet.bscscan.com/address/0x00e2994Eec2Fec80C3bBD0C885f4BB80c0887EbC) |

COPPER was [launched](https://testnet.bscscan.com/tx/0x99da1baa18baa220c0d6d9528754ecf302bbb69bafe49db0b5adf5678bd8cc69) on 23 December 2026 with 7-day steps, a 1-hour window and a 60-day limit for a silent creator. Its first release can be asked for on 30 December. Five of our test wallets have sealed ballots in it. BRASS was [launched](https://testnet.bscscan.com/tx/0x1e5c5f7c3efd9912b4c73619e2b7f054ab427e3e51bf55c45708b7a6689c853b) on 23 December 2026 with 7-day steps, 1-hour votes and a 60-day limit for a silent creator. Its first release can be asked for on 30 December. The fast test token has 10-minute steps and 2-minute votes. All tokens were launched on our own copy of OpenFour, made with their [fork kit](https://github.com/four-meme-community/openfour-docs), because the official testnet only accepts launches signed by the Four.meme API. The other addresses are in [openfour-testnet.json](openfour-testnet.json). This template allows votes as short as one minute, for demos only.

## Built on

- [OpenFour](https://github.com/four-meme-community/openfour-docs): launch contracts and the vault base class (MIT, copied without changes).
- Zama FHEVM: encryption and decryption.
- [nobody-moves](https://github.com/chotimontheway/nobody-moves) already combined locked tokens with a sealed Zama ballot. [openfour-agentid-vault](https://github.com/boowenchen/openfour-agentid-vault) already released royalty in steps. New here are standing sealed ballots that wait for the creator and decide each royalty release.

MIT licence.
