// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title The Handout
/// @notice Testnet only. Gives every wallet 1% of a demo token once, so that a visitor can seal a ballot.
///         Anybody fills it with a plain transfer. There is no owner, and nobody can take the tokens back out in one go.
/// @dev One person can use many wallets. That is fine for worthless test tokens and for nothing else.
contract TheHandout {
    using SafeERC20 for IERC20;

    error TakenAlready();
    error Empty();
    error TestnetOnly();

    event Taken(address indexed token, address indexed wallet, uint256 amount);

    /// @notice token => wallet => has this wallet had its share
    mapping(address => mapping(address => bool)) public taken;

    constructor() {
        if (block.chainid == 56) revert TestnetOnly();
    }

    /// @notice One share: 1% of the supply, the most a wallet can count for in The Seal.
    function share(IERC20 token) public view returns (uint256) {
        return token.totalSupply() / 100;
    }

    /// @notice How many wallets can still be served.
    function left(IERC20 token) external view returns (uint256) {
        uint256 one = share(token);
        return one == 0 ? 0 : token.balanceOf(address(this)) / one;
    }

    function take(IERC20 token) external {
        if (taken[address(token)][msg.sender]) revert TakenAlready();
        uint256 one = share(token);
        if (one == 0 || token.balanceOf(address(this)) < one) revert Empty();
        taken[address(token)][msg.sender] = true;
        emit Taken(address(token), msg.sender, one);
        token.safeTransfer(msg.sender, one);
    }
}
