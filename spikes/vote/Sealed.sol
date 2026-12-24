// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;
import {FHE, euint64, ebool, externalEbool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

interface IToken {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function totalSupply() external view returns (uint256);
}

contract SpikeToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    uint256 public totalSupply;
    constructor(address a, address b) { balanceOf[a] = 6e27; balanceOf[b] = 4e27; totalSupply = 1e28; }
    function approve(address s, uint256 n) external returns (bool) { allowance[msg.sender][s] = n; return true; }
    function transfer(address to, uint256 n) external returns (bool) { balanceOf[msg.sender] -= n; balanceOf[to] += n; return true; }
    function transferFrom(address f, address to, uint256 n) external returns (bool) { allowance[f][msg.sender] -= n; balanceOf[f] -= n; balanceOf[to] += n; return true; }
}

/// Spike: lock tokens, cast a sealed objection, open only whether the objection passed.
contract SealedVote is ZamaBscConfig {
    enum State { None, Open, Counting, Released, Objected }
    struct Round { address caller; IToken token; uint64 end; uint64 locked; State state; euint64 against; ebool result; }
    uint256 public constant QUORUM_BPS = 1000;
    uint256 public constant OBJECT_BPS = 6000;
    uint256 public count;
    mapping(uint256 => Round) internal rounds;
    mapping(uint256 => mapping(address => uint64)) public lockedOf;
    mapping(uint256 => mapping(address => bool)) public voted;
    event Voted(uint256 indexed id, address indexed voter, uint64 wholeTokens);
    event Closed(uint256 indexed id, bool quorum, bytes32 resultHandle);
    event Finalized(uint256 indexed id, bool objected);

    function open(IToken token, uint64 duration) external returns (uint256 id) {
        id = ++count;
        Round storage r = rounds[id];
        (r.caller, r.token, r.end, r.state) = (msg.sender, token, uint64(block.timestamp) + duration, State.Open);
        r.against = FHE.asEuint64(0);
        FHE.allowThis(r.against);
    }
    function vote(uint256 id, uint64 wholeTokens, externalEbool ballot, bytes calldata proof) external {
        Round storage r = rounds[id];
        require(r.state == State.Open && block.timestamp < r.end, "not open");
        require(!voted[id][msg.sender] && wholeTokens > 0, "bad vote");
        voted[id][msg.sender] = true;
        lockedOf[id][msg.sender] = wholeTokens;
        r.locked += wholeTokens;
        ebool object = FHE.fromExternal(ballot, proof);
        r.against = FHE.add(r.against, FHE.select(object, FHE.asEuint64(wholeTokens), FHE.asEuint64(0)));
        FHE.allowThis(r.against);
        require(r.token.transferFrom(msg.sender, address(this), uint256(wholeTokens) * 1e18), "transfer");
        emit Voted(id, msg.sender, wholeTokens);
    }
    function close(uint256 id) external {
        Round storage r = rounds[id];
        require(r.state == State.Open && block.timestamp >= r.end, "not ended");
        if (uint256(r.locked) * 1e18 * 10000 < r.token.totalSupply() * QUORUM_BPS) {
            r.state = State.Released;
            emit Closed(id, false, 0);
            return;
        }
        r.state = State.Counting;
        uint64 need = uint64((uint256(r.locked) * OBJECT_BPS + 9999) / 10000);
        r.result = FHE.ge(r.against, need);
        FHE.allowThis(r.result);
        FHE.makePubliclyDecryptable(r.result);
        emit Closed(id, true, ebool.unwrap(r.result));
    }
    function finalize(uint256 id, bytes calldata clear, bytes calldata proof) external {
        Round storage r = rounds[id];
        require(r.state == State.Counting, "not counting");
        bytes32[] memory h = new bytes32[](1);
        h[0] = ebool.unwrap(r.result);
        FHE.checkSignatures(h, clear, proof);
        bool objected = abi.decode(clear, (bool));
        r.state = objected ? State.Objected : State.Released;
        emit Finalized(id, objected);
    }
    function withdraw(uint256 id) external {
        Round storage r = rounds[id];
        require(block.timestamp >= r.end, "locked");
        uint64 n = lockedOf[id][msg.sender];
        require(n > 0, "nothing");
        lockedOf[id][msg.sender] = 0;
        require(r.token.transfer(msg.sender, uint256(n) * 1e18), "transfer");
    }
    function stateOf(uint256 id) external view returns (State) { return rounds[id].state; }
}

/// Spike: holds native royalty, unlocks it in steps, pays only after the vote lets it through.
contract RoyaltyVault {
    uint256 public constant STEPS = 4;
    uint256 public constant MAX_DELAYS = 2;
    address public immutable creator;
    IToken public immutable token;
    SealedVote public immutable votes;
    uint64 public immutable start;
    uint64 public immutable stepTime;
    uint256 public received;
    uint256 public paid;
    uint256 public pending;
    uint256 public roundId;
    uint256 public delays;
    uint64 public lastCheckIn;
    event Paid(uint256 amount);
    event Delayed(uint256 count);
    constructor(address c, IToken t, SealedVote v, uint64 s) { creator = c; token = t; votes = v; stepTime = s; start = lastCheckIn = uint64(block.timestamp); }
    receive() external payable { received += msg.value; }
    function unlocked() public view returns (uint256) {
        uint256 k = (block.timestamp - start) / stepTime;
        return received * (k > STEPS ? STEPS : k) / STEPS - paid;
    }
    function request(uint64 duration) external {
        require(msg.sender == creator, "not creator");
        require(pending == 0, "pending");
        lastCheckIn = uint64(block.timestamp);
        pending = unlocked();
        require(pending > 0, "nothing unlocked");
        if (delays >= MAX_DELAYS) { _pay(); return; }
        roundId = votes.open(token, duration);
    }
    function settle() external {
        require(pending > 0, "nothing pending");
        SealedVote.State s = votes.stateOf(roundId);
        if (s == SealedVote.State.Released) _pay();
        else if (s == SealedVote.State.Objected) { pending = 0; emit Delayed(++delays); }
        else revert("vote running");
    }
    function _pay() internal {
        uint256 n = pending;
        (pending, delays) = (0, 0);
        paid += n;
        emit Paid(n);
        (bool ok,) = payable(creator).call{value: n}("");
        require(ok, "pay failed");
    }
}
