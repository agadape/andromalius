// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ebool, euint64, externalEbool} from "@fhevm/solidity/lib/FHE.sol";
import {SealBase} from "./Helpers.sol";
import {TheSeal} from "../src/TheSeal.sol";

contract TheSealTest is SealBase {
    uint256 internal id;

    function setUp() public override {
        super.setUp();
        id = seal.open(address(token), 1 hours);
    }

    function _end() internal { vm.warp(block.timestamp + 1 hours); }

    function test_objectionPasses() public {
        cast_(alice, id, 600, true);
        cast_(bob, id, 300, false);
        cast_(carol, id, 100, false);
        _end();
        seal.close(id);
        assertTrue(open_(id));
        assertEq(uint8(seal.stateOf(id)), uint8(TheSeal.State.Objected));
    }

    function test_objectionJustMisses() public {
        cast_(alice, id, 599, true);
        cast_(bob, id, 401, false);
        _end();
        seal.close(id);
        assertFalse(open_(id));
        assertEq(uint8(seal.stateOf(id)), uint8(TheSeal.State.Released));
    }

    function test_belowQuorumOpensNothing() public {
        cast_(alice, id, 299, true); // 299 of 3000 is under 10%
        _end();
        seal.close(id);
        assertEq(uint8(seal.stateOf(id)), uint8(TheSeal.State.Released));
        assertEq(ebool.unwrap(seal.round(id).verdict), bytes32(0));
    }

    function test_quorumBoundaryCounts() public {
        cast_(alice, id, 300, true);
        _end();
        seal.close(id);
        assertTrue(open_(id));
    }

    function test_noVotes() public {
        _end();
        seal.close(id);
        assertEq(uint8(seal.stateOf(id)), uint8(TheSeal.State.Released));
    }

    function test_onlyVerdictIsPublic() public {
        cast_(alice, id, 600, true);
        cast_(bob, id, 400, false);
        _end();
        seal.close(id);
        TheSeal.Round memory r = seal.round(id);
        assertTrue(_acl.isAllowedForDecryption(ebool.unwrap(r.verdict)));
        assertFalse(_acl.isAllowedForDecryption(euint64.unwrap(r.against)), "count must stay sealed");
        assertFalse(_acl.isAllowed(euint64.unwrap(r.against), address(this)), "opener cannot read the count");
        assertFalse(_acl.isAllowed(euint64.unwrap(r.against), alice), "voter cannot read the count");
    }

    function test_cannotVoteTwice() public {
        cast_(alice, id, 1, true);
        (externalEbool b, bytes memory p) = encryptBool(true, alice, address(seal));
        vm.prank(alice);
        vm.expectRevert(TheSeal.AlreadyVoted.selector);
        seal.vote(id, 1, b, p);
    }

    function test_cannotReuseSomeoneElsesBallot() public {
        (externalEbool b, bytes memory p) = encryptBool(true, alice, address(seal));
        vm.prank(bob);
        vm.expectRevert();
        seal.vote(id, 1, b, p);
    }

    function test_cannotVoteLateOrEmpty() public {
        (externalEbool b, bytes memory p) = encryptBool(true, alice, address(seal));
        vm.startPrank(alice);
        vm.expectRevert(TheSeal.NothingLocked.selector);
        seal.vote(id, 0, b, p);
        _end();
        vm.expectRevert(TheSeal.VotingEnded.selector);
        seal.vote(id, 1, b, p);
    }

    function test_cannotCloseOrWithdrawEarly() public {
        cast_(alice, id, 500, true);
        vm.expectRevert(TheSeal.TooEarly.selector);
        seal.close(id);
        vm.prank(alice);
        vm.expectRevert(TheSeal.TooEarly.selector);
        seal.withdraw(id);
    }

    function test_fakeVerdictRejected() public {
        cast_(alice, id, 500, true);
        _end();
        seal.close(id);
        bytes32[] memory h = new bytes32[](1);
        h[0] = ebool.unwrap(seal.round(id).verdict);
        (, bytes memory proof) = publicDecrypt(h);
        vm.expectRevert(); // real proof, flipped answer
        seal.finalize(id, abi.encode(false), proof);
        assertEq(uint8(seal.stateOf(id)), uint8(TheSeal.State.Counting));
    }

    function test_verdictFromAnotherRoundRejected() public {
        uint256 other = seal.open(address(token), 1 hours);
        cast_(alice, id, 400, true);
        cast_(bob, other, 400, false);
        _end();
        seal.close(id);
        seal.close(other);
        bytes32[] memory h = new bytes32[](1);
        h[0] = ebool.unwrap(seal.round(other).verdict);
        (, bytes memory proof) = publicDecrypt(h);
        vm.expectRevert();
        seal.finalize(id, abi.encode(false), proof);
    }

    function test_withdrawReturnsEverythingOnce() public {
        cast_(alice, id, 500, true);
        assertEq(token.balanceOf(alice), 500e18);
        _end();
        vm.startPrank(alice);
        seal.withdraw(id); // possible even before the round is closed
        assertEq(token.balanceOf(alice), 1000e18);
        vm.expectRevert(TheSeal.NothingLocked.selector);
        seal.withdraw(id);
        vm.stopPrank();
        seal.close(id);
        assertTrue(open_(id), "early withdrawal does not change the count");
    }

    function test_expireOnlyAfterAnswerTime() public {
        cast_(alice, id, 500, true);
        _end();
        seal.close(id);
        vm.expectRevert(TheSeal.TooEarly.selector);
        seal.expire(id);
        vm.warp(block.timestamp + seal.ANSWER_TIME());
        seal.expire(id);
        assertEq(uint8(seal.stateOf(id)), uint8(TheSeal.State.Released));
    }

    function test_feeTokenRejected() public {
        token.setFee(100);
        (externalEbool b, bytes memory p) = encryptBool(true, alice, address(seal));
        vm.prank(alice);
        vm.expectRevert(TheSeal.TokenTakesFee.selector);
        seal.vote(id, 10, b, p);
    }

    function test_badDuration() public {
        vm.expectRevert(TheSeal.BadDuration.selector);
        seal.open(address(token), 0);
        vm.expectRevert(TheSeal.BadDuration.selector);
        seal.open(address(token), 31 days);
    }

    function testFuzz_verdictMatchesPlainCount(uint64 a, uint64 b, uint64 c, bool x, bool y, bool z) public {
        a = uint64(bound(a, 100, 1000));
        b = uint64(bound(b, 100, 1000));
        c = uint64(bound(c, 100, 1000));
        cast_(alice, id, a, x);
        cast_(bob, id, b, y);
        cast_(carol, id, c, z);
        _end();
        seal.close(id);
        uint256 against = (x ? a : 0) + (y ? b : 0) + (z ? c : 0);
        assertEq(open_(id), against * 10_000 >= (uint256(a) + b + c) * 6000);
    }
}
