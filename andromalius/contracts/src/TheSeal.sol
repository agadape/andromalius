// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, ebool, externalEbool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/security/ReentrancyGuard.sol";

interface IPaysHolders {
    function claimFee(address[] calldata accounts) external;
}

/// @title The Seal
/// @notice Holders lock tokens once with a sealed ballot: object or not. The ballot counts in every release until its
///         owner seals it again or leaves. Ballots and the total stay encrypted. For each release only
///         "did the objection pass" is opened.
///         Public: wallets, locked amounts, and when somebody joins, seals again or leaves.
/// @dev One small copy per vault, so the holder rewards of one token can never mix with those of another.
contract TheSeal is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum State { None, Open, Counting, Released, Objected }

    struct Round {
        uint64 end;
        uint64 closedAt;
        uint64 counted;
        uint32 voters;
        State state;
        ebool verdict;
    }

    struct Seat {
        uint64 locked;
        uint64 counted;
        euint64 objects;
        uint256 rewardMark;
    }

    /// @notice Most that one wallet counts for, as a share of supply. It may lock more.
    uint256 public constant CAP_BPS = 100;
    /// @notice Counted tokens needed before a result is opened.
    /// @dev Five times the cap. So every opened result has at least five wallets behind it, none with more than a fifth
    ///      of the count, and the result alone never proves what any single wallet chose.
    uint256 public constant QUORUM_BPS = 500;
    /// @notice Share of the counted tokens that must object.
    uint256 public constant OBJECT_BPS = 6000;
    /// @notice If no signed result arrives in this time, the round counts as "no objection".
    uint64 public constant ANSWER_TIME = 3 days;
    /// @notice Weights are counted in whole tokens so that large supplies fit in 64 bits.
    uint256 public constant UNIT = 1e18;

    address public vault;
    IERC20 public token;
    IERC20 public rewardAsset;
    /// @notice Fixed when the first holder joins, so that later burns cannot weaken the rule above.
    uint64 public cap;
    uint64 public quorum;

    uint64 public counted;
    uint32 public voters;
    uint256 public roundCount;
    uint256 public totalLocked;
    euint64 private _against;
    euint64[] private _toRemove;
    mapping(uint256 => Round) private _rounds;
    mapping(address => Seat) private _seats;

    uint256 private _rewardPerToken;
    uint256 private _rewardsSeen;
    mapping(address => uint256) private _owed;

    event Joined(address indexed holder, uint64 locked, uint64 counted);
    event SealedAgain(address indexed holder);
    event Left(address indexed holder, uint64 locked, uint64 counted);
    event Opened(uint256 indexed id, uint64 end);
    event Closed(uint256 indexed id, bool quorum, bytes32 verdictHandle);
    event Verdict(uint256 indexed id, bool objected);
    event Expired(uint256 indexed id);
    event RewardPaid(address indexed holder, uint256 amount);

    error AlreadySet();
    error NotVault();
    error NotSelf();
    error WrongState();
    error TooEarly();
    error WindowRunning();
    error CloseFirst();
    error RemoveFirst();
    error AlreadyJoined();
    error NotJoined();
    error NothingLocked();
    error BadDuration();
    error TokenTakesFee();

    constructor() {
        vault = address(1); // the template itself is never used
    }

    /// @notice Called by the vault in the same transaction that creates this copy.
    function initialize(address token_, address rewardAsset_) external {
        if (vault != address(0)) revert AlreadySet();
        vault = msg.sender;
        token = IERC20(token_);
        rewardAsset = IERC20(rewardAsset_);
        FHE.setCoprocessor(ZamaConfig.getBscCoprocessorConfig());
    }

    // --- Holders ---

    /// @param wholeTokens Amount to lock, in whole tokens.
    /// @param ballot Encrypted bool, true means "object".
    function join(uint64 wholeTokens, externalEbool ballot, bytes calldata proof) external nonReentrant {
        _notWaitingForClose();
        if (_seats[msg.sender].locked != 0) revert AlreadyJoined();
        if (cap == 0) {
            uint256 supply = token.totalSupply() / UNIT;
            cap = uint64(supply * CAP_BPS / 10_000);
            quorum = cap * uint64(QUORUM_BPS / CAP_BPS);
        }
        uint64 weight = wholeTokens > cap ? cap : wholeTokens;
        if (weight == 0) revert NothingLocked();

        _pullRewards();
        uint256 amount = uint256(wholeTokens) * UNIT;
        uint256 before = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        if (token.balanceOf(address(this)) - before != amount) revert TokenTakesFee();
        _pullRewards(); // the transfer itself may have paid out rewards that belong to earlier holders

        euint64 objects = _seal(weight, ballot, proof);
        _seats[msg.sender] = Seat(wholeTokens, weight, objects, _rewardPerToken);
        _against = _keep(FHE.add(_against, objects));
        counted += weight;
        voters += 1;
        totalLocked += wholeTokens;
        emit Joined(msg.sender, wholeTokens, weight);
    }

    /// @notice Seals the ballot again, to the same or the other answer. Both look the same from outside.
    function sealAgain(externalEbool ballot, bytes calldata proof) external nonReentrant {
        _notWaitingForClose();
        Seat storage s = _seats[msg.sender];
        if (s.locked == 0) revert NotJoined();
        euint64 objects = _seal(s.counted, ballot, proof);
        _against = _keep(FHE.add(FHE.sub(_against, s.objects), objects));
        s.objects = objects;
        emit SealedAgain(msg.sender);
    }

    /// @notice Returns all tokens and takes the ballot out of the count. Possible at any time except from a request
    ///         until its count. Anyone can count once the window has ended. Works even when the encryption service is
    ///         down: if nobody manages to count, leaving opens again `ANSWER_TIME` after the window.
    /// @dev Leaving between the end and the count would let a creator complete the quorum with a wallet of their own,
    ///      take it out when nobody can join any more, and be paid without a count.
    function leave() external nonReentrant {
        Round storage r = _rounds[roundCount];
        if (r.state == State.Open && block.timestamp < r.end + ANSWER_TIME) revert WindowRunning();
        Seat memory s = _seats[msg.sender];
        if (s.locked == 0) revert NotJoined();

        delete _seats[msg.sender];
        counted -= s.counted;
        voters -= 1;
        try this.removeBallot(s.objects) {} catch { _toRemove.push(s.objects); }

        token.safeTransfer(msg.sender, uint256(s.locked) * UNIT);
        _pullRewards();
        _owed[msg.sender] += _earned(s);
        totalLocked -= s.locked;
        emit Left(msg.sender, s.locked, s.counted);
        _payReward(msg.sender);
    }

    /// @notice Holder rewards that the token paid for locked tokens belong to the people who locked them.
    function claimReward() external nonReentrant {
        _pullRewards();
        Seat storage s = _seats[msg.sender];
        _owed[msg.sender] += _earned(s);
        s.rewardMark = _rewardPerToken;
        _payReward(msg.sender);
    }

    // --- Releases ---

    /// @notice The vault asks. Every ballot in place when the window ends is counted.
    function open(uint64 duration) external returns (uint256 id) {
        if (msg.sender != vault) revert NotVault();
        if (duration == 0 || duration > 30 days) revert BadDuration();
        State s = _rounds[roundCount].state;
        if (s == State.Open || s == State.Counting) revert WrongState();
        id = ++roundCount;
        _rounds[id].end = uint64(block.timestamp) + duration;
        _rounds[id].state = State.Open;
        emit Opened(id, _rounds[id].end);
    }

    /// @notice Ends the window. Below quorum nothing is opened and the round counts as "no objection".
    function close() external nonReentrant {
        uint256 id = roundCount;
        Round storage r = _rounds[id];
        if (r.state != State.Open) revert WrongState();
        if (block.timestamp < r.end) revert TooEarly();
        r.closedAt = uint64(block.timestamp);
        r.counted = counted;
        r.voters = voters;
        if (counted < quorum || quorum == 0) {
            r.state = State.Released;
            emit Closed(id, false, bytes32(0));
            return;
        }
        if (_toRemove.length != 0) revert RemoveFirst();
        r.state = State.Counting;
        r.verdict = FHE.ge(_against, uint64((uint256(counted) * OBJECT_BPS + 9_999) / 10_000));
        FHE.allowThis(r.verdict);
        FHE.makePubliclyDecryptable(r.verdict);
        emit Closed(id, true, ebool.unwrap(r.verdict));
    }

    /// @notice Posts the opened result. Anyone can call it; the contract checks Zama's signatures.
    function finalize(bytes calldata clearVerdict, bytes calldata proof) external {
        uint256 id = roundCount;
        Round storage r = _rounds[id];
        if (r.state != State.Counting) revert WrongState();
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = ebool.unwrap(r.verdict);
        FHE.checkSignatures(handles, clearVerdict, proof);
        bool objected = abi.decode(clearVerdict, (bool));
        r.state = objected ? State.Objected : State.Released;
        emit Verdict(id, objected);
    }

    /// @notice Fallback so that an outage of the encryption service cannot freeze a release forever.
    function expire() external {
        uint256 id = roundCount;
        Round storage r = _rounds[id];
        if (r.state != State.Open && r.state != State.Counting) revert WrongState();
        if (block.timestamp < (r.state == State.Open ? r.end : r.closedAt) + ANSWER_TIME) revert TooEarly();
        r.state = State.Released;
        emit Expired(id);
    }

    /// @notice Takes out ballots of holders who left during an outage. Anyone can call it.
    function removeLeft(uint256 max) external nonReentrant {
        for (uint256 i; i < max && _toRemove.length != 0; i++) {
            euint64 b = _toRemove[_toRemove.length - 1];
            _toRemove.pop();
            _against = _keep(FHE.sub(_against, b));
        }
    }

    /// @dev Only through `leave`, as a call of its own so that a failure can be caught.
    function removeBallot(euint64 b) external {
        if (msg.sender != address(this)) revert NotSelf();
        _against = _keep(FHE.sub(_against, b));
    }

    // --- Views ---

    function stateOf(uint256 id) external view returns (State) { return _rounds[id].state; }
    function round(uint256 id) external view returns (Round memory) { return _rounds[id]; }
    function seatOf(address holder) external view returns (Seat memory) { return _seats[holder]; }
    function total() external view returns (euint64) { return _against; }
    function waitingRemovals() external view returns (uint256) { return _toRemove.length; }

    /// @notice Reward known to this contract so far. The token may hold more until somebody claims.
    function rewardOf(address holder) external view returns (uint256) {
        return _owed[holder] + _earned(_seats[holder]);
    }

    // --- Internals ---

    /// @dev Between the end of a window and `close` nobody may add weight, or borrowed tokens could decide a release.
    function _notWaitingForClose() private view {
        Round storage r = _rounds[roundCount];
        if (r.state == State.Open && block.timestamp >= r.end) revert CloseFirst();
    }

    function _seal(uint64 weight, externalEbool ballot, bytes calldata proof) private returns (euint64) {
        return _keep(FHE.select(FHE.fromExternal(ballot, proof), FHE.asEuint64(weight), FHE.asEuint64(0)));
    }

    function _keep(euint64 v) private returns (euint64) {
        FHE.allowThis(v);
        return v;
    }

    /// @dev Rewards must never stop anybody from joining or leaving, so failures are ignored.
    function _pullRewards() private {
        address[] memory self = new address[](1);
        self[0] = address(this);
        try IPaysHolders(address(token)).claimFee(self) {} catch {}
        uint256 balance = rewardAsset.balanceOf(address(this));
        if (totalLocked != 0 && balance > _rewardsSeen) {
            _rewardPerToken += (balance - _rewardsSeen) * 1e18 / totalLocked;
            _rewardsSeen = balance;
        }
    }

    function _earned(Seat memory s) private view returns (uint256) {
        return uint256(s.locked) * (_rewardPerToken - s.rewardMark) / 1e18;
    }

    function _payReward(address holder) private {
        uint256 amount = _owed[holder];
        if (amount == 0) return;
        _owed[holder] = 0;
        _rewardsSeen -= amount;
        try rewardAsset.transfer(holder, amount) returns (bool ok) {
            if (ok) { emit RewardPaid(holder, amount); return; }
        } catch {}
        _owed[holder] = amount;
        _rewardsSeen += amount;
    }
}
