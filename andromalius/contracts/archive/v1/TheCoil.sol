// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {BaseTaxVault} from "openfour/taxvault/BaseTaxVault.sol";
import {ModuleEncodeSchema, ParamDescriptor} from "openfour/libraries/OpenFourTypes.sol";
import {TheSeal} from "./TheSeal.sol";

interface IHolderRewards {
    function manualFundHolderRewards(uint256 amountQuote) external payable;
}

/// @title The Coil
/// @notice Template for OpenFour's ForwardVault. Holds the creator royalty of one tax token from launch and
///         releases it in steps. Holders can object to each release through a sealed vote in The Seal.
///         Runs as a minimal proxy, so shared settings are immutables in the template code.
contract TheCoil is BaseTaxVault {
    struct Params {
        address creator;
        uint64 stepTime;
        uint64 voteTime;
        uint64 absentTime;
    }

    struct Status {
        address creator;
        uint256 balance;
        uint256 paid;
        uint256 unlocked;
        uint256 pending;
        uint256 roundId;
        uint8 delays;
        uint8 dripsLeft;
        bool abandoned;
        uint64 start;
        uint64 stepTime;
        uint64 voteTime;
        uint64 absentAfter;
        uint64 nextRequestAt;
        uint64 nextDripAt;
    }

    bytes32 public constant TYPE_ID = keccak256("Andromalius.TheCoil.v1");
    uint256 public constant STEPS = 4;
    /// @notice After this many objections in a row the next request is paid without a vote.
    uint8 public constant MAX_DELAYS = 2;
    /// @notice An abandoned vault is shared out to all holders in this many parts.
    uint8 public constant DRIPS = 10;

    TheSeal public immutable seal;
    address public immutable wrappedNative;
    uint64 public immutable minVoteTime;
    uint64 public immutable dripTime;
    address private immutable _author;

    address public creator;
    uint64 public start;
    uint64 public stepTime;
    uint64 public voteTime;
    uint64 public absentTime;
    uint64 public lastCheckIn;
    uint64 public nextRequestAt;
    uint64 public nextDripAt;
    uint8 public delays;
    uint8 public dripsLeft;
    bool public abandoned;
    uint256 public paid;
    uint256 public pending;
    uint256 public roundId;

    event CheckedIn(uint64 at);
    event Requested(uint256 indexed roundId, uint256 amount);
    event Delayed(uint256 indexed roundId, uint8 delays, uint64 nextRequestAt);
    event Paid(address indexed creator, uint256 amount);
    event PayFailed(address indexed creator, uint256 amount);
    event Abandoned();
    event SharedWithHolders(uint256 amount, uint8 dripsLeft);

    error BadParams();
    error OnlyNativePairs();
    error NotCreator();
    error VaultAbandoned();
    error RequestPending();
    error NothingUnlocked();
    error NothingPending();
    error VoteRunning();
    error TooEarly();
    error CreatorStillHere();

    constructor(TheSeal seal_, address wrappedNative_, address author_, uint64 minVoteTime_, uint64 dripTime_) {
        seal = seal_;
        wrappedNative = wrappedNative_;
        _author = author_;
        minVoteTime = minVoteTime_;
        dripTime = dripTime_;
        _disableInitializers();
    }

    function _customInit(address[] calldata, bytes calldata raw) internal override {
        _setTypeId(TYPE_ID);
        Params memory p = abi.decode(raw, (Params));
        if (_taxVaultQuote != wrappedNative) revert OnlyNativePairs();
        if (
            p.creator == address(0) || p.voteTime < minVoteTime || p.voteTime > 30 days || p.stepTime < p.voteTime
                || p.stepTime > 365 days || p.absentTime < p.stepTime || p.absentTime > 365 days
        ) revert BadParams();
        creator = p.creator;
        stepTime = p.stepTime;
        voteTime = p.voteTime;
        absentTime = p.absentTime;
        start = lastCheckIn = uint64(block.timestamp);
        dripsLeft = DRIPS;
    }

    /// @notice ForwardVault pays 6% of the royalty to this address.
    function authorWallet() public view override returns (address) {
        return _author;
    }

    modifier onlyCreator() {
        if (msg.sender != creator) revert NotCreator();
        if (abandoned) revert VaultAbandoned();
        _;
    }

    /// @notice Royalty the creator may ask for now.
    function unlocked() public view returns (uint256) {
        if (abandoned) return 0;
        uint256 steps = (block.timestamp - start) / stepTime;
        if (steps > STEPS) steps = STEPS;
        uint256 total = (paid + address(this).balance) * steps / STEPS;
        return total > paid ? total - paid : 0;
    }

    function checkIn() external onlyCreator {
        _checkIn();
    }

    /// @notice Asks for the unlocked royalty and opens a sealed vote. Also counts as a check-in.
    function request() external onlyCreator {
        if (pending != 0) revert RequestPending();
        if (block.timestamp < nextRequestAt) revert TooEarly();
        uint256 amount = unlocked();
        if (amount == 0) revert NothingUnlocked();
        _checkIn();
        pending = amount;
        if (delays >= MAX_DELAYS) {
            emit Requested(0, amount);
            _pay();
            return;
        }
        uint256 id = seal.open(_taxVaultToken, voteTime);
        roundId = id;
        emit Requested(id, amount);
    }

    /// @notice Applies the result of the vote. Anyone can call it.
    function settle() external {
        if (pending == 0) revert NothingPending();
        TheSeal.State s = seal.stateOf(roundId);
        if (s == TheSeal.State.Released) {
            _pay();
        } else if (s == TheSeal.State.Objected) {
            pending = 0;
            delays += 1;
            nextRequestAt = uint64(block.timestamp) + stepTime;
            emit Delayed(roundId, delays, nextRequestAt);
        } else {
            revert VoteRunning();
        }
    }

    /// @notice When the creator has been silent for too long, shares the held royalty with all holders,
    ///         one part at a time, through the token's own holder rewards. Anyone can call it.
    /// @dev Needs a token launched with a holder share above zero.
    function shareWithHolders() external {
        if (pending != 0) revert RequestPending();
        if (!abandoned) {
            if (block.timestamp <= uint256(lastCheckIn) + absentTime) revert CreatorStillHere();
            abandoned = true;
            emit Abandoned();
        }
        if (block.timestamp < nextDripAt) revert TooEarly();
        uint256 amount = address(this).balance / dripsLeft;
        if (amount == 0) revert NothingUnlocked();
        if (dripsLeft > 1) dripsLeft -= 1;
        nextDripAt = uint64(block.timestamp) + dripTime;
        emit SharedWithHolders(amount, dripsLeft);
        IHolderRewards(_taxVaultToken).manualFundHolderRewards{value: amount}(0);
    }

    function status() external view returns (Status memory) {
        return Status({
            creator: creator,
            balance: address(this).balance,
            paid: paid,
            unlocked: unlocked(),
            pending: pending,
            roundId: roundId,
            delays: delays,
            dripsLeft: dripsLeft,
            abandoned: abandoned,
            start: start,
            stepTime: stepTime,
            voteTime: voteTime,
            absentAfter: lastCheckIn + absentTime,
            nextRequestAt: nextRequestAt,
            nextDripAt: nextDripAt
        });
    }

    function _checkIn() private {
        lastCheckIn = uint64(block.timestamp);
        emit CheckedIn(lastCheckIn);
    }

    /// @dev A creator wallet that refuses BNB must not block the vault, so a failed payment leaves the money here.
    function _pay() private {
        uint256 amount = pending;
        pending = 0;
        delays = 0;
        paid += amount;
        (bool ok,) = payable(creator).call{value: amount}("");
        if (ok) {
            emit Paid(creator, amount);
        } else {
            paid -= amount;
            emit PayFailed(creator, amount);
        }
    }

    function moduleEncodeSchema() external pure override returns (ModuleEncodeSchema memory) {
        ParamDescriptor[] memory p = new ParamDescriptor[](4);
        p[0] = ParamDescriptor("creator", "address", 0, false, "Creator", "", "Receives the released royalty", "", "");
        p[1] = ParamDescriptor("stepTime", "uint64", 0, false, "Step time", "", "Seconds between the four releases", "", "");
        p[2] = ParamDescriptor("voteTime", "uint64", 0, false, "Vote time", "", "Seconds each sealed vote stays open", "", "");
        p[3] = ParamDescriptor("absentTime", "uint64", 0, false, "Absent time", "", "Seconds of silence before holders are paid instead", "", "");
        return ModuleEncodeSchema("taxvault", 1, p);
    }
}
