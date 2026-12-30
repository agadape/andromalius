# Privacy and limits

## Who can see what

| Information | Holder | Creator | Public | Zama |
| --- | --- | --- | --- | --- |
| Your ballot | Yes, your own | No | No | Only if enough of its key holders work together |
| How many tokens object, at any time | No | No | No | Same |
| Final yes or no | Yes | Yes | Yes | Yes |
| Your wallet, locked amount, and when you join, seal again or leave | Yes | Yes | Yes | Yes |

The ballot is encrypted in the browser. The contract adds ballots without opening them and marks only the final yes or no of each release as public.

## Who might attack, and what stops them

| Who | Wants | What stops them | What is left |
| --- | --- | --- | --- |
| Creator | To know who objects | Ballots and the total stay encrypted. The answer alone never proves one ballot | Locking tokens may already look like distrust |
| Creator with many wallets | To read the ballot of one holder | At least five wallets behind every answer | **Works if the creator owns all the others.** See below |
| Creator | To measure the objection by asking often | One question per step, also after the last step | One yes or no per step |
| Creator | To ask while few people are locked in | Holders can still join until the window ends | They have to notice in time |
| Creator | To outvote holders | One wallet counts for 1% at most | Many wallets get around it |
| Buyer of votes | Proof of a ballot | A ballot can be sealed again later, and both look the same | The buyer can sit next to the voter |
| Borrower | To decide with borrowed tokens | No leaving from the request until the count, no joining after the window | Holding real tokens for the whole window |
| Anyone | To post a false answer | The contract checks Zama's signatures for that exact count | |
| Zama is down | | Leaving works without it, at the latest three days after a stuck count. A stuck release counts as no objection after 3 days | Holders lose that one count |

## Why one answer never proves one ballot

One wallet counts for at most 1% of supply, and 5% is needed before anything is opened. So at least five wallets stand behind every answer, and none has more than a fifth of the count. A passed objection needs 60%, which the others can always reach without you. A failed one always leaves room for your objection.

At the minimum size, two other wallets that share their ballots can be enough to work out yours. With ten equal wallets it takes at least four.

This counts wallets, not people. One person can use many wallets, so five wallets can be fewer than five people.

## We attacked our own vote

We played a curious creator on our own test token (BSC testnet, December 2026).

**What did not work**

- Opening a single ballot or the total through Zama, as the public and as the creator. Refused every time.
- Calculating with someone else's sealed ballot, or using a copy of it from another wallet. Refused. The same call from the rightful sender was accepted.
- Reading the answer from the size, the gas or the sealing time. In 27 sealed ballots with random answers the size and the gas were identical once the cost of the random bytes is taken off. The time showed no clear difference (p = 0.40, a small sample).

**What did work**

- **Owning every other wallet.** With four of five wallets, the creator seals two "object" and two "do not object". Now the answer is the fifth holder's ballot. We did this on testnet and could read it from the answer.

How often one answer proves the ballot of one chosen holder, calculated for equal wallets when half of the holders object at random and the creator adds four wallets or more:

| Real holders in the count | Ballot proven |
| --- | --- |
| 1 | 100% |
| 2 | 25% |
| 3 | 13% |
| 5 | 3% |
| 10 or more | below 1% |

That table counts only certainty. An answer that proves nothing still helps a guess, because your own ballot is part of it. With five equal wallets, all of them real and undecided, a guess about one ballot is right 69% of the time after one answer, instead of 50%. With ten it is 62%. If the creator owns two or three of the five it is 75%, and with all four others it is 100%.

