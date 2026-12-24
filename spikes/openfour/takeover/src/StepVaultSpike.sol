// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {BaseTaxVault} from "openfour/taxvault/BaseTaxVault.sol";
import {ModuleEncodeSchema, ParamDescriptor} from "openfour/libraries/OpenFourTypes.sol";

interface IVotes {
    function open(address token, uint64 duration) external returns (uint256 id);
    function stateOf(uint256 id) external view returns (uint8);
}

/// @notice Spike only. Holds the creator royalty from launch and releases it in steps after a holder vote.
contract StepVaultSpike is BaseTaxVault {
    struct Params { address creator; uint64 stepTime; uint64 voteTime; }
    uint256 public constant STEPS = 4;
    uint256 public constant MAX_DELAYS = 2;
    uint8 internal constant RELEASED = 3;
    uint8 internal constant OBJECTED = 4;
    // Kept in the template code, so a creator cannot plug in a fake vote contract.
    IVotes public immutable votes;
    address internal immutable author;
    uint64 public immutable minTime;

    address public creator;
    uint64 public start;
    uint64 public stepTime;
    uint64 public voteTime;
    uint64 public lastCheckIn;
    uint256 public paid;
    uint256 public pending;
    uint256 public roundId;
    uint256 public delays;
    event Requested(uint256 amount, uint256 roundId);
    event Paid(uint256 amount);
    event Delayed(uint256 count);

    constructor(IVotes v, address a, uint64 m) { votes = v; author = a; minTime = m; _disableInitializers(); }

    function authorWallet() public view override returns (address) { return author; }

    function _customInit(address[] calldata, bytes calldata raw) internal override {
        _setTypeId(keccak256("Spike.StepVault.v0"));
        Params memory p = abi.decode(raw, (Params));
        require(p.creator != address(0), "zero creator");
        require(p.voteTime >= minTime && p.stepTime >= p.voteTime, "times too short");
        (creator, stepTime, voteTime) = (p.creator, p.stepTime, p.voteTime);
        start = lastCheckIn = uint64(block.timestamp);
    }

    function unlocked() public view returns (uint256) {
        uint256 k = (block.timestamp - start) / stepTime;
        uint256 total = (paid + address(this).balance) * (k > STEPS ? STEPS : k) / STEPS;
        return total > paid ? total - paid : 0;
    }

    function request() external {
        require(msg.sender == creator, "not creator");
        require(pending == 0, "pending");
        lastCheckIn = uint64(block.timestamp);
        uint256 n = unlocked();
        require(n > 0, "nothing unlocked");
        pending = n;
        if (delays >= MAX_DELAYS) { _pay(); return; }
        roundId = votes.open(_taxVaultToken, voteTime);
        emit Requested(n, roundId);
    }

    function settle() external {
        require(pending > 0, "nothing pending");
        uint8 s = votes.stateOf(roundId);
        if (s == RELEASED) { _pay(); return; }
        require(s == OBJECTED, "vote running");
        pending = 0;
        emit Delayed(++delays);
    }

    function _pay() internal {
        uint256 n = pending;
        (pending, delays) = (0, 0);
        paid += n;
        emit Paid(n);
        (bool ok,) = payable(creator).call{value: n}("");
        require(ok, "pay failed");
    }

    function moduleEncodeSchema() external pure override returns (ModuleEncodeSchema memory) {
        ParamDescriptor[] memory p = new ParamDescriptor[](3);
        p[0] = ParamDescriptor("creator", "address", 0, false, "Creator", "", "Receives released royalty", "", "");
        p[1] = ParamDescriptor("stepTime", "uint64", 0, false, "Step time", "", "Seconds between steps", "", "");
        p[2] = ParamDescriptor("voteTime", "uint64", 0, false, "Vote time", "", "Seconds each vote stays open", "", "");
        return ModuleEncodeSchema("taxvault", 1, p);
    }
}

/// @notice Test only. Lets the test choose the vote result.
contract MockVotes {
    uint256 public count;
    mapping(uint256 => uint8) public stateOf;
    function open(address, uint64) external returns (uint256 id) { id = ++count; stateOf[id] = 1; }
    function set(uint256 id, uint8 s) external { stateOf[id] = s; }
}
