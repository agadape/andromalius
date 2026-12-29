<p align="center"><a href="https://andromalius.vercel.app"><img src="docs/banner.jpg" alt="Andromalius: creators get paid for staying" width="820"></a></p>

<p align="center">
<a href="https://andromalius.vercel.app"><b>Live app</b></a> ·
<a href="https://andromalius.vercel.app/#0x15d2963382c65e200Dc7C0ffc25DD8607D3e834F"><b>Seal a real ballot, no wallet needed</b></a> ·
<a href="andromalius/PRIVACY.md">Privacy and limits</a> ·
<a href="andromalius/SECURITY.md">Security review</a> ·
<a href="SPIKE_LOG.md">Every experiment, with transactions</a>
</p>

# Andromalius

**A Four.meme tax token pays its creator from every trade, from the first minute. Andromalius holds that royalty from launch and releases it in four steps. Before each step, holders can object with ballots that nobody can read, not even the creator.**

Only one bit ever becomes public: did the objection pass? If the creator disappears, the held royalty goes to all holders.

Built for the BNB Privacy Hackathon, Four.meme track "Private Moves, Public Memes". Runs on BSC testnet with real Zama encryption. Not audited, and not on mainnet.

## See it in two minutes

| | What to do | Needs a wallet |
| --- | --- | --- |
| 1 | [Seal a real ballot](https://andromalius.vercel.app/#0x15d2963382c65e200Dc7C0ffc25DD8607D3e834F) on a live testnet token. The page can make a guest wallet with test BNB and free test tokens, and Zama's encryption is the real one | No, a guest wallet will do |
| 2 | [Play the rehearsal](https://andromalius.vercel.app/#try): a whole vote with a made-up token, from the question to the verdict. Nothing is sent | No |
| 3 | [Rewind a real Four.meme token](https://andromalius.vercel.app/#replay): see when its creator was really paid, read from BNB Chain, and what would have been released by the same day | No |
| 4 | [See what an answer gives away](https://andromalius.vercel.app/#privacy): hand wallets to the creator and watch when your ballot can be read | No |
| 5 | [Launch your own token](https://andromalius.vercel.app/#launch) with two-minute steps, buy some, seal a ballot and ask for your royalty | No, a guest wallet will do |

<p align="center"><img src="docs/steps.jpg" alt="The four steps, shown as a shadow play" width="49%"> <img src="docs/token.jpg" alt="The page of a live test token" width="49%"></p>

## The problem

The creator's reward arrives before anybody knows whether the creator will stay.

We read 1,104 graduated Four.meme tax tokens on 22 December 2026. The lists we used favour larger tokens.

- **794 of 825** creator-paying tokens older than 30 days had no trades in the last 24 hours.
- **4.35 BNB** is what the median creator had already received, among the 435 tokens whose payout could be read.
- **9 of 13** randomly picked tokens had paid 90% of the royalty within three days of launch. One creator received about 45 BNB, 90% of it in a little over two hours.

A creator who plans to stay looks the same as one who does not. Holders have no lever, and the ones who complain in public can be singled out.

## The idea

1. **Hold first.** The royalty goes into a vault from the first trade. This is set at launch and cannot be switched off.
2. **Release in steps.** A quarter unlocks after each step. The creator has to come back and ask.
3. **Let objections wait in the dark.** Holders lock tokens once with an encrypted ballot. It stands until they change it, so nobody has to show up on the day of the vote. The creator does not know how much objection is waiting before asking.

It protects royalty that has not been paid yet. It does not recover stolen money, and it does not stop a creator from selling their own tokens.

```mermaid
sequenceDiagram
    autonumber
    actor H as Holders
    actor C as Creator
    participant K as The Coil (vault)
    participant S as The Seal (ballots)
    participant Z as Zama
    Note over K: Royalty collects here from the first trade
    H->>S: Lock tokens once, with an encrypted ballot
    S->>S: Add the ballot to an encrypted total
    C->>K: Ask for the unlocked part
    K->>S: Open a window
    Note over S: Holders may still join or seal again
    S->>S: Compare the encrypted total with 60%
    S->>Z: Open only the yes or no
    Z-->>S: Signed answer, checked by the contract
    alt No objection, or fewer than 5% locked
        K->>C: Pay
    else Objection passed
        K->>K: Wait one full step, twice in a row at most
    end
```

### The rules, all fixed at launch

| Rule | Value | Why |
| --- | --- | --- |
| One wallet counts for | 1% of supply at most | No single wallet decides, and none is more than a fifth of a count |
| Needed for a count | 5% of supply | At least five wallets stand behind every opened answer |
| Objection passes at | 60% of the counted tokens | More than a bare majority, reachable without any single wallet |
| Questions from the creator | One per step | Asking again and again would measure the sealed total |
| Delays in a row | Two at most | Holders can slow a creator down, but never take the money |
| Creator silent for too long | Royalty goes to all holders in 10 parts | The money cannot be stuck behind a lost key |

**What an objection can and cannot do.** If every holder objected every time, and the creator asked as early as possible, three quarters would still be paid after about three steps and everything after about six, instead of four. An objection costs a creator time and tells them that a clear majority of the counted tokens is unhappy. It is not a way to take the royalty away.

## Why it needs encryption

Take the encryption away and the product breaks:

- **Public ballots** give the creator a list of who objected, and give large holders a target.
- **A public running total** tells the creator when it is safe to ask.
- **Commit and reveal** needs everyone to come back twice for every release, and shows all ballots in the end.
- **A server that counts** has to be trusted, and it knows everything.

With Zama's FHEVM the contract adds and compares ballots without opening them. The rules, the money and the answer stay public, so anyone can check them.

| Public | Sealed |
| --- | --- |
| Wallets, locked amounts, and when someone joins, seals again or leaves | Each ballot, and whether it changed |
| Whether the objection passed | How many tokens object, before, during and after a release |
| Every royalty payment | How close the result was |

**Preparing a ballot is public too.** Zama keeps its own public chain, and it records the wallet and the ballot box when a ballot is encrypted, seconds before anything reaches BNB Chain. It does not show the choice. Only opening the ballot form does not put your wallet there: the page warms up with a throwaway ballot made for a random address ([script](spikes/s68_warm.mjs)). We looked up five of our own ballots there and found all five ([script](spikes/s67_gateway.mjs)). The Quiet Veto team described this in their repository, which is why we checked.

### We attacked our own vote

On our own test token we played the curious creator. Opening ballots, copying them, calculating with them, and guessing from size, gas or timing did not work. **One attack did: a creator who secretly owns all the other wallets in a count can read the last ballot.** With ten or more real holders, one answer proves a chosen ballot in less than 1% of cases in our model. We could not remove this limit, so the app says it openly. The method and the numbers are in [PRIVACY.md](andromalius/PRIVACY.md).

## How it differs from the closest projects

At least three other projects of this hackathon also let holders object in secret when a creator takes money out. We credit all three. This is what their public repositories said on 29 December 2026.

| | Andromalius | [Quiet Veto](https://github.com/dnxtech/quiet-veto) | [Blackball](https://github.com/chenyiheng162-byte/blackball) | [Blackball, by irham3](https://github.com/irham3/blackball) |
| --- | --- | --- | --- | --- |
| Launchpad | OpenFour | Flap, so far on a local copy. OpenFour is planned | OpenFour and Flap | Flap |
| What stays secret | What each ballot says, and how many object | What each ballot says, and how many object | Which seat an objection came from | Which ticket an objection came from |
| How many objected | Nobody learns it | Nobody learns it | Public | Public |
| How long a ballot counts | In every release, until its owner changes it or leaves | For one withdrawal | A seat stays, each objection is for one request | For one payout |
| Weight of one objection | The tokens locked, up to 1% of supply per wallet | The tokens locked, with no upper limit | One seat, one objection | One ticket, one objection |
| If the objection passes | The release waits, twice in a row at most | The withdrawal is blocked, with no limit in a row | Blocked. The next wait doubles | The money is split between the tickets |
| If the creator is gone | The royalty goes to all holders in ten parts | We found no rule for it | We found no rule for it | We found no rule for it |
| Try it without a wallet | A real ballot on testnet | We did not check | A round in the browser, with simulated money | A real proof in the browser, with an example sale |

**What is ours.** A ballot here waits from release to release. Nobody has to show up when the creator asks, and the creator does not know how much objection is waiting. An objection delays the money and never keeps it, so holders cannot hold a creator's income forever.

**What they do better.** Both Blackball projects can keep a holder's wallet out of the objection itself, because a proof can be sent by somebody else. Here everyone sees which wallets hold a ballot. Quiet Veto pays both answers the same reward, so a holder who does not object has a reason to take part too. With us, locking tokens can already look like distrust.

Two earlier neighbours: [Nobody Moves](https://github.com/chotimontheway/nobody-moves) lets a group of holders promise each other to lock their own tokens, with a sealed Zama ballot. [AgentID Milestone Vault](https://github.com/boowenchen/openfour-agentid-vault) opens a creator's royalty on a schedule, without a vote.

## Business model

**The makers earn 6% of the royalty that passes through a vault.** OpenFour's ForwardVault pays this share to the author of the vault template, on chain and by itself. There is no token, no subscription and no fee for holders beyond gas.

```mermaid
flowchart LR
    T[Every trade] -->|token tax| F[ForwardVault<br/>by OpenFour]
    F -->|6%| M[Makers of Andromalius]
    F -->|94%| K[The Coil]
    K -->|four steps, if holders do not object| C[Creator]
    K -->|only if the creator disappears| H[All holders]
```

| Who | Gives | Gets |
| --- | --- | --- |
| **Creator** | Waits for the money, and 6% of it | A promise that buyers can check for themselves, on the day it matters most |
| **Holder** | Locks tokens and pays gas | A voice before money leaves, without becoming a target |
| **Four.meme** | Nothing to change: it uses the existing vault slot | Tokens where the creator has a reason to stay |
| **Makers** | Build and maintain it | 6% of the royalty, only when creators earn |

**Size, from our sample.** The 435 readable tokens had paid their creators 9,369 BNB. This shows what 6% would have been, if a part of that royalty had gone through our vault. It is arithmetic, not a forecast.

| Part of that royalty | Makers' share |
| --- | --- |
| 1% | 5.6 BNB |
| 5% | 28 BNB |
| 10% | 56 BNB |

**Costs stay low.** No server takes part in a vote. The site is static, and whoever acts pays the gas. Approving and sealing a first ballot cost about 0.0007 tBNB on testnet, and opening a verdict took one person 32 seconds and 0.0006 tBNB. What Zama will charge on BNB Chain mainnet is not known to us.

**How creators find it**

1. **Rewind** is the hook. Anyone can paste a real token and share what its first days looked like.
2. **The token page** is the proof. A creator posts one link, and the page checks the contracts instead of trusting the token.
3. **The OpenFour template** is the channel. A creator picks it at launch, next to the other settings. Our [launch page](https://andromalius.vercel.app/#launch) does this on testnet today. On BNB Chain, Four.meme approves each launch.

**What has to be true, and is not proven yet:** creators must want to be trusted more than they want the money on day one. We have not tested this with real creators. It is the first thing to find out after the hackathon, before anything else is built.

## How it is built

```mermaid
flowchart TB
    subgraph Launch["OpenFour, by Four.meme"]
        TT[TaxToken] --> FV[ForwardVault]
    end
    subgraph Ours["Andromalius"]
        COIL[TheCoil.sol<br/>holds and releases the royalty]
        SEAL[TheSeal.sol<br/>locked tokens and sealed ballots]
        WEB[Website, static<br/>no account]
    end
    subgraph Zama["Zama FHEVM"]
        EX[Contracts on BSC]
        RE[Relayer and key holders]
    end
    FV -->|native BNB| COIL
    COIL -->|asks, reads the result| SEAL
    TT -.->|holder rewards of locked tokens| SEAL
    SEAL -->|add, compare| EX
    WEB -->|encrypts the ballot in the browser| RE
    RE -->|signed yes or no| WEB
    WEB --> COIL
    WEB --> SEAL
```

Decisions that took the most thought:

- **Standing ballots.** In version 1 people voted in every round. Because silence already paid the creator, showing up was close to objecting. In version 2 a ballot is locked once and waits, so there is no list of people who came to object.
- **Ballot changes look alike.** Sealing the same answer again and changing it use the same call and the same size. The gas is the same too, once the cost of the random bytes is taken off.
- **Leaving does not need Zama.** If the encryption service is down, holders still get their tokens, at the latest three days after a count that got stuck. Their ballots are taken out of the count later.
- **Locked tokens keep earning.** The token pays its holder rewards to whoever holds the tokens, which would be our contract. The Seal passes them on to the people who locked.
- **One copy of The Seal per vault.** The rewards and ballots of two tokens can never mix.
- **The site does not believe the token.** It compares the code of the token, its ForwardVault and its vault with the known contracts before it says "held".
- **No admin.** Nobody can change the rules, pause the vault or move the money. The price is that a bug cannot be fixed for tokens already launched.

| Folder | Contents |
| --- | --- |
| [`andromalius/contracts`](andromalius/contracts) | Solidity contracts and Foundry tests |
| [`andromalius/web`](andromalius/web) | The website: plain JavaScript, WebGL, Vite, viem, Zama SDK |
| [`spikes`](spikes), [`SPIKE_LOG.md`](SPIKE_LOG.md) | Each integration tried before it was built, including what failed |
| [`andromalius/README.md`](andromalius/README.md) | Addresses, all evidence and developer notes |

## Security

**65 contract tests pass**, five of them for the testnet handout. Among them are random stories checked against a plain copy of the rules. We planted 12 faults on purpose, one at a time, and the tests caught all 12. [Slither](https://github.com/crytic/slither) reported 39 entries, which we went through one by one.

Our own line-by-line review found one real bug that the tools missed. A creator could complete the 5% with a second wallet, pull it out after the window, and be paid without a count. It is fixed and has its own test. We deployed the fixed contracts the same day and compared both on testnet, right after a window ended: the old contracts would let the creator's wallet leave, the new ones refuse.

> Tokens launched on 23 December still run the old contracts, because contracts without an admin cannot be patched. The website says so on their pages.

The findings, and the risks we accept, are in [SECURITY.md](andromalius/SECURITY.md). This was a review by ourselves, not an audit.

## Evidence on BSC testnet

| What happened | Proof |
| --- | --- |
| Objection passed and the release was delayed, through the website | [transaction](https://testnet.bscscan.com/tx/0x446d63cc6fe89917b0cf728dbe2a9af4c8551009a76b25c1badafa8d749dc112) |
| Two of the five wallets seal again, one with a new answer, and the next release is paid. The other three ballots count again by themselves | [transaction](https://testnet.bscscan.com/tx/0xaee1d8a054a5c0db38baa4b700c5d852eea95c85693061bbb7a05980375af280) |
| Fixed contracts: [creator asks](https://testnet.bscscan.com/tx/0x253d5d81afc4fa6315ecb5f0d30c4991f21474e45e6d9ce2dac35a68a7c694af), the objection passes, the release is delayed | [transaction](https://testnet.bscscan.com/tx/0x8036c8c118d4c230e466e092839ca60103dff913ef531d5260535420b64153fc) |
| Fixed contracts: two wallets seal again and the next release is paid | [transaction](https://testnet.bscscan.com/tx/0xc1023eda3445f8b0e6e0fa75772ea7d75b1f9d7fbafba11a56697b5b30ba4f5d) |
| A ballot sealed with MetaMask on the public site | [transaction](https://testnet.bscscan.com/tx/0x642dc616b76d7b345682c640b1f24b605f134d90c81c77c40c1223f1e2fb76c6) |
| A ballot sealed on the public site with a guest wallet, by a script in a phone-sized browser | [transaction](https://testnet.bscscan.com/tx/0x0403110597762102861e5fadca308c9c8f2f0ae00c923ffb79c3d657b4e96316) |
| A verdict opened with MetaMask on the public site, signed by Zama | [transaction](https://testnet.bscscan.com/tx/0x1aef899f56fd81aa63eec61d2fde0f4029a9fc39e90ea8d3bac688cc7a4a8319) |
| A creator [launches](https://testnet.bscscan.com/tx/0xdf14d25486ad75814f640fea9a4ba5fae6c59786fb98a7a6dd8d65689500f721) and stays silent for longer than the five minutes of this [test token](https://andromalius.vercel.app/#0xa3BB1AF1643503449d290F250e47c890eF6B2283). Holders share the held royalty in ten parts, and all of it reaches them | [first part](https://testnet.bscscan.com/tx/0x51509ab7d5d84c3627c00da2fef4fb4da339e77b94271f3eab4937e9875809e7), [last part](https://testnet.bscscan.com/tx/0x2e6568ec1bca2ee492b9db87cc633a0a45f43910961b2e5500d7c29f17a9d754) |
| Two of them collect, one with tokens still locked in a ballot | [transaction](https://testnet.bscscan.com/tx/0x9a98c5972c1b0b7af6065236a3c14ada8c61b4f728dcdf060d536af4ef23e0c5), [transaction](https://testnet.bscscan.com/tx/0x85f9ddd03edf7b756b261fd2f8eca5dd871516501c0caafa6c249ec97888ac42) |
| Five wallets of this [test token](https://andromalius.vercel.app/#0xAa9D49DeB01C2E07C42cB4bb81CDf4194fa82c88) object to everything. Two requests in a row are delayed, and the third is paid at once and without a count | [first delay](https://testnet.bscscan.com/tx/0x0f7b95753a086c41778d165508100f9d2bc75d193401e22edd8b5ad215c44835), [second delay](https://testnet.bscscan.com/tx/0x4e312d1ad237f4a2af1be7f3791a0beec8a4a07343bbbd4641382a5cc72c4292), [payment](https://testnet.bscscan.com/tx/0xc6930fe7872340d7b84f19b2759e6f5b17dd2a39cf4a3cce64e80d7e5aca0527) |
| Our attack that read the last ballot | [transaction](https://testnet.bscscan.com/tx/0xdcab605c09dd70c63cfd10b6fc08e6f9e80deeb431e55b9582f1b9c2793d2f3a) |

All wallets in these rounds belong to the team. The tokens were launched on our own copy of OpenFour, made with their fork kit, because the official testnet only accepts launches signed by the Four.meme API.

**Not shown on testnet yet:** a round with independent holders, and the website on a real phone.

## Run it

Needs Git, Node.js 24 and [Foundry](https://getfoundry.sh). On Windows, use Git Bash.

```bash
git clone https://github.com/agadape/andromalius && cd andromalius

# contracts and tests
cd andromalius/contracts
bash setup.sh
forge test

# website, opens on http://localhost:5220
cd ../web
npm install
npm run dev
```

No keys are needed for either.

**Is the code on testnet the code in this repository?** After `bash setup.sh`:

```bash
cd andromalius/contracts
npm run check
```

It builds the contracts on your computer, compares them byte by byte with BSC testnet, and follows four of our test tokens to their vaults. It takes about ten seconds, only reads, and needs no wallet. Add a token address to check one you launched: `npm run check -- 0x...`. It does not check what the contracts of OpenFour and Zama do.

## What comes next

1. A round with independent holders on testnet.
2. Talks with creators: would they launch with this, and what would they ask for in return?
3. An outside audit.
4. Mainnet, once Zama's relayer serves BNB Chain. It refused us without an API key in December 2026, and without it no ballot can be sealed.

## Built on, and prior work

- [OpenFour](https://github.com/four-meme-community/openfour-docs): launch contracts and the vault base class (MIT, copied without changes).
- [Zama FHEVM](https://docs.zama.org): encryption, decryption and test tools.
- [nobody-moves](https://github.com/chotimontheway/nobody-moves) already combined locked tokens with a sealed Zama ballot, and [openfour-agentid-vault](https://github.com/boowenchen/openfour-agentid-vault) already released royalty in steps. Three projects of the same weeks also let holders object in secret, see [the comparison](#how-it-differs-from-the-closest-projects). What we add is a sealed ballot that stands and waits, and can delay each royalty release but never keep the money.

Everything in `andromalius/` was made for this hackathon, apart from the copied base class in `contracts/src/vendor`. [MIT licence](LICENSE).
