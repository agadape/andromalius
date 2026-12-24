// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {SealBase, MockToken} from "./Helpers.sol";
import {TheCoil} from "../src/TheCoil.sol";

contract PickyCreator {
    bool public accepts;
    function setAccepts(bool a) external { accepts = a; }
    function ask(TheCoil c) external { c.request(); }
    receive() external payable { require(accepts, "no"); }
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
    address internal constant WBNB = address(0xBB);
    address internal creator = makeAddr("creator");
    address internal author = makeAddr("author");
    TheCoil internal template;
    TheCoil internal coil;

    function setUp() public override {
        super.setUp();
        template = new TheCoil(seal, WBNB, author, 10 minutes, 1 days);
        coil = _make(creator);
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
        uint256 id = coil.roundId();
        cast_(alice, id, 500, objected);
        _skip(1 days);
        seal.close(id);
        assertEq(open_(id), objected);
        coil.settle();
        vm.prank(alice);
        seal.withdraw(id);
    }

    function test_nothingOnDayOne() public {
        assertEq(coil.unlocked(), 0);
        vm.prank(creator);
        vm.expectRevert(TheCoil.NothingUnlocked.selector);
        coil.request();
    }

    function test_fourStepsPayEverything() public {
        for (uint256 i = 1; i <= 4; i++) {
            vm.warp(uint256(coil.start()) + i * 7 days);
            _round(false);
            assertEq(creator.balance, i * 1 ether);
        }
        assertEq(address(coil).balance, 0);
    }

    function test_silenceMeansPaid() public {
        _skip(7 days);
        vm.prank(creator);
        coil.request();
        vm.expectRevert(TheCoil.VoteRunning.selector);
        coil.settle();
        _skip(1 days);
        seal.close(coil.roundId());
        coil.settle();
        assertEq(creator.balance, 1 ether);
    }

    function test_objectionWaitsAFullStep() public {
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
        _royalty(coil, 4 ether);
        _skip(7 days);
        p.ask(coil);
        _skip(1 days);
        seal.close(coil.roundId());
        coil.settle();
        assertEq(address(coil).balance, 4 ether);
        assertEq(coil.paid(), 0);
        assertEq(coil.pending(), 0);
        p.setAccepts(true);
        p.ask(coil);
        _skip(1 days);
        seal.close(coil.roundId());
        coil.settle();
        assertEq(address(p).balance, 1 ether);
    }

    function test_reentryGainsNothing() public {
        GreedyCreator g = new GreedyCreator();
        coil = _make(address(g));
        _royalty(coil, 4 ether);
        _skip(7 days);
        g.ask(coil);
        _skip(1 days);
        seal.close(coil.roundId());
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

    function test_cloneKeepsSharedSettings() public view {
        assertEq(address(coil.seal()), address(seal));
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
