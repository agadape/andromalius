// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {SealBase, MockToken} from "./Helpers.sol";
import {TheCoil} from "../src/TheCoil.sol";
import {TheSeal} from "../src/TheSeal.sol";

contract PickyCreator {
    bool public accepts;
    function setAccepts(bool a) external { accepts = a; }
    function ask(TheCoil c) external { c.request(); }
    receive() external payable { require(accepts, "no"); }
}

/// Needs about 50,000 gas to take a payment, much more than a usual multisig.
contract HungryCreator {
    uint256[2] public log;
    function ask(TheCoil c) external { c.request(); }
    receive() external payable { log[0] = block.number; log[1] = msg.value; }
}

contract GreedyCreator {
    TheCoil public coil;
    uint256 public blocked;
    function ask(TheCoil c) external { coil = c; c.request(); }
    receive() external payable {
        try coil.request() {} catch { blocked++; }
        try coil.settle() {} catch { blocked++; }
    }
}

contract TheCoilTest is SealBase {
    address internal WBNB;
    address internal alice;
    address internal creator = makeAddr("creator");
    address internal author = makeAddr("author");
    TheCoil internal template;
    TheCoil internal coil;

    function setUp() public override {
        super.setUp();
        WBNB = address(wbnb);
        alice = h[0];
        template = new TheCoil(address(new TheSeal()), WBNB, author, 10 minutes, 1 days);
        coil = _make(creator);
        _use(coil.seal());
        _royalty(coil, 4 ether);
    }

    function _params(address c) internal pure returns (TheCoil.Params memory) {
        return TheCoil.Params(c, 7 days, 1 days, 30 days);
    }

    function _init(address quote, TheCoil.Params memory p) internal returns (TheCoil c) {
        c = TheCoil(payable(Clones.clone(address(template))));
        c.initialize(address(token), quote, address(this), new address[](0), abi.encode(p));
    }

    function _make(address c) internal returns (TheCoil) { return _init(WBNB, _params(c)); }

    /// Royalty of a token that gives its whole tax to the creator.
    function _royalty(TheCoil c, uint256 n) internal { _trade(c, n, n); }

    /// Traders paid `tax`, and `n` of it reached the vault.
    function _trade(TheCoil c, uint256 tax, uint256 n) internal {
        token.trade(tax);
        vm.deal(address(this), n);
        (bool ok,) = address(c).call{value: n}("");
        assertTrue(ok);
    }

    /// Enough trading to free everything that is held, with next to no new royalty.
    function _pulse() internal { _trade(coil, 100 ether, 1); }

    function _step(uint256 n) internal { vm.warp(uint256(coil.start()) + n * 7 days); }

    function _skip(uint256 t) internal { vm.warp(block.timestamp + t); }

    function _round(bool objected) internal {
        vm.prank(creator);
        coil.request();
        assertEq(_count(), objected);
        coil.settle();
    }

    function test_nothingOnDayOne() public {
        assertEq(coil.unlocked(), 0);
        vm.prank(creator);
        vm.expectRevert(TheCoil.NothingUnlocked.selector);
        coil.request();
    }

    function test_fourStepsPayEverythingWhileTheTokenLives() public {
        _five(2);
        for (uint256 i = 1; i <= 4; i++) {
            _step(i);
            _round(false); // nobody votes again, the five ballots stay
            assertApproxEqAbs(creator.balance, i * 1 ether, 9);
            _pulse();
        }
        assertLt(address(coil).balance, 9);
    }

    /// The most that holders can do. Everybody objects every time, and the creator asks as early as the rules allow.
    function test_limit_constantObjectionOnlyDelays() public {
        _five(5);
        uint256[6] memory has = [uint256(0), 0, 3 ether, 3 ether, 3 ether, 4 ether];
        for (uint256 i; i < 6; i++) {
            uint256 next = coil.nextRequestAt();
            _pulse(); // the token lives, so only the objections hold the money back
            vm.warp(next == 0 ? uint256(coil.start()) + 7 days : next);
            if (coil.delays() < 2) {
                _round(true);
            } else {
                vm.prank(creator);
                coil.request(); // the third request in a row is paid at once
            }
            assertApproxEqAbs(creator.balance, has[i], 9);
        }
        assertLt(block.timestamp, uint256(coil.start()) + 45 days); // six steps of a week and a few windows of a day
        assertLt(address(coil).balance, 9);
    }

    function test_silenceMeansPaid() public {
        _skip(7 days);
        vm.prank(creator);
        coil.request();
        vm.expectRevert(TheCoil.VoteRunning.selector);
        coil.settle();
        _skip(1 days);
        seal.close();
        coil.settle();
        assertEq(creator.balance, 1 ether);
    }

    /// Found in our own review: the creator completes the quorum with a second wallet and pulls it out after the window.
    function test_creatorCannotBreakTheQuorumAfterTheWindow() public {
        for (uint256 i; i < 4; i++) _join(i, CAP, true);
        _join(4, CAP, false); // the creator's second wallet
        _skip(7 days);
        vm.prank(creator);
        coil.request();
        vm.warp(seal.round(1).end);
        vm.prank(h[4]);
        vm.expectRevert(TheSeal.WindowRunning.selector);
        seal.leave();
        assertTrue(_count(), "four of five object");
        coil.settle();
        assertEq(creator.balance, 0);
        assertEq(coil.delays(), 1);
    }

    /// A stranger applies the verdict with little gas, hoping that only the payment fails.
    function test_lowGasCannotMakeThePaymentFail() public {
        HungryCreator hungry = new HungryCreator();
        coil = _make(address(hungry)); _use(coil.seal()); _royalty(coil, 4 ether);
        _skip(7 days);
        hungry.ask(coil);
        _count();
        uint256 snap = vm.snapshotState(); uint256 worked;
        for (uint256 g = 30_000; g < 400_000; g += 2_500) {
            try coil.settle{gas: g}() { assertEq(address(hungry).balance, 1 ether); worked++; } catch {}
            vm.revertToState(snap);
        }
        assertGt(worked, 0);
    }

    function test_objectionWaitsAFullStep() public {
        _five(3);
        _skip(7 days);
        _round(true);
        assertEq(creator.balance, 0);
        assertEq(coil.delays(), 1);
        _skip(7 days - 1);
        vm.prank(creator);
        vm.expectRevert(TheCoil.TooEarly.selector);
        coil.request();
        _skip(1);
        vm.prank(creator);
        coil.request();
    }

    function test_cannotBeBlockedForever() public {
        _five(3);
        _skip(7 days);
        _round(true);
        _skip(7 days);
        _round(true);
        _skip(7 days);
        uint256 rounds = seal.roundCount();
        uint256 due = coil.unlocked();
        vm.prank(creator);
        coil.request();
        assertEq(seal.roundCount(), rounds, "no third vote");
        assertEq(creator.balance, due);
        assertEq(coil.delays(), 0);
    }

    function test_onlyCreatorAsksAndOnlyOnce() public {
        _skip(7 days);
        vm.prank(alice);
        vm.expectRevert(TheCoil.NotCreator.selector);
        coil.request();
        vm.startPrank(creator);
        coil.request();
        vm.expectRevert(TheCoil.RequestPending.selector);
        coil.request();
    }

    function test_settleNeedsARequest() public {
        vm.expectRevert(TheCoil.NothingPending.selector);
        coil.settle();
    }

    function test_silentCreatorLosesItToHolders() public {
        _skip(30 days);
        vm.expectRevert(TheCoil.NothingForHolders.selector);
        coil.shareWithHolders();
        _skip(1);
        coil.shareWithHolders();
        assertEq(token.sharedWithHolders(), 0.4 ether, "one tenth at a time");
        vm.expectRevert(TheCoil.TooEarly.selector);
        coil.shareWithHolders();
        vm.startPrank(creator);
        vm.expectRevert(TheCoil.VaultAbandoned.selector);
        coil.checkIn();
        vm.expectRevert(TheCoil.VaultAbandoned.selector);
        coil.request();
        vm.stopPrank();
        for (uint256 i; i < 9; i++) { _skip(1 days); coil.shareWithHolders(); }
        assertEq(address(coil).balance, 0);
        assertEq(token.sharedWithHolders(), 4 ether);
        _royalty(coil, 1 ether); // later royalty keeps going to holders
        _skip(1 days);
        coil.shareWithHolders();
        assertEq(token.sharedWithHolders(), 5 ether);
    }

    function test_checkInKeepsTheVault() public {
        _skip(29 days);
        vm.prank(creator);
        coil.checkIn();
        _pulse();
        _skip(29 days);
        _pulse();
        vm.expectRevert(TheCoil.NothingForHolders.selector);
        coil.shareWithHolders();
    }

    function test_noVerdictOfAbsenceDuringAVote() public {
        _pulse();
        _skip(7 days);
        vm.prank(creator);
        coil.request();
        _pulse();
        _skip(31 days);
        vm.expectRevert(TheCoil.NothingForHolders.selector);
        coil.shareWithHolders();
        assertFalse(coil.abandoned());
    }

    function test_tokenWithoutHolderRewardsStaysWithCreator() public {
        token.setRewardsOff(true);
        _skip(31 days);
        vm.expectRevert("TaxToken: holder rewards disabled");
        coil.shareWithHolders();
        assertFalse(coil.abandoned());
        vm.prank(creator);
        coil.checkIn();
    }

    function test_refusedPaymentDoesNotLock() public {
        PickyCreator p = new PickyCreator();
        coil = _make(address(p));
        _use(coil.seal());
        _royalty(coil, 4 ether);
        _skip(7 days);
        p.ask(coil);
        _skip(1 days);
        seal.close();
        coil.settle();
        assertEq(address(coil).balance, 4 ether);
        assertEq(coil.paid(), 0);
        assertEq(coil.pending(), 0);
        p.setAccepts(true);
        _pulse();
        _skip(6 days);
        p.ask(coil);
        _skip(1 days);
        seal.close();
        coil.settle();
        assertApproxEqAbs(address(p).balance, 2 ether, 9);
    }

    function test_reentryGainsNothing() public {
        GreedyCreator g = new GreedyCreator();
        coil = _make(address(g));
        _use(coil.seal());
        _royalty(coil, 4 ether);
        _skip(7 days);
        g.ask(coil);
        _skip(1 days);
        seal.close();
        coil.settle();
        assertEq(g.blocked(), 2);
        assertEq(address(g).balance, 1 ether);
    }

    function test_badParamsRefused() public {
        TheCoil.Params memory p = _params(address(0));
        _refused(p);
        p = _params(creator); p.voteTime = 1; _refused(p);
        p = _params(creator); p.stepTime = p.voteTime - 1; _refused(p);
        p = _params(creator); p.absentTime = p.stepTime - 1; _refused(p);
        p = _params(creator); p.absentTime = type(uint64).max; _refused(p);
    }

    function _refused(TheCoil.Params memory p) internal {
        TheCoil c = TheCoil(payable(Clones.clone(address(template))));
        vm.expectRevert(TheCoil.BadParams.selector);
        c.initialize(address(token), WBNB, address(this), new address[](0), abi.encode(p));
    }

    function test_onlyNativePairs() public {
        TheCoil c = TheCoil(payable(Clones.clone(address(template))));
        vm.expectRevert(TheCoil.OnlyNativePairs.selector);
        c.initialize(address(token), address(0xCC), address(this), new address[](0), abi.encode(_params(creator)));
    }

    function test_cannotInitializeTwiceOrTheTemplate() public {
        bytes memory raw = abi.encode(_params(alice));
        vm.expectRevert();
        coil.initialize(address(token), WBNB, alice, new address[](0), raw);
        vm.expectRevert();
        template.initialize(address(token), WBNB, alice, new address[](0), raw);
    }

    /// Every answer is a hint about the sealed total, so dust must not buy extra questions, also after the last step.
    function test_oneQuestionPerStep() public {
        _five(2);
        _step(3);
        _pulse();
        _step(4);
        _skip(1 hours);
        _round(false);
        assertApproxEqAbs(creator.balance, 4 ether, 9);
        for (uint256 i = 1; i < 4; i++) {
            _royalty(coil, 100);
            vm.prank(creator);
            vm.expectRevert(TheCoil.TooEarly.selector);
            coil.request();
            _step(4 + i);
            _round(false);
        }
        assertEq(seal.roundCount(), 4);
    }

    function test_askingLateDoesNotPushTheScheduleBack() public {
        _skip(8 days);
        _pulse();
        _skip(5 days);
        _round(false);
        _skip(1 hours);
        assertEq(creator.balance, 1 ether);
        _round(false); // day 14 has passed, no full step of waiting
        assertApproxEqAbs(creator.balance, 2 ether, 9);
    }

    function test_vaultsDoNotShareASeal() public {
        TheCoil other = _make(creator);
        assertTrue(address(other.seal()) != address(coil.seal()));
        assertEq(other.seal().vault(), address(other));
        assertEq(address(other.seal().token()), address(token));
    }

    function test_abandonedRoyaltyReachesLockedHolders() public {
        _join(0, 1000, true);
        _skip(31 days);
        coil.shareWithHolders();
        vm.prank(h[0]);
        seal.claimReward();
        assertApproxEqAbs(wbnb.balanceOf(h[0]), 0.04 ether, 1e4, "a tenth of 4, a tenth of supply");
    }

    function test_cloneKeepsSharedSettings() public view {
        assertEq(coil.sealTemplate(), template.sealTemplate());
        assertEq(coil.authorWallet(), author);
        assertEq(coil.status().absentAfter, coil.start() + 30 days);
    }

    // ---- Released only while the token lives ----

    /// The hole of version 2.1: a creator who only waited got all of the royalty of a dead token.
    function test_deadTokenPaysAQuarterAndTheRestGoesToHolders() public {
        for (uint256 i = 1; i <= 8; i++) {
            _step(i);
            if (coil.unlocked() > 0) _round(false);
            else { vm.prank(creator); coil.checkIn(); } // the creator is there, but nobody trades
        }
        assertEq(creator.balance, 1 ether);
        assertFalse(coil.abandoned());
        for (uint256 i; i < 10; i++) { coil.shareWithHolders(); _skip(1 days); }
        assertEq(token.sharedWithHolders(), 3 ether);
        assertEq(address(coil).balance, 0);
        vm.expectRevert(TheCoil.NothingForHolders.selector);
        coil.shareWithHolders();
    }

    /// Every step is held the same way, so waiting with the crowd until the second step brings nothing.
    function test_holdingTheCrowdBackBringsNothing() public {
        coil = _make(creator);
        _step(1);
        _royalty(coil, 4 ether);
        _step(20);
        assertEq(coil.unlocked(), 1 ether);
        assertEq(coil.status().forHolders, 3 ether);
    }

    function test_steadyTokenIsPaidOneStepLater() public {
        coil = _make(creator);
        for (uint256 i; i < 10; i++) { _step(i); _royalty(coil, 1 ether); }
        _step(10);
        assertEq(coil.unlocked(), 9.25 ether);
        assertEq(coil.status().held, 0.75 ether);
    }

    /// 1 BNB of tax frees 1 BNB at most, so a token that shares more of its tax empties the held part sooner.
    function test_sharingMoreTaxFreesMore() public {
        _step(1);
        uint256 snap = vm.snapshotState();
        _trade(coil, 1 ether, 1 ether); // all of the tax is royalty
        _step(2);
        assertEq(coil.unlocked(), 2 ether, "1 at launch, now a quarter of the new BNB and 0.75 held ones");
        assertEq(coil.status().held, 3 ether);
        vm.revertToState(snap);
        _trade(coil, 1 ether, 0.5 ether); // the holders get the other half
        _step(2);
        assertEq(coil.unlocked(), 2 ether, "the same money for half the royalty");
        assertEq(coil.status().held, 2.5 ether);
    }

    function test_neverMoreThanAQuarterPerStep() public {
        _step(1);
        _trade(coil, 100 ether, 4 ether); // a very good second step
        assertEq(coil.unlocked(), 1 ether, "the running step frees nothing yet");
        _step(2);
        assertEq(coil.status().held, 3 ether, "all of the first step is free");
        assertEq(coil.unlocked(), 4 ether, "two quarters of 8");
    }

    function test_fourQuietStepsInARow() public {
        _step(3); // one quarter at step 1, then steps 2 and 3 were silent
        assertEq(coil.status().quiet, 2);
        _trade(coil, 0.3 ether - 1, 1); // just under a tenth of the 3 that are held
        _step(4);
        assertEq(coil.status().quiet, 3);
        _trade(coil, 0.3 ether, 1); // enough
        _step(5);
        assertEq(coil.status().quiet, 0);
        _step(8);
        assertEq(coil.status().forHolders, 0);
        uint256 held = coil.status().held;
        uint256 due = coil.unlocked();
        _step(9);
        assertEq(coil.status().forHolders, held);
        assertEq(coil.status().held, 0);
        assertEq(coil.unlocked(), due, "what was freed stays with the creator");
    }

    function test_tokenThatWakesUpStartsAgain() public {
        _step(5);
        vm.prank(creator);
        coil.checkIn();
        _royalty(coil, 2 ether);
        _step(6);
        assertEq(coil.unlocked(), 1.5 ether);
        assertEq(coil.status().held, 1.5 ether);
        assertEq(coil.status().forHolders, 3 ether, "what the holders got stays theirs");
        coil.shareWithHolders();
        assertEq(token.sharedWithHolders(), 0.3 ether);
    }

    /// A token can wake up and die again. The second time is shared in ten parts like the first.
    function test_aSecondDeathIsSharedInTenPartsToo() public {
        for (uint256 life; life < 2; life++) {
            for (uint256 i; i < 5; i++) { _skip(7 days); vm.prank(creator); coil.checkIn(); }
            for (uint256 i; i < 10; i++) {
                coil.shareWithHolders();
                assertEq(token.sharedWithHolders(), life * 3 ether + (i + 1) * 0.3 ether);
                _skip(1 days);
            }
            if (life == 0) _royalty(coil, 4 ether);
        }
        assertFalse(coil.abandoned());
        assertEq(coil.unlocked(), 2 ether);
    }

    /// A vote about the freed part does not hold up the holders' part, and the two never mix.
    function test_sharingAndPayingSideBySide() public {
        _step(5);
        vm.prank(creator);
        coil.request();
        coil.shareWithHolders();
        assertFalse(_count());
        coil.settle();
        assertEq(creator.balance, 1 ether);
        assertEq(token.sharedWithHolders(), 0.3 ether);
        assertEq(address(coil).balance, coil.status().forHolders);
    }

    /// The creator disappears while the held part is being shared. Then everything goes to the holders.
    function test_creatorLeavesDuringTheSharing() public {
        _step(4);
        vm.prank(creator);
        coil.checkIn();
        _step(5);
        for (uint256 i; i < 5; i++) { coil.shareWithHolders(); _skip(1 days); }
        assertEq(coil.status().dripsLeft, 5);
        _step(9);
        for (uint256 i; i < 10; i++) {
            coil.shareWithHolders();
            _skip(7 days); // quiet steps must not start the ten parts over again
        }
        assertTrue(coil.abandoned());
        assertEq(token.sharedWithHolders(), 4 ether);
        assertEq(address(coil).balance, 0);
    }

    function test_onlyRoyaltyIsAccepted() public {
        vm.deal(creator, 1 ether);
        vm.prank(creator);
        (bool ok, bytes memory why) = address(coil).call{value: 1 ether}("");
        assertFalse(ok);
        assertEq(bytes4(why), TheCoil.OnlyRoyalty.selector);
    }

    /// Royalty must arrive even if the token's tax counter fails, and must not count twice afterwards.
    function test_brokenTaxCounterFreesLessNotMore() public {
        _step(1);
        token.setTaxBroken(true);
        _trade(coil, 2 ether, 1 ether);
        assertEq(coil.status().stepTax, 1 ether, "the royalty alone");
        token.setTaxBroken(false);
        _royalty(coil, 1);
        assertEq(coil.status().stepTax, 2 ether + 1, "what was missing, once");
    }

    /// Money is never created or lost, and no step frees more than traders paid in it. Checked against plain arithmetic.
    function testFuzz_everyBnbIsAccountedFor(uint64[8] calldata tax, uint8[8] calldata part, uint8 idle, uint8 asks) public {
        coil = _make(creator);
        uint256 held; uint256 earned; uint256 received; uint256 quiet; uint256 left;
        for (uint256 n; n < 8; n++) {
            uint256 royalty = uint256(tax[n]) * part[n] / 255;
            bool silent = (idle >> n) & 1 == 1;
            if (!silent) { // in two payments, some of the tax without a payment of its own
                _trade(coil, tax[n] / 2, royalty / 3);
                _trade(coil, tax[n] - tax[n] / 2, royalty - royalty / 3);
            }
            uint256 t = silent ? 0 : tax[n];
            if (silent) royalty = 0;
            _step(n + 1);
            uint256 own = royalty / 4;
            uint256 free = own + held < t ? own + held : t; // `own` is never above `t`, royalty is a part of the tax
            quiet = t * 10 < held ? quiet + 1 : 0;
            uint256 before = earned;
            earned += free; received += royalty; held = held + royalty - free;
            if (quiet == 4) { left += held; held = 0; quiet = 0; }
            TheCoil.Status memory s = coil.status();
            assertLe(earned - before, t);
            assertEq(s.held, held);
            assertEq(s.quiet, quiet);
            assertEq(s.forHolders, left);
            assertEq(s.received, received);
            uint256 most = received * (n + 1 > 4 ? 4 : n + 1) / 4;
            assertEq(s.unlocked, (most < earned ? most : earned) - s.paid);
            assertEq(address(coil).balance, received - s.paid);
            if ((asks >> n) & 1 == 1 && s.unlocked > 0 && s.pending == 0) {
                vm.prank(creator);
                coil.request(); // writes the book in between, which must not change any number
            }
        }
    }

    /// The creator fakes trades in one step. As long as the token would have lived anyway, this never frees more than it costs.
    function testFuzz_fakedTradesNeverPay(uint64[8] calldata tax, uint8 when, uint64 fake, uint8 part) public {
        uint256[2] memory freed;
        for (uint256 run; run < 2; run++) {
            coil = _make(creator);
            for (uint256 n; n < 8; n++) {
                uint256 t = uint256(tax[n]) + (run == 1 && n == when % 8 ? fake : 0);
                _trade(coil, t, t * part / 255);
                _step(n + 1);
            }
            TheCoil.Status memory s = coil.status();
            vm.assume(s.forHolders == 0);
            freed[run] = s.received - s.held;
        }
        assertLe(freed[1], freed[0] + fake + 8, "8 for rounding");
    }
}
