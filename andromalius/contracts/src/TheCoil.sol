// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {BaseTaxVault} from "openfour/taxvault/BaseTaxVault.sol";
import {ModuleEncodeSchema, ParamDescriptor} from "openfour/libraries/OpenFourTypes.sol";
import {TheSeal} from "./TheSeal.sol";

interface ITaxToken {
    function manualFundHolderRewards(uint256 amountQuote) external payable;
    function totalTaxCollected() external view returns (uint256);
}

/// @title The Coil
/// @notice Template for OpenFour's ForwardVault. Holds the creator royalty of one tax token from launch and
///         releases it only while the token lives. A quarter of each step's royalty is free when the step ends. The rest
///         is held until traders pay new tax, and no step frees more than the tax traders paid in it. When trading dies,
///         the held part belongs to the holders. Holders can also object to a release through standing sealed ballots in
///         this vault's own copy of The Seal.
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
        uint256 received;
        uint256 held;
        uint256 stepRoyalty;
        uint256 stepTax;
        uint256 forHolders;
        uint8 quiet;
    }

    /// @dev `step` is the step that is still running. Everything about earlier steps is already in the other numbers.
    struct Book {
        uint128 received; // all royalty that ever arrived
        uint128 earned; // the part that trading has freed for the creator
        uint128 held; // royalty of earlier steps that waits for new tax
        uint128 stepRoyalty; // royalty of the running step
        uint128 stepTax; // tax that traders paid in the running step
        uint128 taxSeen; // the token's own tax counter at the last payment
        uint128 forHolders; // held royalty of a token that stopped trading, not shared out yet
        uint64 step;
        uint8 quiet; // steps in a row with too little trading
        uint8 dripsLeft;
    }

    bytes32 public constant TYPE_ID = keccak256("Andromalius.TheCoil.v3");
    uint256 public constant STEPS = 4;
    /// @notice After this many objections in a row the next request is paid without a vote.
    uint8 public constant MAX_DELAYS = 2;
    /// @notice What belongs to the holders is shared out in this many parts.
    uint8 public constant DRIPS = 10;
    /// @notice A step is quiet when its tax is less than one part in this many of what is held.
    uint256 public constant PULSE = 10;
    /// @notice After this many quiet steps in a row the held royalty belongs to the holders.
    uint8 public constant QUIET_STEPS = 4;

    address public immutable sealTemplate;
    address public immutable wrappedNative;
    uint64 public immutable minVoteTime;
    uint64 public immutable dripTime;
    address private immutable _author;

    TheSeal public seal;
    address public creator;
    uint64 public start;
    uint64 public stepTime;
    uint64 public voteTime;
    uint64 public absentTime;
    uint64 public lastCheckIn;
    uint64 public nextRequestAt;
    uint64 public nextDripAt;
    uint8 public delays;
    bool public abandoned;
    uint256 public paid;
    uint256 public pending;
    uint256 public roundId;
    Book private _book;

    event StepClosed(uint256 indexed step, uint256 royalty, uint256 tax, uint256 freed, uint256 held);
    event TradingStopped(uint256 forHolders);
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
    error NothingForHolders();
    error OnlyRoyalty();

    constructor(address sealTemplate_, address wrappedNative_, address author_, uint64 minVoteTime_, uint64 dripTime_) {
        sealTemplate = sealTemplate_;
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
        _book.dripsLeft = DRIPS;
        seal = TheSeal(Clones.clone(sealTemplate));
        seal.initialize(_taxVaultToken, wrappedNative);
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

    /// @notice Takes royalty from the ForwardVault that made this vault. Nobody else can send, because every payment counts.
    receive() external payable override {
        if (msg.sender != _taxVaultInitializer) revert OnlyRoyalty();
        emit Received(msg.sender, msg.value);
        Book memory b = _closeSteps();
        uint128 amount = uint128(msg.value);
        // The token counts the whole tax, also the parts for holders, burning and liquidity. Without an answer from it,
        // the royalty alone counts now, and only the difference once the token answers again.
        uint128 total = b.taxSeen + amount;
        try ITaxToken(_taxVaultToken).totalTaxCollected() returns (uint256 t) {
            total = t > b.taxSeen ? uint128(t) : b.taxSeen;
        } catch {}
        b.stepTax += total - b.taxSeen;
        b.taxSeen = total;
        b.received += amount;
        b.stepRoyalty += amount;
        _book = b;
    }

    /// @dev Closes the steps that have ended since the book was last written. Writes nothing. Once the creator is gone,
    ///      everything belongs to the holders and there is nothing left to work out.
    function _closed() private view returns (Book memory b, uint256 freed) {
        b = _book;
        uint64 current = uint64((block.timestamp - start) / stepTime);
        if (abandoned || current == b.step) return (b, 0);
        uint128 before = b.held;
        uint128 own = b.stepRoyalty / 4;
        uint128 old = b.stepTax > own ? b.stepTax - own : 0;
        if (old > before) old = before;
        freed = own + old;
        b.earned += own + old;
        b.held = before - old + (b.stepRoyalty - own);
        // Only the first of these steps can have seen a payment, so all the others were silent.
        uint256 quiet = uint256(b.stepTax) * PULSE < before ? uint256(b.quiet) + 1 : 0;
        if (b.held != 0) quiet += current - b.step - 1;
        if (quiet >= QUIET_STEPS) {
            b.forHolders += b.held;
            b.held = 0;
            b.dripsLeft = DRIPS;
            quiet = 0;
        }
        b.quiet = uint8(quiet);
        b.stepRoyalty = 0;
        b.stepTax = 0;
        b.step = current;
    }

    function _closeSteps() private returns (Book memory b) {
        Book storage was = _book;
        uint256 freed;
        (b, freed) = _closed();
        if (b.step == was.step) return b;
        emit StepClosed(was.step, was.stepRoyalty, was.stepTax, freed, b.held);
        if (b.forHolders != was.forHolders) emit TradingStopped(b.forHolders);
    }

    /// @notice Royalty the creator may ask for now: what trading has freed, and never more than a quarter of all
    ///         royalty per step.
    function unlocked() public view returns (uint256) {
        (Book memory b,) = _closed();
        return _unlocked(b);
    }

    function _unlocked(Book memory b) private view returns (uint256) {
        if (abandoned) return 0;
        uint256 most = uint256(b.received) * (b.step > STEPS ? STEPS : b.step) / STEPS;
        if (most > b.earned) most = b.earned;
        return most > paid ? most - paid : 0;
    }

    function checkIn() external onlyCreator {
        _checkIn();
    }

    /// @notice Asks for the unlocked royalty and starts the window. Also counts as a check-in.
    /// @dev Once per step, also after the last one. Every answer is one hint about the sealed total, and without this
    ///      limit a creator could ask for dust again and again to measure it.
    function request() external onlyCreator {
        if (pending != 0) revert RequestPending();
        if (block.timestamp < nextRequestAt) revert TooEarly();
        Book memory b = _closeSteps();
        _book = b;
        uint256 amount = _unlocked(b);
        if (amount == 0) revert NothingUnlocked();
        nextRequestAt = uint64(start + ((block.timestamp - start) / stepTime + 1) * stepTime);
        _checkIn();
        pending = amount;
        if (delays >= MAX_DELAYS) {
            emit Requested(0, amount);
            _pay();
            return;
        }
        uint256 id = seal.open(voteTime);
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
            uint64 wait = uint64(block.timestamp) + stepTime;
            if (wait > nextRequestAt) nextRequestAt = wait;
            emit Delayed(roundId, delays, nextRequestAt);
        } else {
            revert VoteRunning();
        }
    }

    /// @notice Shares what belongs to the holders with all of them, one part at a time, through the token's own holder
    ///         rewards: the held royalty once trading has stopped, or everything once the creator has been silent for too
    ///         long. Anyone can call it.
    /// @dev Needs a token launched with a holder share above zero.
    function shareWithHolders() external {
        Book memory b = _closeSteps();
        if (!abandoned && pending == 0 && block.timestamp > uint256(lastCheckIn) + absentTime) {
            abandoned = true;
            b.dripsLeft = DRIPS;
            emit Abandoned();
        }
        if (!abandoned && b.forHolders == 0) revert NothingForHolders();
        if (block.timestamp < nextDripAt) revert TooEarly();
        uint256 amount = (abandoned ? address(this).balance : b.forHolders) / b.dripsLeft;
        if (amount == 0) revert NothingUnlocked();
        if (b.dripsLeft > 1) b.dripsLeft -= 1;
        if (!abandoned) b.forHolders -= uint128(amount);
        _book = b;
        nextDripAt = uint64(block.timestamp) + dripTime;
        emit SharedWithHolders(amount, b.dripsLeft);
        ITaxToken(_taxVaultToken).manualFundHolderRewards{value: amount}(0);
    }

    function status() external view returns (Status memory) {
        (Book memory b,) = _closed();
        return Status({
            creator: creator,
            balance: address(this).balance,
            paid: paid,
            unlocked: _unlocked(b),
            pending: pending,
            roundId: roundId,
            delays: delays,
            dripsLeft: b.dripsLeft,
            abandoned: abandoned,
            start: start,
            stepTime: stepTime,
            voteTime: voteTime,
            absentAfter: lastCheckIn + absentTime,
            nextRequestAt: nextRequestAt,
            nextDripAt: nextDripAt,
            received: b.received,
            held: b.held,
            stepRoyalty: b.stepRoyalty,
            stepTax: b.stepTax,
            forHolders: b.forHolders,
            quiet: b.quiet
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
        p[2] = ParamDescriptor("voteTime", "uint64", 0, false, "Vote time", "", "Seconds between a request and the count", "", "");
        p[3] = ParamDescriptor("absentTime", "uint64", 0, false, "Absent time", "", "Seconds of silence before holders are paid instead", "", "");
        return ModuleEncodeSchema("taxvault", 1, p);
    }
}
