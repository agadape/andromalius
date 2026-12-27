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

    function _royalty(TheCoil c, uint256 n) internal {
        vm.deal(address(this), n);
        (bool ok,) = address(c).call{value: n}("");
        assertTrue(ok);
    }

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

    function test_fourStepsPayEverything() public {
        _five(2);
        for (uint256 i = 1; i <= 4; i++) {
            vm.warp(uint256(coil.start()) + i * 7 days);
            _round(false); // nobody votes again, the five ballots stay
            assertEq(creator.balance, i * 1 ether);
        }
        assertEq(address(coil).balance, 0);
    }

    /// The most that holders can do. Everybody objects every time, and the creator asks as early as the rules allow.
    function test_limit_constantObjectionOnlyDelays() public {
        _five(5);
        uint256[6] memory has = [uint256(0), 0, 3 ether, 3 ether, 3 ether, 4 ether];
        for (uint256 i; i < 6; i++) {
            uint256 next = coil.nextRequestAt();
            vm.warp(next == 0 ? uint256(coil.start()) + 7 days : next);
            if (coil.delays() < 2) {
                _round(true);
            } else {
                vm.prank(creator);
                coil.request(); // the third request in a row is paid at once
            }
            assertEq(creator.balance, has[i]);
        }
        assertLt(block.timestamp, uint256(coil.start()) + 45 days); // six steps of a week and a few windows of a day
        assertEq(address(coil).balance, 0);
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
        vm.expectRevert(TheCoil.CreatorStillHere.selector);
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
        _skip(29 days);
        vm.expectRevert(TheCoil.CreatorStillHere.selector);
        coil.shareWithHolders();
    }

    function test_noSharingDuringAVote() public {
        _skip(7 days);
        vm.prank(creator);
        coil.request();
        _skip(60 days);
        vm.expectRevert(TheCoil.RequestPending.selector);
        coil.shareWithHolders();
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
        _skip(6 days);
        p.ask(coil);
        _skip(1 days);
        seal.close();
        coil.settle();
        assertEq(address(p).balance, 2 ether);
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
        _skip(28 days + 1 hours);
        _round(false);
        assertEq(creator.balance, 4 ether);
        for (uint256 i = 1; i < 4; i++) {
            _royalty(coil, 1);
            vm.prank(creator);
            vm.expectRevert(TheCoil.TooEarly.selector);
            coil.request();
            vm.warp(uint256(coil.start()) + (4 + i) * 7 days);
            _round(false);
        }
        assertEq(seal.roundCount(), 4);
    }

    function test_askingLateDoesNotPushTheScheduleBack() public {
        _skip(13 days);
        _round(false);
        _skip(1 hours);
        assertEq(creator.balance, 1 ether);
        _round(false); // day 14 has passed, no full step of waiting
        assertEq(creator.balance, 2 ether);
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

    function testFuzz_neverUnlocksMoreThanTheSchedule(uint96 first, uint96 second, uint32 wait) public {
        TheCoil c = _make(creator);
        _royalty(c, first);
        _royalty(c, second);
        _skip(wait);
        uint256 steps = uint256(wait) / 7 days;
        if (steps > 4) steps = 4;
        assertEq(c.unlocked(), (uint256(first) + second) * steps / 4);
    }
}
