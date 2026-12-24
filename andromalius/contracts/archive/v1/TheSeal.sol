// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, ebool, externalEbool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title The Seal
/// @notice Token holders lock tokens and cast one sealed ballot: object or not.
///         Each ballot and the running count stay encrypted. Only "did the objection pass" is ever opened.
///         Wallets, locked amounts and voting times are public.
contract TheSeal is ZamaBscConfig {
    using SafeERC20 for IERC20;

    enum State { None, Open, Counting, Released, Objected }

    struct Round {
        address opener;
        address token;
        uint64 end;
        uint64 closedAt;
        uint64 locked;
        uint32 voters;
        State state;
        euint64 against;
        ebool verdict;
    }

    /// @notice Share of the total supply that must be locked before a result is opened.
    uint256 public constant QUORUM_BPS = 1000;
    /// @notice Share of the locked tokens that must object.
    uint256 public constant OBJECT_BPS = 6000;
    /// @notice If no signed result arrives in this time, the round counts as "no objection".
    uint64 public constant ANSWER_TIME = 3 days;
    /// @notice Weights are counted in whole tokens so that large supplies fit in 64 bits.
    uint256 public constant UNIT = 1e18;

    uint256 public roundCount;
    mapping(uint256 => Round) private _rounds;
    mapping(uint256 => mapping(address => uint64)) public lockedOf;
    mapping(uint256 => mapping(address => bool)) public hasVoted;

    event Opened(uint256 indexed id, address indexed opener, address indexed token, uint64 end);
    event Voted(uint256 indexed id, address indexed voter, uint64 wholeTokens);
    event Closed(uint256 indexed id, bool quorum, bytes32 verdictHandle);
    event Verdict(uint256 indexed id, bool objected);
    event Expired(uint256 indexed id);
    event Withdrawn(uint256 indexed id, address indexed voter, uint64 wholeTokens);

    error WrongState();
    error TooEarly();
    error VotingEnded();
    error AlreadyVoted();
    error NothingLocked();
    error BadDuration();
    error TokenTakesFee();

    function open(address token, uint64 duration) external returns (uint256 id) {
        if (duration == 0 || duration > 30 days) revert BadDuration();
        id = ++roundCount;
        Round storage r = _rounds[id];
        r.opener = msg.sender;
        r.token = token;
        r.end = uint64(block.timestamp) + duration;
        r.state = State.Open;
        r.against = FHE.asEuint64(0);
        FHE.allowThis(r.against);
        emit Opened(id, msg.sender, token, r.end);
    }

    /// @param wholeTokens Amount to lock, in whole tokens.
    /// @param ballot Encrypted bool, true means "object".
    function vote(uint256 id, uint64 wholeTokens, externalEbool ballot, bytes calldata proof) external {
        Round storage r = _rounds[id];
        if (r.state != State.Open) revert WrongState();
        if (block.timestamp >= r.end) revert VotingEnded();
        if (hasVoted[id][msg.sender]) revert AlreadyVoted();
        if (wholeTokens == 0) revert NothingLocked();

        hasVoted[id][msg.sender] = true;
        lockedOf[id][msg.sender] = wholeTokens;
        r.locked += wholeTokens;
        r.voters += 1;

        ebool objects = FHE.fromExternal(ballot, proof);
        r.against = FHE.add(r.against, FHE.select(objects, FHE.asEuint64(wholeTokens), FHE.asEuint64(0)));
        FHE.allowThis(r.against);

        IERC20 token = IERC20(r.token);
        uint256 amount = uint256(wholeTokens) * UNIT;
        uint256 before = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        if (token.balanceOf(address(this)) - before != amount) revert TokenTakesFee();
        emit Voted(id, msg.sender, wholeTokens);
    }

    /// @notice Ends the voting. Below quorum nothing is opened and the round counts as "no objection".
    function close(uint256 id) external {
        Round storage r = _rounds[id];
        if (r.state != State.Open) revert WrongState();
        if (block.timestamp < r.end) revert TooEarly();
        r.closedAt = uint64(block.timestamp);

        if (uint256(r.locked) * UNIT * 10_000 < IERC20(r.token).totalSupply() * QUORUM_BPS || r.locked == 0) {
            r.state = State.Released;
            emit Closed(id, false, bytes32(0));
            return;
        }
        r.state = State.Counting;
        uint64 needed = uint64((uint256(r.locked) * OBJECT_BPS + 9_999) / 10_000);
        r.verdict = FHE.ge(r.against, needed);
        FHE.allowThis(r.verdict);
        FHE.makePubliclyDecryptable(r.verdict);
        emit Closed(id, true, ebool.unwrap(r.verdict));
    }

    /// @notice Posts the opened result. Anyone can call it; the contract checks Zama's signatures.
    function finalize(uint256 id, bytes calldata clearVerdict, bytes calldata proof) external {
        Round storage r = _rounds[id];
        if (r.state != State.Counting) revert WrongState();
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = ebool.unwrap(r.verdict);
        FHE.checkSignatures(handles, clearVerdict, proof);
        bool objected = abi.decode(clearVerdict, (bool));
        r.state = objected ? State.Objected : State.Released;
        emit Verdict(id, objected);
    }

    /// @notice Fallback so that an outage of the decryption service cannot freeze a round forever.
    function expire(uint256 id) external {
        Round storage r = _rounds[id];
        if (r.state != State.Counting) revert WrongState();
        if (block.timestamp < r.closedAt + ANSWER_TIME) revert TooEarly();
        r.state = State.Released;
        emit Expired(id);
    }

    /// @notice Returns the caller's tokens once voting time is over, whatever the result.
    function withdraw(uint256 id) external {
        Round storage r = _rounds[id];
        if (block.timestamp < r.end) revert TooEarly();
        uint64 amount = lockedOf[id][msg.sender];
        if (amount == 0) revert NothingLocked();
        lockedOf[id][msg.sender] = 0;
        emit Withdrawn(id, msg.sender, amount);
        IERC20(r.token).safeTransfer(msg.sender, uint256(amount) * UNIT);
    }

    function stateOf(uint256 id) external view returns (State) {
        return _rounds[id].state;
    }

    function round(uint256 id) external view returns (Round memory) {
        return _rounds[id];
    }
}
