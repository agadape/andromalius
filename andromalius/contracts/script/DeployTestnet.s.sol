// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script, console} from "forge-std/Script.sol";
import {TheSeal} from "../src/TheSeal.sol";
import {TheCoil} from "../src/TheCoil.sol";

/// @notice BSC testnet only. Minimum vote time and sharing interval are one minute so a demo fits in a video.
contract DeployTestnet is Script {
    address internal constant WBNB_TESTNET = 0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd;

    function run() external {
        require(block.chainid == 97, "BSC testnet only");
        uint256 key = vm.envUint("TEST_PRIVATE_KEY");
        vm.startBroadcast(key);
        TheSeal seal = new TheSeal();
        TheCoil coil = new TheCoil(address(seal), WBNB_TESTNET, vm.addr(key), 1 minutes, 1 minutes);
        vm.stopBroadcast();
        console.log("TheSeal template", address(seal));
        console.log("TheCoil template", address(coil));
    }
}
