# Andromalius: developer notes

What it is, why it exists and how it earns: see the [main README](../README.md). Limits: [PRIVACY.md](PRIVACY.md). Our review: [SECURITY.md](SECURITY.md).

> Version 3 of The Coil was deployed on 30 December 2026. It releases royalty only while the token is traded. The Seal is unchanged. Tokens launched before keep the rules they were launched with, and the website shows those.
>
> Version 2.1 was deployed on 24 December 2026. It closes a gap that let a creator be paid without a count ([SECURITY.md, F1](SECURITY.md)). Version 2, from 23 December, still has that gap.

## Contracts

- [`TheCoil.sol`](contracts/src/TheCoil.sol): royalty vault, used as a template by OpenFour's ForwardVault. Steps, what trading frees, requests, payments, and sharing with holders when the trading stops or the creator disappears.
- [`TheSeal.sol`](contracts/src/TheSeal.sol): locked tokens and standing sealed ballots on [Zama FHEVM](https://docs.zama.org). Every vault gets its own copy.
- [`TheHandout.sol`](contracts/src/TheHandout.sol): testnet only. Gives each wallet 1% of a demo token once, so visitors can seal a ballot. No owner, and it refuses to be deployed on BNB Chain mainnet.
- [`archive/v2.1`](contracts/archive/v2.1): the vault that released by time alone, used by SILVER, QUICK, SILENT and STUBBORN.
- [`archive/v1`](contracts/archive/v1): the first version, used by BRASS.

What a creator sets at launch, and cannot change later:

| Setting | Meaning | Limits |
| --- | --- | --- |
| `creator` | Receives the released royalty | Not zero |
| `voteTime` | Seconds between a request and the count | At least the minimum of the template, at most 30 days |
| `stepTime` | Seconds between the four steps | At least `voteTime`, at most 365 days |
| `absentTime` | Seconds of silence before the royalty goes to all holders | At least `stepTime`, at most 365 days |

The token has to be paired with BNB. Sharing with holders needs a holder share above zero in the token's tax settings.

What The Coil counts for each step, from the BNB that arrives and from the token's own `totalTaxCollected()`:

| Rule | In numbers |
| --- | --- |
| Free at the end of a step | A quarter of the royalty of that step |
| Held | The other three quarters, added to what was held before |
| Freed by trading | Held royalty, so that a step never frees more than the tax paid in it, its own quarter included |
| Quiet step | Its tax is less than a tenth of what is held |
| Trading stopped | Four quiet steps in a row. What is held now belongs to the holders. What was freed before stays with the creator |
| Leaves in one step | A quarter of all royalty at most, for each of the first four steps |

The vault accepts BNB from its ForwardVault only, so nobody can pass off their own money as royalty.

One release, call by call:

| Call | Who | Effect |
| --- | --- | --- |
| `TheSeal.join` | Holder | Locks tokens with an encrypted ballot |
| `TheCoil.request` | Creator | Asks for the unlocked part and opens the window |
| `TheSeal.close` | Anyone, after the window | Compares the sealed total and marks the answer for opening |
| `TheSeal.finalize` | Anyone | Posts the answer with Zama's signatures |
| `TheCoil.settle` | Anyone | Pays, or waits a step |
| `TheCoil.shareWithHolders` | Anyone, once the trading stopped or the creator is gone | Shares one of ten parts with all holders |

## Website

It checks whether a token's royalty is really held, lets holders seal a ballot, change it or leave, and lets the creator ask for a release. On testnet it also launches new tokens, sells them while they are on OpenFour's curve, and hands out free test tokens. There is no server and no account. The page reads a public BSC node and uses your own wallet.

The check does not trust what a token says. It compares the code of the token, its ForwardVault and its Coil with the known contracts.

```bash
cd web
npm install
npm run dev
```

Then open http://localhost:5220. `npm run build` writes a static site to `web/dist`. [vercel.json](web/vercel.json) holds the headers for hosting. They limit which servers the page may contact and make sealing a ballot faster. To publish, run `vercel build --prod` and then `vercel deploy --prebuilt --prod` in `web`.

### Guest wallets

A visitor without a wallet can take a guest wallet. Its key is made in the browser and stays in its local storage. [api/guest.js](web/api/guest.js) then sends it 0.001 test BNB, enough to vote or to launch one token. This is the only server code of the site. It gets an address and nothing else, it answers this site only, and it gives one connection six gifts an hour. It pays from a purse of its own, `PURSE_KEY`, which holds little and is used for nothing else. Without that key the page says that no test BNB can be sent, and everything else works.

### Launching from the page

OpenFour accepts a launch only with a signature from its approver. On BNB Chain that is Four.meme. On our testnet copy it is `0xaC46C24789653f8c74ED806CCC660435D41e9B9A`, and its key is in [config.js](web/src/config.js) **on purpose**, so that anyone can launch without a server of ours. That wallet is empty. It can approve launches on this copy and nothing else: pausing, changing the approver and taking ownership are refused.

### Finding every held token

The page keeps no list and asks no server. One OpenFour contract makes every royalty vault, one after another, so the page works out all their addresses from its counter, asks each vault which token it serves, and checks the code of what it finds. The same list tells a connected wallet where its ballots are. What was decided before comes from the rounds stored in the contract.

### Try everything on your own computer

```bash
cd contracts && forge build && cd ../web
npm run test:fork
```

This runs the site against a private copy of BSC testnet. Open http://localhost:5224/?wallet=1, up to 5, for play wallets with play money. To stay quick, the list of held tokens looks only at the 12 newest vaults there.

## Run the tests

Needs git, Node.js and [Foundry](https://getfoundry.sh). On Windows, use Git Bash.

```bash
cd contracts
bash setup.sh
forge test
npm run check
```

`npm run check` compares the contracts in this folder with the code on BSC testnet, byte by byte. It only reads.

Sourcify has verified the source of [The Coil](https://repo.sourcify.dev/97/0x59B11ce27d28ae82cC957fC3c5363C43C774839e), [The Seal](https://repo.sourcify.dev/97/0xF7b78D35f4E2E808F499f1A4dBFF0E8c53C7c2cA), [The Handout](https://repo.sourcify.dev/97/0xE4D306bf32fC4da57BA1798Cd97CdC751B4CFa9F), [version 2.1 of The Coil](https://repo.sourcify.dev/97/0xFa9FE8e07E8A40F60649fC867F260b847eC10702). The status is "match" and not "exact match": the code that runs is the same, only the build note at its end differs.

The page has a few of its own, for the history and the calendar file: `npm test` in `web`.

## Evidence

- 78 contract tests, five of them for the testnet handout, including fake results, borrowed tokens, dust questions, an encryption outage, dead tokens, faked trades and random stories checked against a plain copy of the rules. All 28 faults put in on purpose were caught.
- Version 3 on BSC testnet, 30 December 2026: the whole life of [ASH](https://testnet.bscscan.com/tx/0x5a30995aaf7d5c8d243bf49f30a71f54aef8322e213d5c28faa3ecd0d035469b), with steps of two minutes and real Zama decryption. The first request was [delayed](https://testnet.bscscan.com/tx/0x053700629da90fa57b146f42a5f918d0a04caa2f579bf476f8b8b23432446506) by a sealed count, two wallets sealed again, and the second was [paid](https://testnet.bscscan.com/tx/0x40339ca535ce8b2933e7afb761e059579b70545aa8521340e55c1ab5cc8b9524), 0.000207 tBNB. Then nobody traded. Before the fourth quiet step sharing was refused. After it the vault said `TradingStopped` with the creator still there, and holders sent [the first](https://testnet.bscscan.com/tx/0x789b8945ea3f018402a44ea41e313cde407de9a39fe3f509c6e795cadd184ba5) to [the last](https://testnet.bscscan.com/tx/0x23f809d397339a3ba7a1630d71310de2d1e36f150c0ae3474c99e3e8427d4784) of ten parts. All of the 0.000078 tBNB that was still held reached them. The website's own forecast matched the contract in all ten closed steps we compared, four of which had royalty in them. All wallets and all trades are ours ([logs](../spikes/logs/s78_ash.txt)).
- Version 3 inside a real launch on a private copy of BSC testnet: 18 checks from the launch over the move to PancakeSwap to four silent steps ([log](../spikes/logs/s76_real_launch.txt)).
- Version 2.1 on BSC testnet, 24 December 2026, with real Zama decryption: five of our wallets sealed once. [The first release was delayed](https://testnet.bscscan.com/tx/0x8036c8c118d4c230e466e092839ca60103dff913ef531d5260535420b64153fc), and the creator's wallet could not leave before the count. Two wallets sealed again and [the next release was paid](https://testnet.bscscan.com/tx/0xc1023eda3445f8b0e6e0fa75772ea7d75b1f9d7fbafba11a56697b5b30ba4f5d).
- Version 2 on BSC testnet with real Zama decryption: five wallets sealed once. [The first release was delayed](https://testnet.bscscan.com/tx/0x6f2223a7ac3c6c72383f0fbc65b1fe58296867bbbbe5d8b005c2a14ad253e478), two wallets sealed again, one of them with a new answer, and [the second release was paid](https://testnet.bscscan.com/tx/0xed01226c03233087a02c37311c9f9183c7d354660ae228485b93f43173cee802). The other three ballots counted again by themselves. All five wallets belong to us.
- Version 2 through the buttons of the website, on 23 December 2026 with test wallets in place of a browser extension: five wallets sealed once, [the first release was delayed](https://testnet.bscscan.com/tx/0x446d63cc6fe89917b0cf728dbe2a9af4c8551009a76b25c1badafa8d749dc112), two wallets sealed again, one of them with a new answer, and [the second release was paid](https://testnet.bscscan.com/tx/0xaee1d8a054a5c0db38baa4b700c5d852eea95c85693061bbb7a05980375af280). Collecting rewards and taking tokens back worked too.
- Version 1: a full round on BSC testnet with real Zama decryption: three wallets locked tokens and voted, [only the verdict was opened](https://testnet.bscscan.com/tx/0x69d2d8491d63eddcf269f75d926202951e337c0db326813e546176e5fc2f4cb3), and [the creator was paid](https://testnet.bscscan.com/tx/0x4508d1fa0266b37b90a9a29df002e49c3dcf82391e1258a54eebdda65d424ab5). All three wallets belong to us.
- Version 1: two more rounds went through the website on 23 December 2026, with a test wallet in place of a browser extension. Both objections passed, so the royalty stayed in the vault: [ballot](https://testnet.bscscan.com/tx/0xaec1af3c3c52e55329c9b735968a5e8a9488967d65c0db91cd50c9a99a862953), [verdict](https://testnet.bscscan.com/tx/0xdcebc4c620c7d6cda6ce847ca44ed48e48a65d442c82eb8102b9b157994804b2), [delay](https://testnet.bscscan.com/tx/0xd2a970a2e2e8493572b951e97f0e880bbf237feb8d486fde0779d4fa89812589). The voters took their tokens back afterwards.
- Two delays and no more, on BSC testnet, 27 December 2026: on a [test token](https://testnet.bscscan.com/tx/0x619c8639bfc7c40536b9f56f080dddda0db9fb1ec685fe851d6f6b7436ebfc51) five wallets objected once and never changed their minds. [The first](https://testnet.bscscan.com/tx/0x0f7b95753a086c41778d165508100f9d2bc75d193401e22edd8b5ad215c44835) and [the second](https://testnet.bscscan.com/tx/0x4e312d1ad237f4a2af1be7f3791a0beec8a4a07343bbbd4641382a5cc72c4292) request were delayed by a count with real Zama decryption. [The third](https://testnet.bscscan.com/tx/0xc6930fe7872340d7b84f19b2759e6f5b17dd2a39cf4a3cce64e80d7e5aca0527) was paid in the same transaction, without a new count. With steps of two minutes all four had passed by then, so it paid everything. With steps of a week it would have been three quarters. All wallets belong to us.
- Sharing after a creator disappears, on BSC testnet, 27 December 2026: a [test token](https://testnet.bscscan.com/tx/0xdf14d25486ad75814f640fea9a4ba5fae6c59786fb98a7a6dd8d65689500f721) with five minutes of patience whose creator never came back. Before the deadline sharing was refused. After it, holders sent [the first](https://testnet.bscscan.com/tx/0x51509ab7d5d84c3627c00da2fef4fb4da339e77b94271f3eab4937e9875809e7) to [the last](https://testnet.bscscan.com/tx/0x2e6568ec1bca2ee492b9db87cc633a0a45f43910961b2e5500d7c29f17a9d754) of ten parts, and the creator could no longer ask or check in. All of the held royalty, 0.0000846 tBNB, reached five holders in proportion to their tokens, one of them [with tokens locked in The Seal](https://testnet.bscscan.com/tx/0x85f9ddd03edf7b756b261fd2f8eca5dd871516501c0caafa6c249ec97888ac42). All wallets belong to us.

## BSC testnet addresses

| Contract | Address |
| --- | --- |
| **The Seal, template (version 2.1, also used by version 3)** | [0xF7b78D35f4E2E808F499f1A4dBFF0E8c53C7c2cA](https://testnet.bscscan.com/address/0xF7b78D35f4E2E808F499f1A4dBFF0E8c53C7c2cA) |
| **The Coil, template (version 3)** | [0x59B11ce27d28ae82cC957fC3c5363C43C774839e](https://testnet.bscscan.com/address/0x59B11ce27d28ae82cC957fC3c5363C43C774839e) |
| The Handout, free test tokens | [0xe4d306bf32fc4da57ba1798cd97cdc751b4cfa9f](https://testnet.bscscan.com/address/0xe4d306bf32fc4da57ba1798cd97cdc751b4cfa9f) |
| **Demo token, Ember Serpent (EMBER)**, version 3, 7-day steps | [0xb6355697dCF5A3B1f7eDF66880D80418e3904Cc6](https://testnet.bscscan.com/address/0xb6355697dCF5A3B1f7eDF66880D80418e3904Cc6) |
| The Coil of EMBER | [0x2C344b856295778F7310A3E0f80c658842B412ae](https://testnet.bscscan.com/address/0x2C344b856295778F7310A3E0f80c658842B412ae) |
| The Seal of EMBER | [0x3bc3C4759c71b80e94654b9412f26A36Fd0c473B](https://testnet.bscscan.com/address/0x3bc3C4759c71b80e94654b9412f26A36Fd0c473B) |
| **Token whose trading stopped, Ash Serpent (ASH)**, version 3, 2-minute steps | [0x46268B1A4287300A442F0eFeB090936832E78b5C](https://testnet.bscscan.com/address/0x46268B1A4287300A442F0eFeB090936832E78b5C) |
| The Coil of ASH | [0x4590eeFB6b9B87B8DC5E80595cDC63701A6FbC3C](https://testnet.bscscan.com/address/0x4590eeFB6b9B87B8DC5E80595cDC63701A6FbC3C) |
| The Seal of ASH | [0xA20f3a5EFa8f72e9B38E729930CA7EDEC1435350](https://testnet.bscscan.com/address/0xA20f3a5EFa8f72e9B38E729930CA7EDEC1435350) |
| The Coil, template (version 2.1) | [0xFa9FE8e07E8A40F60649fC867F260b847eC10702](https://testnet.bscscan.com/address/0xFa9FE8e07E8A40F60649fC867F260b847eC10702) |
| Earlier demo token, Silver Serpent (SILVER), version 2.1, 7-day steps | [0x15d2963382c65e200Dc7C0ffc25DD8607D3e834F](https://testnet.bscscan.com/address/0x15d2963382c65e200Dc7C0ffc25DD8607D3e834F) |
| The Coil of SILVER | [0x52182141685E2C6260f78f2Ae7d1E4C4C532a98B](https://testnet.bscscan.com/address/0x52182141685E2C6260f78f2Ae7d1E4C4C532a98B) |
| The Seal of SILVER | [0xe4d24A2E48E0d7122FFd7c97ce7F7F374eD73De0](https://testnet.bscscan.com/address/0xe4d24A2E48E0d7122FFd7c97ce7F7F374eD73De0) |
| Test token, Quick Serpent (QUICK), version 2.1, 2-minute steps | [0x40d5A414C532ffE88B3F8Df6248EbE36a5535660](https://testnet.bscscan.com/address/0x40d5A414C532ffE88B3F8Df6248EbE36a5535660) |
| The Coil of QUICK | [0x73a74c3CdCF25FFA80B18CD2E8bA35Ed8EdF9De1](https://testnet.bscscan.com/address/0x73a74c3CdCF25FFA80B18CD2E8bA35Ed8EdF9De1) |
| The Seal of QUICK | [0xE5f94938790FdCF6856bb8098737927d8754C353](https://testnet.bscscan.com/address/0xE5f94938790FdCF6856bb8098737927d8754C353) |
| The Seal, template (version 2) | [0x5957788064b0C9C70660A7674C48b7EF028c47e9](https://testnet.bscscan.com/address/0x5957788064b0C9C70660A7674C48b7EF028c47e9) |
| The Coil, template (version 2) | [0xF11E5B71E01bE99A0E6535EbDd3118E49B90ff50](https://testnet.bscscan.com/address/0xF11E5B71E01bE99A0E6535EbDd3118E49B90ff50) |
| Test token of version 2, 2-minute steps | [0xC0d18e4D811bd4cbd2AADBb1e3e9CA00BF590450](https://testnet.bscscan.com/address/0xC0d18e4D811bd4cbd2AADBb1e3e9CA00BF590450) |
| Earlier demo token, Copper Serpent (COPPER), version 2 | [0x4977f6bCfcE997a29e69738C74B61C80B9abD46b](https://testnet.bscscan.com/address/0x4977f6bCfcE997a29e69738C74B61C80B9abD46b) |
| The Coil of COPPER | [0xb7A1F6Ae46739B870326EcbEdEc67aA80c2ea27b](https://testnet.bscscan.com/address/0xb7A1F6Ae46739B870326EcbEdEc67aA80c2ea27b) |
| The Seal of COPPER | [0x085042B7110743136534F77b13C710CFEd3E9bE8](https://testnet.bscscan.com/address/0x085042B7110743136534F77b13C710CFEd3E9bE8) |
| The Seal (version 1) | [0x5D5E8E60087c78a09e6Ffac97E07328DAb3Fe4Ef](https://testnet.bscscan.com/address/0x5D5E8E60087c78a09e6Ffac97E07328DAb3Fe4Ef) |
| The Coil, template (version 1) | [0x590b236A547AE644FEe7152425134F1267F6a206](https://testnet.bscscan.com/address/0x590b236A547AE644FEe7152425134F1267F6a206) |
| Demo token of version 1, Brass Serpent (BRASS) | [0x16283b625F3B7110F182F1BA146080F68eB81c59](https://testnet.bscscan.com/address/0x16283b625F3B7110F182F1BA146080F68eB81c59) |
| The Coil of BRASS | [0xCECe74C14B65F21Fb2b2Ae07D49cf872162572A0](https://testnet.bscscan.com/address/0xCECe74C14B65F21Fb2b2Ae07D49cf872162572A0) |
| Fast test token, used for the rounds above | [0x61D8E3d58eb3B2D8a7568896cC0F09F853784a40](https://testnet.bscscan.com/address/0x61D8E3d58eb3B2D8a7568896cC0F09F853784a40) |
| A token that pays its creator directly, for comparison | [0x3446FBE4fB5A8D71Dd79e8A4665A117B6A155750](https://testnet.bscscan.com/address/0x3446FBE4fB5A8D71Dd79e8A4665A117B6A155750) |
| The Coil of the fast test token | [0x00e2994Eec2Fec80C3bBD0C885f4BB80c0887EbC](https://testnet.bscscan.com/address/0x00e2994Eec2Fec80C3bBD0C885f4BB80c0887EbC) |

EMBER was [launched](https://testnet.bscscan.com/tx/0xd48b945868141477f879f0443b5a3dac2059cd68c29b89a1b0107d6fe5b2b26b) on 30 December 2026 with 7-day steps, a 1-hour window and a 60-day limit for a silent creator. Its first step ends on 6 January. Five of our test wallets and one guest wallet have sealed ballots in it. From 7 to 22 January we buy and sell a little of it once per step with our own test wallet, so that visitors find a token that is still traded. Those are not trades by real users. ASH was launched the same day and has lived its whole life.

SILVER was [launched](https://testnet.bscscan.com/tx/0x4f6fb85d3512413a4dc4bce18a7a7910588bbb43fbc8d21c112038660fc6866a) on 24 December 2026 with 7-day steps, a 1-hour window and a 60-day limit for a silent creator. Its first release can be asked for on 31 December. Five of our test wallets have sealed ballots in it. QUICK was [launched](https://testnet.bscscan.com/tx/0x1edcd6290a7031d4923c0f3e52a076b2ec2f7eeb0d1e6aadcadbe9960c24c12d) the same day. COPPER was [launched](https://testnet.bscscan.com/tx/0x99da1baa18baa220c0d6d9528754ecf302bbb69bafe49db0b5adf5678bd8cc69) on 23 December 2026 with 7-day steps, a 1-hour window and a 60-day limit for a silent creator. Its first release can be asked for on 30 December. Five of our test wallets have sealed ballots in it. BRASS was [launched](https://testnet.bscscan.com/tx/0x1e5c5f7c3efd9912b4c73619e2b7f054ab427e3e51bf55c45708b7a6689c853b) on 23 December 2026 with 7-day steps, 1-hour votes and a 60-day limit for a silent creator. Its first release can be asked for on 30 December. The fast test token has 10-minute steps and 2-minute votes. All tokens were launched on our own copy of OpenFour, made with their [fork kit](https://github.com/four-meme-community/openfour-docs), because the official testnet only accepts launches signed by the Four.meme API. The other addresses are in [openfour-testnet.json](openfour-testnet.json). This template allows votes as short as one minute, for demos only.
