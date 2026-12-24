// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Test, console} from "forge-std/Test.sol";

interface ITax {
    function rateHolder() external view returns (uint256);
    function quote() external view returns (address);
    function claimableFee(address) external view returns (uint256);
    function claimedFee(address) external view returns (uint256);
    function claimFee(address[] calldata) external;
    function manualFundHolderRewards(uint256) external payable;
    function balanceOf(address) external view returns (uint256);
    function transfer(address, uint256) external returns (bool);
}

/// SPIKE S29. Real demo token on a local copy of BSC testnet. Nothing is sent to the network.
/// Run: forge test --match-contract RewardsFork --fork-url <bsc testnet rpc>
contract RewardsFork is Test {
    ITax constant T = ITax(0x61D8E3d58eb3B2D8a7568896cC0F09F853784a40);
    address constant HOLDER = 0x7Bb432c270C003aEC5028676d24Ba158Af3e75c3;

    function test_rewardsOfLockedTokensCanBeTracked() public {
        if (block.chainid != 97) { vm.skip(true); return; } // only meaningful on a copy of BSC testnet
        console.log("holder share", T.rateHolder());
        address box = address(new Box()); // stands for the contract that holds locked tokens
        vm.prank(HOLDER); T.transfer(box, 1_000_000_000e18);
        ITax q = ITax(T.quote());
        vm.deal(address(this), 1 ether);
        T.manualFundHolderRewards{value: 1 ether}(0);
        uint256 due = T.claimableFee(box);
        console.log("reward owed to the locked tokens (wei)", due);
        assertGt(due, 0, "the box earns, not the people behind it");
        address[] memory a = new address[](1); a[0] = box;
        vm.prank(makeAddr("stranger")); T.claimFee(a); // anyone can trigger the payment
        assertEq(q.balanceOf(box), due);
        assertEq(T.claimedFee(box), due, "running total per token stays readable");
    }
}
contract Box {}
