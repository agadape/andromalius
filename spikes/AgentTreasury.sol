// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;
import {FHE, euint64, ebool, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
interface ICToken { function confidentialTransfer(address to, euint64 amount) external returns (euint64); }
/// Spike: an agent spends cUSDC under an encrypted budget and per-payment cap. Over-limit payments silently move 0.
contract AgentTreasury is ZamaBscConfig {
    ICToken public immutable token; address public immutable owner; address public agent;
    euint64 public budget; euint64 public cap; euint64 public lastPaid;
    constructor(ICToken t) { token = t; owner = msg.sender; }
    function setPolicy(address a, externalEuint64 b, externalEuint64 c, bytes calldata proof) external {
        require(msg.sender == owner);
        agent = a; budget = FHE.fromExternal(b, proof); cap = FHE.fromExternal(c, proof);
        FHE.allowThis(budget); FHE.allow(budget, owner); FHE.allowThis(cap); FHE.allow(cap, owner);
    }
    function pay(address to, externalEuint64 v, bytes calldata proof) external {
        require(msg.sender == agent);
        euint64 x = FHE.fromExternal(v, proof);
        ebool ok = FHE.and(FHE.le(x, budget), FHE.le(x, cap));
        euint64 send = FHE.select(ok, x, FHE.asEuint64(0));
        FHE.allowTransient(send, address(token));
        lastPaid = token.confidentialTransfer(to, send);
        budget = FHE.sub(budget, lastPaid);
        FHE.allowThis(budget); FHE.allow(budget, owner); FHE.allow(lastPaid, owner); FHE.allow(lastPaid, agent);
    }
}
