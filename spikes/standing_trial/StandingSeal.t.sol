// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ebool, euint64, externalEbool} from "@fhevm/solidity/lib/FHE.sol";
import {SealBase} from "../Helpers.sol";
import {StandingSeal} from "./StandingSeal.sol";
import {Vm} from "forge-std/Vm.sol";

contract StandingSealTest is SealBase {
    StandingSeal internal st;
    address internal me = address(this); // plays the vault
    address[3] internal who;

    function setUp() public override {
        super.setUp();
        who = [alice, bob, carol];
        st = _fresh(10_000);
    }

    function _fresh(uint256 cap) internal returns (StandingSeal s) {
        s = new StandingSeal(cap);
        s.create(address(token));
        for (uint256 i; i < 3; i++) { vm.prank(who[i]); token.approve(address(s), type(uint256).max); }
    }
    function _sit(address h, uint64 n, bool obj) internal {
        (externalEbool b, bytes memory p) = encryptBool(obj, h, address(st));
        vm.prank(h); st.sit(me, n, b, p);
    }
    function _reseal(address h, bool obj) internal {
        (externalEbool b, bytes memory p) = encryptBool(obj, h, address(st));
        vm.prank(h); st.reseal(me, b, p);
    }
    function _leave(address h) internal { vm.prank(h); st.leave(me); }
    function _answer() internal returns (bool v) {
        vm.warp(st.bench(me).end);
        st.close(me);
        if (st.bench(me).state == StandingSeal.State.Idle) return false;
        bytes32[] memory h = new bytes32[](1);
        h[0] = ebool.unwrap(st.bench(me).verdict);
        (uint256[] memory c, bytes memory p) = publicDecrypt(h);
        v = c[0] == 1;
        st.finalize(me, abi.encode(v), p);
        assertEq(st.bench(me).objected, v);
    }
    function _ask() internal returns (bool) { st.open(1 hours); return _answer(); }

    function test_oneBallotCountsInEveryRelease() public {
        _sit(alice, 600, true); _sit(bob, 400, false);
        assertTrue(_ask()); assertTrue(_ask()); assertTrue(_ask());
        _reseal(alice, false);
        assertFalse(_ask());
        _reseal(alice, true);
        assertTrue(_ask());
    }

    function test_resealDuringTheWindowCounts() public {
        _sit(alice, 600, false); _sit(bob, 400, false);
        st.open(1 hours);
        _reseal(alice, true);
        assertTrue(_answer());
    }

    function test_lateArrivalsWaitForTheNextRequest() public {
        _sit(alice, 600, true);
        st.open(1 hours);
        _sit(bob, 1000, false); // tries to dilute after the request
        assertTrue(_answer(), "late seat must not count");
        assertFalse(_ask(), "counts from the next one");
    }

    function test_waitingSeatCanChangeAndLeave() public {
        _sit(alice, 600, true);
        st.open(1 hours);
        _sit(bob, 1000, false); _reseal(bob, true); _leave(bob);
        _sit(carol, 900, true); _reseal(carol, false);
        assertTrue(_answer());
        assertFalse(_ask(), "600 of 1500 is under 60%");
    }

    function test_leavingTakesTheBallotAlong() public {
        _sit(alice, 600, true); _sit(bob, 400, false);
        assertTrue(_ask());
        _leave(alice);
        assertEq(token.balanceOf(alice), 1000e18);
        assertFalse(_ask());
        vm.expectRevert(StandingSeal.NoSeat.selector); vm.prank(alice); st.leave(me);
        _leave(bob);
        assertEq(st.bench(me).active, 0);
    }

    function test_noLeavingInTheWindow() public { // also stops borrowed tokens: sit, ask and leave cannot happen in one transaction
        _sit(alice, 600, true);
        st.open(1 hours);
        vm.expectRevert(StandingSeal.WrongState.selector); vm.prank(alice); st.leave(me);
        vm.warp(st.bench(me).end); st.close(me);
        _leave(alice); // free again while the answer is being opened
        assertEq(token.balanceOf(alice), 1000e18);
    }

    function test_strangerCannotAsk() public {
        _sit(alice, 600, true);
        vm.expectRevert(StandingSeal.WrongState.selector); vm.prank(carol); st.open(1);
        vm.expectRevert(StandingSeal.Exists.selector); st.create(address(token));
    }

    function test_capLimitsOneWallet() public {
        st = _fresh(1000); // a tenth of 3000
        _sit(alice, 1000, true); _sit(bob, 300, false);
        assertEq(st.seat(me, alice).counted, 300);
        assertFalse(_ask(), "300 of 600");
        _leave(alice);
        assertEq(token.balanceOf(alice), 1000e18, "everything comes back, also above the cap");
    }

    function test_belowQuorumOpensNothing() public {
        _sit(alice, 299, true);
        assertFalse(_ask());
        assertEq(ebool.unwrap(st.bench(me).verdict), bytes32(0));
    }

    function test_countsStaySealed() public {
        _sit(alice, 600, true); _sit(bob, 400, false);
        _ask(); _reseal(bob, true);
        euint64[4] memory v = [st.bench(me).against, st.bench(me).joining, st.seat(me, alice).objects, st.seat(me, bob).objects];
        address[4] memory x = [me, alice, bob, carol];
        for (uint256 i; i < 4; i++) {
            assertFalse(_acl.isAllowedForDecryption(euint64.unwrap(v[i])));
            for (uint256 j; j < 4; j++) assertFalse(_acl.isAllowed(euint64.unwrap(v[i]), x[j]));
        }
    }

    /// Same public story, opposite reseal: every event of our contract must be identical apart from sealed handles.
    function test_resealLooksTheSame() public {
        _sit(alice, 600, true);
        uint256 snap = vm.snapshotState();
        bytes32[2] memory seen; uint256[2] memory gasUsed;
        for (uint256 k; k < 2; k++) {
            (externalEbool b, bytes memory p) = encryptBool(k == 0, alice, address(st));
            vm.recordLogs();
            vm.prank(alice); uint256 g = gasleft(); st.reseal(me, b, p); gasUsed[k] = g - gasleft();
            Vm.Log[] memory l = vm.getRecordedLogs(); bytes memory all;
            for (uint256 i; i < l.length; i++) if (l[i].emitter == address(st)) all = abi.encode(all, l[i].topics, l[i].data);
            seen[k] = keccak256(all);
            vm.revertToState(snap);
        }
        assertEq(seen[0], seen[1]);
        assertApproxEqAbs(gasUsed[0], gasUsed[1], 200);
    }

    /// Random joins, reseals, leaves and requests against a plain copy of the rules.
    function testFuzz_matchesPlainBook(uint256 seed) public {
        uint64[3] memory w; bool[3] memory o; bool[3] memory live;
        for (uint256 i; i < 14; i++) {
            seed = uint256(keccak256(abi.encode(seed)));
            uint256 k = seed % 3; uint256 act = (seed >> 8) % 4; bool obj = (seed >> 16) & 1 == 1;
            if (w[k] == 0) { w[k] = uint64(100 + (seed >> 24) % 901); o[k] = obj; _sit(who[k], w[k], obj); live[k] = true; }
            else if (act == 0) { _leave(who[k]); w[k] = 0; }
            else if (act == 1) { _reseal(who[k], obj); o[k] = obj; }
            else {
                uint256 tot; uint256 ag;
                for (uint256 j; j < 3; j++) { tot += w[j]; if (o[j]) ag += w[j]; }
                assertEq(_ask(), tot >= 300 && ag * 10_000 >= tot * 6000);
            }
        }
        for (uint256 j; j < 3; j++) { if (w[j] > 0) _leave(who[j]); assertEq(token.balanceOf(who[j]), 1000e18); }
    }
}