Try it on the [privacy page](https://andromalius.vercel.app/#privacy): hand wallets to the creator and see when one answer gives your ballot away. The formula behind it is checked against every possible vote for 5 to 12 wallets (`npm test` in `web`).

A creator with enough wallets can also move their own ballots between releases and close in on the number of objections, one question per step. With ten real holders that takes 13 wallets and four steps, if nobody else changes. It gives the number, not the names.

The contract cannot tell whether two wallets belong to one person, so this is a limit and not something we have solved. What protects a holder is real company: the more independent holders, the less an answer says. Two tests keep this limit visible (`test_limit_...`).

## What can still be guessed

- **Locking tokens:** not locking already pays the creator, so people who lock are more likely to object. Ballots now stand for weeks and can change, which weakens the hint but does not remove it.
- **Changes between two releases:** everyone sees who joined, left or sealed again. If only one wallet did, and the answer flipped, its ballot can be worked out. Holders who seal again without changing anything help to hide those who do change.
- **Sealing again at a telling moment:** it costs a network fee, so few people do it for nothing. Someone who seals again right after bad news about the creator has probably changed their mind, and probably towards an objection. The encryption cannot hide the moment.
- **The price of a sealed answer:** buying and selling are public and now decide how much is released. A holder who sells speaks in public. Only the ballot is private.
- **Behaviour:** selling right after a release says something, whatever the ballot was.

## What the website sends out

- **The public BSC node** (publicnode.com, or a BNB Chain node as backup) sees your IP address, the token you look at and, once connected, your wallet.
- **Zama** sees your IP address as soon as you start a ballot, because the page then loads Zama's public key (from Amazon S3) and seals the throwaway "no" described below. It sees your wallet when you seal a ballot, and your IP address when you open a verdict. Its kit also reads a public Sepolia node.
- **Zama's own public chain** records your wallet and the ballot box each time you seal a ballot, seconds before it reaches BNB Chain and even if you never send it. It does not show the choice. We checked this on 29 December 2026 with `spikes/s67_gateway.mjs`.
- **Your choice** leaves the browser only in encrypted form. The page does not store it. While you get a wallet and fill in the form, the page also seals a throwaway "no" to save time. It is made for a random address, not for your wallet, and is never sent to BNB Chain.
- **The host** (Vercel) sees your IP address when you load the page. It does not see which token you open, because that part of the address stays in the browser.
- **A guest wallet** is made in the browser, and its key stays there. To fill it, the page sends its address to our host, so the host can connect that wallet with your IP address. Our code keeps the IP address in memory only, for up to an hour, to count gifts. It is never sent a key, a token or a choice. The gift itself is a public transaction, so everyone can see that a wallet is a guest.
- **On a phone without a wallet,** the page offers a link that opens it in MetaMask. Without the app installed, that link leads to MetaMask's own server, which sees your IP address and this site's name.
- **This browser remembers the last six held tokens you opened,** with their public numbers, so the page has something to show while BNB Chain is slow. They stay in its local storage. Your wallet, amount and choice are not among them, but someone who uses the same browser can see which tokens you opened. Clearing the site data removes them.
- **You can check this list.** The privacy page marks each of these servers once your browser has contacted it.
- **Fonts and code** come from the site itself. There are no analytics. The site's headers block connections to any other server.

## Limits

- **Guest wallets are for trying the product.** They make it easy for one person to vote many times on our demo tokens, and six from one connection is no real barrier. A token of value has no free tokens and no such gifts.
- **An objection buys time, not the money.** It delays a release by one step, and the third request in a row is paid without a count (`test_limit_constantObjectionOnlyDelays`). What trading has freed stays the creator's.
- **A launch that dies still pays its creator a quarter.** That part is free after the first step, whatever happens later. On 44 real tokens, with the settings of our launch page, the median creator would have received about 25% of the royalty of the first four weeks. This is a model without objections, on a small sample that favours larger tokens.
- **Trades can be faked.** It brings no profit: freeing one BNB costs at least one BNB of tax plus the trading fees. But it costs little more than those fees when the tax comes back to the same person, so it is useless rather than expensive. We tried many plans in a model and found none that pays, which is not a proof that none exists (`testFuzz_fakedTradesNeverPay`, `spikes/s75_rules.py`).
- **A dead token can be kept from counting as dead.** Tax of a tenth of what is held, paid once in four steps, is enough. That frees no more than the tax that was paid, but it keeps the rest away from the holders for as long as somebody does it.
- **Short steps weaken the rule.** With steps of minutes a quiet night looks like a dead token, and with very long ones a dead token stays open for months. The creator chooses the length at launch, and the page shows it.
- **The trading rule trusts the token's own tax counter.** It is OpenFour's code, not ours. If the counter breaks, the vault frees less, never more.
- **Being present is easy to fake.** One small transaction now and then (`checkIn`) is enough to count as present. A script can do that for years. The rule for silent creators is for those who lose their key or really stop. It does not depend on this alone any more: when the trading stops, what is held goes to the holders even if the creator is present.
- **The first release can pay for votes.** A creator can use it to buy their own token, which is often cheap by then, spread it over many wallets and defeat later objections. Every wallet counts for 1% at most, but that only makes them use more wallets.
- **Old ballots keep counting.** A ballot sealed on the first day still counts months later, even if its owner has forgotten it or lost the key. We chose this so that nobody has to show up for a release. The price is that an old opinion can decide a new question.
- **The window is chosen by the creator, up to 30 days.** Locked tokens cannot leave from a request until its count, so a long window is a long lock. It is fixed at launch, and the page shows it next to the button that locks.
- **Many wallets:** whoever holds enough tokens in enough wallets can delay a release. They gain nothing from the vault, and only two delays in a row are possible.
- **The creator can vote too,** also from many wallets. A creator with a large share can defeat an objection.
- **Low interest pays the creator.** If the locked tokens count for less than 5% of supply, the release goes through. Of 34 real tokens we read, 13 could have reached that if every holder took part. Among those with 100 holders or more it was 9 of 10.
- **Locked tokens cannot be sold** until you take them out. That is possible at any time except from a request until its count. Anyone can count once the window has ended.
- **Holder sharing needs a holder share above zero** in the token's tax settings at launch. Without it, what a dead token still holds stays locked in the vault for good unless trading comes back. Our launch page always sets a holder share.
- **Late buyers** can earn part of what is shared after the trading stops or a creator disappears. Paying out in ten parts reduces this.
- **If nobody opens the verdict within 3 days,** the release counts as no objection. That can happen because Zama does not answer, or because no holder does it. Anyone can.
- **Only BNB pairs** are supported.
- **No upgrades and no admin in our contracts.** A bug cannot be fixed for tokens already launched.
- **OpenFour can upgrade its ForwardVault,** the contract that passes the royalty to The Coil. Whoever controls that upgrade could redirect royalty that has not arrived yet. The website checks which upgrade source is used, not every future version.
- **Not audited.** Our own review is in [SECURITY.md](SECURITY.md). It found a bug that tokens launched on 23 December 2026 still have.

## Misuse

- A creator could show Andromalius as proof that a token is safe. It covers the royalty only, not their own tokens or the price.
- A rival could organise objections to slow down an honest creator. The limit of two delays caps the damage.
