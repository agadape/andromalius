// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FhevmTest} from "forge-fhevm/FhevmTest.sol";
import {ebool, externalEbool} from "@fhevm/solidity/lib/FHE.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {TheSeal} from "../src/TheSeal.sol";

contract MockToken is ERC20("Meme", "MEME") {
    uint256 public feeBps;
    uint256 public sharedWithHolders;
    bool public rewardsOff;

    function mint(address to, uint256 whole) external { _mint(to, whole * 1e18); }
    function setFee(uint256 bps) external { feeBps = bps; }
    function setRewardsOff(bool off) external { rewardsOff = off; }

    /// Same entry point as OpenFour's TaxToken.
    function manualFundHolderRewards(uint256) external payable {
        require(!rewardsOff, "TaxToken: holder rewards disabled");
        sharedWithHolders += msg.value;
    }

    function _transfer(address from, address to, uint256 amount) internal override {
        uint256 fee = amount * feeBps / 10_000;
        if (fee > 0) super._transfer(from, address(this), fee);
        super._transfer(from, to, amount - fee);
    }
}

abstract contract SealBase is FhevmTest {
    TheSeal internal seal;
    MockToken internal token;
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");

    function setUp() public virtual override {
        super.setUp();
        // forge-fhevm ships host contracts older than @fhevm/solidity 0.14.9 and lacks this type check.
        // The live executor on BSC testnet has it, see SPIKE_LOG S18.
        vm.mockCall(address(_executor), abi.encodeWithSignature("checkHandleType(bytes32,uint8)"), "");
        seal = new TheSeal();
        token = new MockToken();
        address[3] memory who = [alice, bob, carol];
        for (uint256 i; i < 3; i++) {
            token.mint(who[i], 1000);
            vm.prank(who[i]);
            token.approve(address(seal), type(uint256).max);
        }
    }

    function cast_(address who, uint256 id, uint64 whole, bool objects) internal {
        (externalEbool b, bytes memory proof) = encryptBool(objects, who, address(seal));
        vm.prank(who);
        seal.vote(id, whole, b, proof);
    }

    function open_(uint256 id) internal returns (bool verdict) {
        bytes32[] memory h = new bytes32[](1);
        h[0] = ebool.unwrap(seal.round(id).verdict);
        (uint256[] memory clear, bytes memory proof) = publicDecrypt(h);
        verdict = clear[0] == 1;
        seal.finalize(id, abi.encode(verdict), proof);
    }
}
