// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FhevmTest} from "forge-fhevm/FhevmTest.sol";
import {ebool, externalEbool} from "@fhevm/solidity/lib/FHE.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {TheSeal} from "../src/TheSeal.sol";

contract MockWbnb is ERC20("WBNB", "WBNB") {
    bool public broken;
    function mint(address to, uint256 amount) external { _mint(to, amount); }
    function setBroken(bool b) external { broken = b; }
    function _transfer(address a, address b, uint256 n) internal override { require(!broken, "broken"); super._transfer(a, b, n); }
}

/// Pays holders the way OpenFour's TaxToken does: per share, including contracts, claimable for anybody by anybody.
contract MockToken is ERC20("Meme", "MEME") {
    MockWbnb public immutable wbnb = new MockWbnb();
    uint256 public feeBps;
    uint256 public sharedWithHolders;
    bool public rewardsOff;
    bool public claimBroken;
    bool public taxBroken;
    uint256 public onTransfer; // reward paid out in the middle of the next transfer
    uint256 private _tax;
    uint256 private _perShare;
    mapping(address => uint256) private _mark;
    mapping(address => uint256) private _due;

    function mint(address to, uint256 whole) external { _settle(to); _mint(to, whole * 1e18); }
    function burn(address from, uint256 whole) external { _settle(from); _burn(from, whole * 1e18); }
    function setFee(uint256 bps) external { feeBps = bps; }
    function setRewardsOff(bool off) external { rewardsOff = off; }
    function setClaimBroken(bool b) external { claimBroken = b; }
    function setTaxBroken(bool b) external { taxBroken = b; }
    /// Same counter as OpenFour's TaxToken: all tax that traders ever paid, in BNB.
    function totalTaxCollected() external view returns (uint256) { require(!taxBroken, "broken"); return _tax; }
    function trade(uint256 tax) external { _tax += tax; }
    function setOnTransfer(uint256 n) external { onTransfer = n; }

    function reward(uint256 amount) public {
        wbnb.mint(address(this), amount);
        _perShare += amount * 1e36 / totalSupply();
    }

    /// Same entry point as OpenFour's TaxToken.
    function manualFundHolderRewards(uint256) external payable {
        require(!rewardsOff, "TaxToken: holder rewards disabled");
        sharedWithHolders += msg.value;
        reward(msg.value);
    }

    function claimFee(address[] calldata who) external {
        require(!claimBroken, "broken");
        for (uint256 i; i < who.length; i++) {
            _settle(who[i]);
            uint256 n = _due[who[i]];
            _due[who[i]] = 0;
            if (n > 0) wbnb.transfer(who[i], n);
        }
    }

    function _settle(address a) private {
        _due[a] += balanceOf(a) * (_perShare - _mark[a]) / 1e36;
        _mark[a] = _perShare;
    }

    function _transfer(address from, address to, uint256 amount) internal override {
        if (onTransfer > 0) { reward(onTransfer); onTransfer = 0; }
        _settle(from);
        _settle(to);
        uint256 fee = amount * feeBps / 10_000;
        if (fee > 0) super._transfer(from, address(this), fee);
        super._transfer(from, to, amount - fee);
    }
}

/// Supply 10,000, so one wallet counts for at most 100 and 500 are needed.
abstract contract SealBase is FhevmTest {
    uint64 internal constant CAP = 100;
    TheSeal internal seal;
    MockToken internal token;
    MockWbnb internal wbnb;
    address[8] internal h;

    function setUp() public virtual override {
        super.setUp();
        // forge-fhevm ships host contracts older than @fhevm/solidity 0.14.9 and lacks this type check.
        // The live executor on BSC testnet has it, see SPIKE_LOG S18.
        vm.mockCall(address(_executor), abi.encodeWithSignature("checkHandleType(bytes32,uint8)"), "");
        token = new MockToken();
        wbnb = token.wbnb();
        for (uint256 i; i < 8; i++) {
            h[i] = makeAddr(string.concat("holder", vm.toString(i)));
            token.mint(h[i], 1000);
        }
        token.mint(makeAddr("everybody else"), 2000);
    }

    function _use(TheSeal s) internal {
        seal = s;
        for (uint256 i; i < 8; i++) { vm.prank(h[i]); token.approve(address(s), type(uint256).max); }
    }

    function _join(uint256 i, uint64 n, bool objects) internal {
        (externalEbool b, bytes memory p) = encryptBool(objects, h[i], address(seal));
        vm.prank(h[i]);
        seal.join(n, b, p);
    }

    function _again(uint256 i, bool objects) internal {
        (externalEbool b, bytes memory p) = encryptBool(objects, h[i], address(seal));
        vm.prank(h[i]);
        seal.sealAgain(b, p);
    }

    function _leave(uint256 i) internal { vm.prank(h[i]); seal.leave(); }

    /// Five full seats, the first `against` of them object. Three or more is 60%.
    function _five(uint256 against) internal { for (uint256 i; i < 5; i++) _join(i, CAP, i < against); }

    function _finalize() internal returns (bool verdict) {
        bytes32[] memory v = new bytes32[](1);
        v[0] = ebool.unwrap(seal.round(seal.roundCount()).verdict);
        (uint256[] memory clear, bytes memory proof) = publicDecrypt(v);
        verdict = clear[0] == 1;
        seal.finalize(abi.encode(verdict), proof);
    }

    /// Lets the window end, counts, and opens the answer if there is one.
    function _count() internal returns (bool) {
        uint256 id = seal.roundCount();
        vm.warp(seal.round(id).end);
        seal.close();
        if (seal.stateOf(id) == TheSeal.State.Released) return false;
        bool v = _finalize();
        assertEq(uint8(seal.stateOf(id)), uint8(v ? TheSeal.State.Objected : TheSeal.State.Released));
        return v;
    }
}
