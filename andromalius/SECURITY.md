# Security review

Our own review of version 2, made on 24 December 2026. **It is not an audit.** The people who wrote the contracts also reviewed them.

Covered: [`TheCoil.sol`](contracts/src/TheCoil.sol) and [`TheSeal.sol`](contracts/src/TheSeal.sol), and how they are called by OpenFour's TaxToken and ForwardVault. Not covered: the inner workings of OpenFour, Zama and OpenZeppelin.

## What we did

| Method | Result |
| --- | --- |
| Read both contracts line by line, looking for ways to be paid without a count, to keep someone's tokens, or to read a ballot | One bug, fixed (F1). Six accepted risks (R1 to R6) |
| Slither 0.11.6, 76 detectors | 39 entries, no new problem. It did not find F1 |
| 65 contract tests, five of them for the testnet handout and four with random input, repeated 500 times with three different seeds | All pass |
| 12 faults planted one at a time | All 12 caught |
| Holder rewards against the real token on a copy of BSC testnet | Pass |
| Attacks on the privacy of ballots, live | See [PRIVACY.md](PRIVACY.md) |

Raw output: [Slither](../spikes/logs/s45_slither.txt), [planted faults](../spikes/logs/s45_faults.txt) and the [script](../spikes/s45_faults.py) behind them.

## F1. Paid without a count, by breaking the quorum after the window

**Serious. Found and fixed on 24 December 2026. Version 2.1 on testnet has the fix. Tokens launched on 23 December run version 2 and keep the bug. The website warns on their pages.**

Leaving was blocked while a window ran, but not between its end and the count. In that gap nobody can join any more. A creator could:

1. see four holders with 4% of supply, all objecting,
2. complete the 5% with a second wallet, so that the page says a count will happen and nobody else hurries to join,
3. ask for the release and wait for the window to end,
4. leave with the second wallet, count and collect, all in one transaction. The count is below 5%, so nothing is opened and the creator is paid.

We reproduced this in a test on the old code. Now a seat stays until the count is done. Anyone can count as soon as the window has ended. If nobody manages to, for example during an outage of the encryption service, leaving opens again after three days.

Tests: `test_creatorCannotBreakTheQuorumAfterTheWindow`, `testFuzz_whatStandsAtTheEndIsCounted`, `test_outageDuringACountHoldsTokensThreeDaysAtMost`.

On testnet we asked both versions the same question, "may the creator's wallet leave now?", after the window had ended and before the count. Version 2 said yes. Version 2.1 said no (`WindowRunning`), the [count](https://testnet.bscscan.com/tx/0xcd77c14a601cdfa1d589bbbae93b9dbd0f7117c600a6572497ab66b975e28ac6) went ahead, the objection passed and the [release was delayed](https://testnet.bscscan.com/tx/0x8036c8c118d4c230e466e092839ca60103dff913ef531d5260535420b64153fc). Leaving was possible again after the count. We only asked version 2, we did not take the payment. Logs: [new](../spikes/logs/s46_trick_new.txt), [old](../spikes/logs/s46_trick_old.txt).

## Only on testnet

- **The key that approves launches is public.** It is in the website so that anyone can launch on our copy of OpenFour. It owns nothing. We tried to pause, change the approver and take ownership with it, and the contract refused. Anyone can use it to launch a token with any name, so a name on testnet proves nothing.
- **Free test tokens reach wallets, not people.** The Handout gives each wallet 1% once. One person with several wallets can decide the vote of a demo token. Read the demo tokens as a way to try the product, not as a real vote.
- **Guest wallets are filled from a small purse.** [guest.js](web/api/guest.js) sends 0.001 test BNB to an address that has almost none. Someone with many connections can empty the purse. Then no new guest wallets can be made until we fill it again, and nothing else is affected. The purse key is a server secret, holds test BNB only and has no rights in any contract.

## Accepted risks

- **R1. Somebody has to open the verdict.** If nobody counts and posts the answer within three days, the release goes through as "no objection". A creator can simply wait. Anyone can do both steps, and one objecting holder is enough as long as Zama answers. If Zama is silent for three days, the creator is paid even if everybody objected. Without this rule an outage could lock the royalty forever.
- **R2. Wallets are not people.** One person with enough tokens in enough wallets can delay a release, defeat an objection or, by owning all the other counted wallets, read the last ballot. No contract can see this.
- **R3. Sharing with holders happens at one moment.** After a creator disappears, each of the ten parts goes to whoever holds the token right then. Somebody can buy shortly before and sell shortly after. Borrowed money may make this possible inside one transaction. We have not tried it. Paying in ten parts and the token's own tax make it less attractive, but on a token with little liquidity they may not be enough.
- **R4. OpenFour can upgrade its ForwardVault.** Whoever controls that upgrade could redirect royalty that has not reached The Coil yet. What is already held is out of reach.
- **R5. No admin, no upgrade.** Nobody can take the money or change the rules, and nobody can repair a bug in a token that is already launched. F1 shows what that costs.
- **R6. An objection only delays, and a creator can fake presence or buy votes with the first release.** These follow from the rules and are not bugs. The numbers are in [PRIVACY.md, Limits](PRIVACY.md#limits).

Smaller points:

- The testnet template allows windows as short as one minute, for demos. A mainnet template needs a longer minimum, because holders have to notice a request.
- Wrapped BNB sent to The Coil by mistake stays there. The royalty itself arrives as BNB.
- A creator wallet that refuses BNB does not lose the money. It stays in the vault until the next step.

## What Slither reported

| Entries | Why we left them |
| --- | --- |
| Sends BNB to an arbitrary address | The only receivers are the creator and the token, both fixed at launch |
| Reentrancy | The Seal's holder functions share one lock. The Coil clears the request before it pays. `test_reentryGainsNothing` tries it |
| Uses time for comparisons | Steps and windows are measured in time. The shortest we expect in real use is hours, far above what a block producer can shift |
| Divides before multiplying | Meant: only whole steps and whole tokens count |
| Strict comparison with zero | These are checks for "nothing to do" |
| Ignored return values, missing zero checks | Zama's calls return the same value again. The constructor values are set once by us and can be read on chain |

## Repeat it

```bash
cd contracts
bash setup.sh
forge test
python ../../spikes/s45_faults.py
pip install slither-analyzer
slither . --filter-paths "node_modules|lib/|test/|script/|archive/" --exclude-informational --exclude-optimization
```

The fault script changes the contracts for a moment and puts them back. Run it on a clean copy.
