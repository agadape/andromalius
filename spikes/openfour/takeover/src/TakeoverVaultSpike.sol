// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {BaseTaxVault} from "openfour/taxvault/BaseTaxVault.sol";
import {ModuleEncodeSchema, ParamDescriptor} from "openfour/libraries/OpenFourTypes.sol";

/// @notice Spike only. `controller` stands in for a future vote contract. No voting or privacy here.
contract TakeoverVaultSpike is BaseTaxVault {
    using SafeERC20 for IERC20;
    struct Params { address recipient; address controller; }
    address public recipient;
    address public controller;
    event RecipientChanged(address indexed from, address indexed to);
    event Claimed(address indexed to, address asset, uint256 amount);

    constructor() { _disableInitializers(); }

    function _customInit(address[] calldata, bytes calldata raw) internal override {
        _setTypeId(keccak256("Spike.TakeoverVault.v0"));
        Params memory p = abi.decode(raw, (Params));
        require(p.recipient != address(0) && p.controller != address(0), "zero address");
        recipient = p.recipient;
        controller = p.controller;
    }

    function setRecipient(address to) external {
        require(msg.sender == controller, "not controller");
        require(to != address(0), "zero address");
        emit RecipientChanged(recipient, to);
        recipient = to;
    }

    function claim() external {
        address to = recipient;
        uint256 n = address(this).balance;
        if (n > 0) {
            emit Claimed(to, address(0), n);
            (bool ok,) = payable(to).call{value: n}("");
            require(ok, "native transfer failed");
        }
        uint256 q = IERC20(_taxVaultQuote).balanceOf(address(this));
        if (q > 0) {
            emit Claimed(to, _taxVaultQuote, q);
            IERC20(_taxVaultQuote).safeTransfer(to, q);
        }
    }

    function moduleEncodeSchema() external pure override returns (ModuleEncodeSchema memory) {
        ParamDescriptor[] memory p = new ParamDescriptor[](2);
        p[0] = ParamDescriptor("recipient", "address", 0, false, "Recipient", "", "First royalty recipient", "", "");
        p[1] = ParamDescriptor("controller", "address", 0, false, "Controller", "", "Contract allowed to change it", "", "");
        return ModuleEncodeSchema("taxvault", 1, p);
    }
}
