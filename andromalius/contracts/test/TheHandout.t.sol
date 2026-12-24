// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {TheHandout} from "../src/TheHandout.sol";

contract Coin is ERC20 {
    constructor(uint256 supply) ERC20("Coin", "COIN") {
        _mint(msg.sender, supply);
    }
}

/// A token that calls back while it is being handed out.
contract Echo is ERC20 {
    TheHandout internal immutable handout;

    constructor(TheHandout h) ERC20("Echo", "ECHO") {
        handout = h;
        _mint(address(h), 100 ether);
    }

    function transfer(address to, uint256 amount) public override returns (bool) {
        if (balanceOf(address(handout)) > 1 ether) Greedy(to).again();
        return super.transfer(to, amount);
    }
}

contract Greedy {
    TheHandout internal immutable handout;
    ERC20 internal token;

    constructor(TheHandout h) {
        handout = h;
    }

    function go(ERC20 t) external {
        token = t;
        handout.take(t);
    }

    function again() external {
        handout.take(token);
    }
}

contract TheHandoutTest is Test {
    TheHandout internal handout = new TheHandout();
    Coin internal coin = new Coin(10_000 ether);

    function test_everyWalletGetsOnePercentOnce() public {
        coin.transfer(address(handout), 200 ether);
        assertEq(handout.left(coin), 2);
        vm.startPrank(address(1));
        handout.take(coin);
        assertEq(coin.balanceOf(address(1)), 100 ether);
        vm.expectRevert(TheHandout.TakenAlready.selector);
        handout.take(coin);
        vm.stopPrank();
        vm.prank(address(2));
        handout.take(coin);
        assertEq(handout.left(coin), 0);
        vm.prank(address(3));
        vm.expectRevert(TheHandout.Empty.selector);
        handout.take(coin);
        assertFalse(handout.taken(address(coin), address(3)), "can come back once it is filled");
    }

    function test_tokensAreCountedApart() public {
        Coin other = new Coin(500 ether);
        coin.transfer(address(handout), 100 ether);
        other.transfer(address(handout), 5 ether);
        vm.startPrank(address(1));
        handout.take(coin);
        handout.take(other);
        assertEq(other.balanceOf(address(1)), 5 ether);
    }

    function test_dustSupplyGivesNothing() public {
        Coin dust = new Coin(99);
        dust.transfer(address(handout), 99);
        assertEq(handout.left(dust), 0);
        vm.expectRevert(TheHandout.Empty.selector);
        handout.take(dust);
    }

    function test_callingBackDoesNotGiveTwice() public {
        Echo echo = new Echo(handout);
        Greedy greedy = new Greedy(handout);
        vm.expectRevert(TheHandout.TakenAlready.selector);
        greedy.go(echo);
    }

    function test_cannotLiveOnMainnet() public {
        vm.chainId(56);
        vm.expectRevert(TheHandout.TestnetOnly.selector);
        new TheHandout();
    }
}
