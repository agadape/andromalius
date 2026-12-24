// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, ebool, externalEbool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// SPIKE, not the product. One sealed ballot per seat that counts in every release until it is changed or the holder leaves.
/// A bench belongs to whoever opened its rounds (the vault). Nobody else can open a round on it, because every opened
/// answer is one bit about the hidden total and free answers would let an attacker search for it.
contract StandingSeal is ZamaBscConfig {
    using SafeERC20 for IERC20;

    enum State { Idle, Window, Counting }
    struct Seat { uint64 locked; uint64 counted; uint32 epoch; euint64 objects; }
    struct Bench {
        address token; State state; uint64 end; uint32 epoch;
        uint64 active; uint64 waiting;      // public weights
        euint64 against; euint64 joining;   // sealed: objecting weight, seated before / after the last request
        ebool verdict; bool objected; uint32 answered;
    }

    uint256 public constant QUORUM_BPS = 1000;
    uint256 public constant OBJECT_BPS = 6000;
    uint256 public constant UNIT = 1e18;
    uint256 public immutable capBps; // most a single wallet can count for, share of supply

    mapping(address vault => Bench) private _bench;
    mapping(address vault => mapping(address => Seat)) private _seat;

    event Sat(address indexed vault, address indexed holder, uint64 locked, uint64 counted);
    event Resealed(address indexed vault, address indexed holder);
    event Left(address indexed vault, address indexed holder, uint64 locked);
    event Opened(address indexed vault, uint32 epoch, uint64 end);
    event Closed(address indexed vault, uint32 epoch, bool quorum, bytes32 verdictHandle);
    event Verdict(address indexed vault, uint32 epoch, bool objected);

    error WrongState(); error TooEarly(); error NoSeat(); error HasSeat(); error NothingLocked(); error Exists(); error TokenTakesFee();

    constructor(uint256 capBps_) { capBps = capBps_; }

    /// Called once by the vault.
    function create(address token) external {
        Bench storage b = _bench[msg.sender];
        if (b.token != address(0)) revert Exists();
        b.token = token;
        b.epoch = 1;
        b.against = _keep(FHE.asEuint64(0));
        b.joining = _keep(FHE.asEuint64(0));
    }

    function sit(address vault, uint64 whole, externalEbool ballot, bytes calldata proof) external {
        Bench storage b = _bench[vault];
        Seat storage s = _seat[vault][msg.sender];
        if (b.token == address(0)) revert WrongState();
        if (s.locked != 0) revert HasSeat();
        uint256 cap = IERC20(b.token).totalSupply() * capBps / 10_000 / UNIT;
        uint64 counted = whole > cap ? uint64(cap) : whole;
        if (counted == 0) revert NothingLocked();
        s.locked = whole;
        s.counted = counted;
        s.epoch = b.epoch;
        s.objects = _ballot(counted, ballot, proof);
        b.joining = _keep(FHE.add(b.joining, s.objects));
        b.waiting += counted;
        IERC20 t = IERC20(b.token);
        uint256 amount = uint256(whole) * UNIT;
        uint256 before = t.balanceOf(address(this));
        t.safeTransferFrom(msg.sender, address(this), amount);
        if (t.balanceOf(address(this)) - before != amount) revert TokenTakesFee();
        emit Sat(vault, msg.sender, whole, counted);
    }

    /// Seals the ballot again, to the same or the other answer. Both look alike from outside.
    function reseal(address vault, externalEbool ballot, bytes calldata proof) external {
        Bench storage b = _bench[vault];
        Seat storage s = _seat[vault][msg.sender];
        if (s.locked == 0) revert NoSeat();
        euint64 old = s.objects;
        s.objects = _ballot(s.counted, ballot, proof);
        if (s.epoch == b.epoch) b.joining = _keep(FHE.add(FHE.sub(b.joining, old), s.objects));
        else b.against = _keep(FHE.add(FHE.sub(b.against, old), s.objects));
        emit Resealed(vault, msg.sender);
    }

    /// Any time, except for counted seats between a request and the end of its window.
    function leave(address vault) external {
        Bench storage b = _bench[vault];
        Seat memory s = _seat[vault][msg.sender];
        if (s.locked == 0) revert NoSeat();
        if (s.epoch == b.epoch) {
            b.joining = _keep(FHE.sub(b.joining, s.objects));
            b.waiting -= s.counted;
        } else {
            if (b.state == State.Window) revert WrongState();
            b.against = _keep(FHE.sub(b.against, s.objects));
            b.active -= s.counted;
        }
        delete _seat[vault][msg.sender];
        emit Left(vault, msg.sender, s.locked);
        IERC20(b.token).safeTransfer(msg.sender, uint256(s.locked) * UNIT);
    }

    /// The vault asks. Everybody seated so far counts. Later arrivals count from the next request on.
    function open(uint64 window) external {
        Bench storage b = _bench[msg.sender];
        if (b.token == address(0) || b.state != State.Idle) revert WrongState();
        b.against = _keep(FHE.add(b.against, b.joining));
        b.joining = _keep(FHE.asEuint64(0));
        b.active += b.waiting;
        b.waiting = 0;
        b.epoch += 1;
        b.end = uint64(block.timestamp) + window;
        b.state = State.Window;
        emit Opened(msg.sender, b.epoch, b.end);
    }

    function close(address vault) external {
        Bench storage b = _bench[vault];
        if (b.state != State.Window) revert WrongState();
        if (block.timestamp < b.end) revert TooEarly();
        if (uint256(b.active) * UNIT * 10_000 < IERC20(b.token).totalSupply() * QUORUM_BPS) {
            (b.state, b.objected, b.answered) = (State.Idle, false, b.epoch);
            emit Closed(vault, b.epoch, false, 0);
            return;
        }
        b.state = State.Counting;
        b.verdict = FHE.ge(b.against, uint64((uint256(b.active) * OBJECT_BPS + 9_999) / 10_000));
        FHE.allowThis(b.verdict);
        FHE.makePubliclyDecryptable(b.verdict);
        emit Closed(vault, b.epoch, true, ebool.unwrap(b.verdict));
    }

    function finalize(address vault, bytes calldata clearVerdict, bytes calldata proof) external {
        Bench storage b = _bench[vault];
        if (b.state != State.Counting) revert WrongState();
        bytes32[] memory h = new bytes32[](1);
        h[0] = ebool.unwrap(b.verdict);
        FHE.checkSignatures(h, clearVerdict, proof);
        (b.state, b.objected, b.answered) = (State.Idle, abi.decode(clearVerdict, (bool)), b.epoch);
        emit Verdict(vault, b.epoch, b.objected);
    }

    function bench(address vault) external view returns (Bench memory) { return _bench[vault]; }
    function seat(address vault, address holder) external view returns (Seat memory) { return _seat[vault][holder]; }

    function _ballot(uint64 weight, externalEbool ballot, bytes calldata proof) private returns (euint64) {
        return _keep(FHE.select(FHE.fromExternal(ballot, proof), FHE.asEuint64(weight), FHE.asEuint64(0)));
    }

    function _keep(euint64 v) private returns (euint64) { FHE.allowThis(v); return v; }
}
