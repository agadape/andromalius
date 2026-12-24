// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ebool, euint64, externalEbool} from "@fhevm/solidity/lib/FHE.sol";
import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {SealBase, MockToken} from "./Helpers.sol";
import {TheSeal} from "../src/TheSeal.sol";
import {Vm} from "forge-std/Vm.sol";

/// This test contract plays the vault.
contract TheSealTest is SealBase {
    TheSeal internal template;

    function setUp() public override {
        super.setUp();
        template = new TheSeal();
        TheSeal s = TheSeal(Clones.clone(address(template)));
        s.initialize(address(token), address(wbnb));
        _use(s);
    }

    function _ask() internal returns (bool) { seal.open(1 hours); return _count(); }

    // --- One ballot, every release ---

    function test_oneBallotCountsInEveryRelease() public {
        _five(3);
        assertTrue(_ask()); assertTrue(_ask());
        _again(0, false);
        assertFalse(_ask());
        _again(4, true);
        assertTrue(_ask());
    }

    function test_objectionJustMisses() public {
        _five(2);
        _join(5, 99, true); // 299 of 599
        assertFalse(_ask());
        _again(2, true); // 399 of 599
        assertTrue(_ask());
    }

    function test_sixtyPercentIsEnough() public { _five(3); assertTrue(_ask()); }

    function test_joinAndSealAgainWhileTheWindowRuns() public {
        for (uint256 i; i < 4; i++) _join(i, CAP, i < 2);
        seal.open(1 hours);
        _join(4, CAP, true); // reaching the quorum after the request must be possible
        assertTrue(_count());
        seal.open(1 hours);
        _again(4, false);
        assertFalse(_count());
    }

    function test_leavingTakesTheBallotAlong() public {
        _five(3); _join(5, CAP, false); _join(6, CAP, true);
        _leave(0); // 300 against of 600 stays 50%
        assertFalse(_ask());
        assertEq(token.balanceOf(h[0]), 1000e18);
        _leave(5); // 300 of 500... objectors 1, 2, 6
        assertTrue(_ask());
        vm.expectRevert(TheSeal.NotJoined.selector);
        _leaveRaw(0);
    }
    function _leaveRaw(uint256 i) internal { vm.prank(h[i]); seal.leave(); }

    function test_canJoinAgainAfterLeaving() public {
        _five(3);
        _leave(0);
        _join(0, CAP, false);
        assertFalse(_ask());
    }

    // --- Cap and quorum ---

    function test_oneWalletCountsForOnePercentAtMost() public {
        _join(0, 1000, true);
        assertEq(seal.seatOf(h[0]).counted, 100);
        assertEq(token.balanceOf(h[0]), 0);
        assertFalse(_ask(), "one wallet never opens a result");
        _leave(0);
        assertEq(token.balanceOf(h[0]), 1000e18, "everything above the cap comes back too");
    }

    function test_belowQuorumOpensNothing() public {
        for (uint256 i; i < 4; i++) _join(i, CAP, true);
        _join(4, 99, true);
        assertFalse(_ask());
        assertEq(ebool.unwrap(seal.round(1).verdict), bytes32(0));
    }

    function test_nobodyJoined() public { assertFalse(_ask()); }

    function test_burnsDoNotWeakenTheRule() public {
        _join(0, CAP, true);
        token.burn(makeAddr("everybody else"), 2000);
        token.burn(h[7], 1000);
        assertEq(seal.cap(), 100); assertEq(seal.quorum(), 500);
        for (uint256 i = 1; i < 4; i++) _join(i, CAP, true);
        assertFalse(_ask());
    }

    /// Whatever the amounts are, an opened answer fits both "objected" and "did not" for every single wallet.
    function testFuzz_answerNeverProvesOneBallot(uint64[8] memory w, uint8 ballots) public {
        for (uint256 i; i < 8; i++) _join(i, uint64(bound(w[i], 1, 1000)), ballots >> i & 1 == 1);
        bool passed = _ask();
        TheSeal.Round memory r = seal.round(1);
        if (ebool.unwrap(r.verdict) == 0) return;
        uint256 needed = (uint256(r.counted) * 6000 + 9_999) / 10_000;
        for (uint256 i; i < 8; i++) {
            uint256 mine = seal.seatOf(h[i]).counted;
            if (passed) assertGe(r.counted - mine, needed, "could pass without this wallet");
            else assertLt(mine, needed, "could fail although this wallet objects");
        }
    }

    // --- Known limits: what a curious creator can still work out. Same attack on BSC testnet: SPIKE_LOG S44 ---

    /// Whoever secretly owns all other counted wallets can choose their ballots so that the answer IS the last ballot.
    function test_limit_owningEveryOtherWalletShowsTheLastBallot() public {
        bool[2] memory answer; uint256 snap = vm.snapshotState();
        for (uint256 k; k < 2; k++) {
            for (uint256 i; i < 4; i++) _join(i, CAP, i < 2); // creator: two object, two do not
            _join(4, CAP, k == 1); // the only real holder
            answer[k] = _ask();
            vm.revertToState(snap);
        }
        assertFalse(answer[0]); assertTrue(answer[1]);
    }

    /// If one wallet alone sealed again and the answer flipped, everybody knows its new ballot.
    function test_limit_oneChangeThatFlipsTheAnswerIsReadable() public {
        _five(2);
        assertFalse(_ask());
        _again(4, true);
        assertTrue(_ask());
    }

    // --- What stays sealed ---

    function test_onlyTheAnswerIsOpened() public {
        _five(3);
        _ask();
        _again(1, false);
        assertTrue(_acl.isAllowedForDecryption(ebool.unwrap(seal.round(1).verdict)));
        euint64[2] memory v = [seal.total(), seal.seatOf(h[0]).objects];
        for (uint256 i; i < 2; i++) {
            assertFalse(_acl.isAllowedForDecryption(euint64.unwrap(v[i])));
            assertFalse(_acl.isAllowed(euint64.unwrap(v[i]), address(this)), "vault");
            for (uint256 j; j < 8; j++) assertFalse(_acl.isAllowed(euint64.unwrap(v[i]), h[j]), "holder");
        }
    }

    /// Same public story, opposite secret: our events and the gas must not differ.
    function test_joiningAndSealingAgainLookTheSame() public {
        bytes32[2] memory seen; uint256[2] memory used;
        uint256 snap = vm.snapshotState();
        for (uint256 k; k < 2; k++) {
            (externalEbool a, bytes memory pa) = encryptBool(k == 0, h[0], address(seal));
            (externalEbool b, bytes memory pb) = encryptBool(k == 1, h[0], address(seal));
            vm.recordLogs();
            vm.startPrank(h[0]);
            uint256 g = gasleft();
            seal.join(50, a, pa);
            seal.sealAgain(b, pb);
            used[k] = g - gasleft();
            vm.stopPrank();
            Vm.Log[] memory l = vm.getRecordedLogs();
            bytes memory all;
            for (uint256 i; i < l.length; i++) if (l[i].emitter == address(seal)) all = abi.encode(all, l[i].topics, l[i].data);
            seen[k] = keccak256(all);
            vm.revertToState(snap);
        }
        assertEq(seen[0], seen[1]);
        assertApproxEqAbs(used[0], used[1], 500);
    }

    // --- Attempts to cheat ---

    /// Whatever stands when the window ends is what gets counted, even if everybody tries to move afterwards.
    function testFuzz_whatStandsAtTheEndIsCounted(uint8 seats, uint8 ballots, uint8 movers, uint32 late) public {
        uint256 n = bound(seats, 1, 7);
        for (uint256 i; i < n; i++) _join(i, CAP, ballots >> i & 1 == 1);
        seal.open(1 hours);
        vm.warp(uint256(seal.round(1).end) + bound(late, 0, 3 days - 1));
        for (uint256 i; i < n; i++) if (movers >> i & 1 == 1) { vm.expectRevert(TheSeal.WindowRunning.selector); _leaveRaw(i); }
        (externalEbool b, bytes memory p) = encryptBool(false, h[7], address(seal));
        vm.expectRevert(TheSeal.CloseFirst.selector); vm.prank(h[7]); seal.join(CAP, b, p);
        seal.close();
        assertEq(seal.round(1).counted, n * CAP); assertEq(seal.round(1).voters, n);
        uint256 against; for (uint256 i; i < n; i++) if (ballots >> i & 1 == 1) against++;
        if (n >= 5) assertEq(_finalize(), against * 10 >= n * 6);
        _leave(0); // free again as soon as it is counted
    }

    function test_onlyTheVaultAsks() public {
        vm.prank(h[0]);
        vm.expectRevert(TheSeal.NotVault.selector);
        seal.open(1 hours);
    }

    function test_oneQuestionAtATime() public {
        _five(3);
        seal.open(1 hours);
        vm.expectRevert(TheSeal.WrongState.selector); seal.open(1 hours);
        vm.warp(block.timestamp + 1 hours);
        seal.close();
        vm.expectRevert(TheSeal.WrongState.selector); seal.open(1 hours);
    }

    /// Borrowed tokens: after the window nobody can add weight, and nobody can get out before it ends.
    function test_borrowedTokensCannotDecide() public {
        _five(2);
        seal.open(1 hours);
        vm.expectRevert(TheSeal.WindowRunning.selector); _leaveRaw(0);
        vm.warp(block.timestamp + 1 hours);
        (externalEbool b, bytes memory p) = encryptBool(true, h[6], address(seal));
        vm.prank(h[6]); vm.expectRevert(TheSeal.CloseFirst.selector); seal.join(100, b, p);
        (b, p) = encryptBool(true, h[4], address(seal));
        vm.prank(h[4]); vm.expectRevert(TheSeal.CloseFirst.selector); seal.sealAgain(b, p);
    }

    function test_cannotJoinTwiceOrWithNothing() public {
        _join(0, 1, true);
        (externalEbool b, bytes memory p) = encryptBool(true, h[0], address(seal));
        vm.prank(h[0]); vm.expectRevert(TheSeal.AlreadyJoined.selector); seal.join(1, b, p);
        (b, p) = encryptBool(true, h[1], address(seal));
        vm.prank(h[1]); vm.expectRevert(TheSeal.NothingLocked.selector); seal.join(0, b, p);
        vm.prank(h[1]); vm.expectRevert(TheSeal.NotJoined.selector); seal.sealAgain(b, p);
    }

    function test_cannotReuseSomeoneElsesBallot() public {
        (externalEbool b, bytes memory p) = encryptBool(true, h[0], address(seal));
        vm.prank(h[1]);
        vm.expectRevert();
        seal.join(1, b, p);
    }

    function test_fakeOrOldAnswerRejected() public {
        _five(3);
        seal.open(1 hours);
        vm.warp(block.timestamp + 1 hours);
        vm.prank(h[0]); seal.close(); // anyone
        bytes32[] memory v = new bytes32[](1);
        v[0] = ebool.unwrap(seal.round(1).verdict);
        (, bytes memory proof) = publicDecrypt(v);
        vm.expectRevert(); seal.finalize(abi.encode(false), proof);
        seal.finalize(abi.encode(true), proof);
        _again(0, false);
        seal.open(1 hours);
        vm.warp(block.timestamp + 1 hours);
        seal.close();
        vm.expectRevert(); seal.finalize(abi.encode(true), proof);
        assertFalse(_finalize());
    }

    function test_nobodyCallsTheInternalStep() public {
        _join(0, 10, true);
        euint64 mine = seal.seatOf(h[0]).objects;
        vm.prank(h[0]); vm.expectRevert(TheSeal.NotSelf.selector); seal.removeBallot(mine);
    }

    function test_cannotSetUpTwiceOrTheTemplate() public {
        vm.expectRevert(TheSeal.AlreadySet.selector); seal.initialize(address(token), address(wbnb));
        vm.expectRevert(TheSeal.AlreadySet.selector); template.initialize(address(token), address(wbnb));
    }

    function test_feeTokenRejected() public {
        token.setFee(100);
        (externalEbool b, bytes memory p) = encryptBool(true, h[0], address(seal));
        vm.prank(h[0]); vm.expectRevert(TheSeal.TokenTakesFee.selector); seal.join(100, b, p);
    }

    function test_timesAreChecked() public {
        vm.expectRevert(TheSeal.BadDuration.selector); seal.open(0);
        vm.expectRevert(TheSeal.BadDuration.selector); seal.open(31 days);
        _five(3);
        seal.open(1 hours);
        vm.expectRevert(TheSeal.TooEarly.selector); seal.close();
        vm.expectRevert(TheSeal.TooEarly.selector); seal.expire();
    }

    // --- Zama is down ---

    function _down() internal { vm.mockCallRevert(address(_executor), abi.encodeWithSignature("fheSub(bytes32,bytes32,bytes1)"), "down"); vm.mockCallRevert(address(_executor), abi.encodeWithSignature("fheGe(bytes32,bytes32,bytes1)"), "down"); }
    function _up() internal { vm.clearMockedCalls(); vm.mockCall(address(_executor), abi.encodeWithSignature("checkHandleType(bytes32,uint8)"), ""); }

    function test_outageNeverHoldsTokensAndNoGhostBallot() public {
        _five(3); _join(5, CAP, false);
        _down();
        _leave(0);
        assertEq(token.balanceOf(h[0]), 1000e18);
        assertEq(seal.waitingRemovals(), 1);
        _up();
        seal.open(1 hours);
        vm.warp(block.timestamp + 1 hours);
        vm.expectRevert(TheSeal.RemoveFirst.selector); seal.close();
        seal.removeLeft(10);
        assertFalse(_count(), "200 of 500, the ballot that left is gone");
    }

    function test_outageDuringACountHoldsTokensThreeDaysAtMost() public {
        _five(3);
        seal.open(1 hours);
        uint256 end = seal.round(1).end;
        _down();
        vm.warp(end);
        vm.expectRevert(); seal.close();
        vm.warp(end + 3 days - 1);
        vm.expectRevert(TheSeal.WindowRunning.selector); _leaveRaw(0);
        vm.warp(end + 3 days);
        _leave(0);
        assertEq(token.balanceOf(h[0]), 1000e18);
    }

    /// Too little gas may make a call fail, but never leave a ballot behind.
    function test_lowGasCannotLeaveABallotBehind() public {
        _five(3);
        uint256 snap = vm.snapshotState(); uint256 worked;
        for (uint256 g = 60_000; g < 1_500_000; g += 10_000) {
            vm.prank(h[0]);
            try seal.leave{gas: g}() { assertEq(seal.waitingRemovals(), 0); worked++; } catch {}
            vm.revertToState(snap);
        }
        assertGt(worked, 0);
    }

    function test_outageCannotFreezeARelease() public {
        _five(3);
        seal.open(1 hours);
        vm.warp(block.timestamp + 1 hours);
        _down();
        vm.expectRevert(); seal.close();
        vm.warp(block.timestamp + 3 days);
        seal.expire();
        assertEq(uint8(seal.stateOf(1)), uint8(TheSeal.State.Released));
        _up();
        seal.open(1 hours);
        vm.warp(block.timestamp + 1 hours);
        seal.close();
        vm.expectRevert(TheSeal.TooEarly.selector); seal.expire();
        vm.warp(block.timestamp + 3 days);
        seal.expire();
        assertEq(uint8(seal.stateOf(2)), uint8(TheSeal.State.Released));
    }

    // --- Holder rewards ---

    function test_rewardsReachThePeopleBehindTheLock() public {
        _join(0, 1000, true); _join(1, 500, false);
        token.reward(10 ether); // 1500 of 10,000 are locked here, so 1.5 arrive
        vm.prank(h[0]); seal.claimReward();
        assertApproxEqAbs(wbnb.balanceOf(h[0]), 1 ether, 1e4);
        _join(2, 1000, true); // came later, must get nothing of it
        _leave(1); _leave(2);
        assertApproxEqAbs(wbnb.balanceOf(h[1]), 0.5 ether, 1e4);
        assertEq(wbnb.balanceOf(h[2]), 0);
        vm.prank(h[0]); seal.claimReward();
        assertApproxEqAbs(wbnb.balanceOf(h[0]), 1 ether, 1e4, "not twice");
    }

    function test_strangerTriggeringThePayoutChangesNothing() public {
        _join(0, 1000, true);
        token.reward(10 ether);
        address[] memory a = new address[](1); a[0] = address(seal);
        vm.prank(h[7]); token.claimFee(a);
        _join(1, 1000, true);
        _leave(1); _leave(0);
        assertEq(wbnb.balanceOf(h[1]), 0);
        assertApproxEqAbs(wbnb.balanceOf(h[0]), 1 ether, 1e4);
    }

    function test_rewardInTheMiddleOfAJoinGoesToEarlierHolders() public {
        _join(0, 1000, true);
        token.setOnTransfer(10 ether);
        _join(1, 1000, true);
        _leave(1); _leave(0);
        assertEq(wbnb.balanceOf(h[1]), 0);
        assertApproxEqAbs(wbnb.balanceOf(h[0]), 1 ether, 1e4);
    }

    function test_brokenRewardsNeverHoldTokens() public {
        _join(0, 1000, true);
        token.reward(10 ether);
        token.setClaimBroken(true);
        _join(1, 1000, true);
        _leave(1);
        token.setClaimBroken(false);
        address[] memory a = new address[](1); a[0] = address(seal);
        token.claimFee(a);
        wbnb.setBroken(true);
        _leave(0);
        assertEq(token.balanceOf(h[0]), 1000e18);
        wbnb.setBroken(false);
        vm.prank(h[0]); seal.claimReward();
        assertApproxEqAbs(wbnb.balanceOf(h[0]), 1 ether, 1e4, "kept until it could be paid");
    }

    // --- Random stories against a plain copy of the rules ---

    function testFuzz_matchesPlainBook(uint256 seed) public {
        uint256[8] memory w; bool[8] memory o; uint256 paidOut;
        for (uint256 i; i < 24; i++) {
            seed = uint256(keccak256(abi.encode(seed)));
            uint256 k = seed % 8; uint256 act = (seed >> 8) % 5; bool obj = (seed >> 16) & 1 == 1;
            if (w[k] == 0) { uint64 n = uint64(60 + (seed >> 24) % 941); w[k] = n > 100 ? 100 : n; o[k] = obj; _join(k, n, obj); }
            else if (act == 0) { _leave(k); w[k] = 0; }
            else if (act == 1) { _again(k, obj); o[k] = obj; }
            else if (act == 2) { token.reward(1 ether); paidOut += 1 ether; }
            else {
                uint256 all; uint256 against;
                for (uint256 j; j < 8; j++) { all += w[j]; if (o[j]) against += w[j]; }
                assertEq(_ask(), all >= 500 && against * 10_000 >= all * 6000);
            }
        }
        address[] memory a = new address[](8); uint256 got;
        for (uint256 j; j < 8; j++) { if (w[j] > 0) _leave(j); assertEq(token.balanceOf(h[j]), 1000e18); a[j] = h[j]; }
        token.claimFee(a);
        for (uint256 j; j < 8; j++) got += wbnb.balanceOf(h[j]);
        assertApproxEqAbs(got, paidOut * 8 / 10, 1e6, "locked or not, the eight get their share");
        assertEq(seal.counted(), 0); assertEq(seal.voters(), 0); assertEq(seal.totalLocked(), 0);
    }
}
