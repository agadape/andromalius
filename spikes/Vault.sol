// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;
import {FHE, euint64, ebool, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
/// Spike: encrypted input, add, compare/select, user ACL.
contract SpikeVault is ZamaBscConfig {
    mapping(address => euint64) public bal;
    function deposit(externalEuint64 v, bytes calldata proof) external {
        euint64 x = FHE.fromExternal(v, proof);
        euint64 cap = FHE.asEuint64(1_000_000);
        ebool ok = FHE.le(x, cap);
        bal[msg.sender] = FHE.add(bal[msg.sender], FHE.select(ok, x, cap));
        FHE.allowThis(bal[msg.sender]);
        FHE.allow(bal[msg.sender], msg.sender);
    }
}
