// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {IPoolToken} from "./interfaces/IPoolToken.sol";
import {ICohortPool} from "./interfaces/ICohortPool.sol";

/// @title Cohort class token
/// @dev OpenZeppelin/openzeppelin-contracts ERC20.sol and ERC20Permit.sol, v5.6.1 (5fd1781, MIT).
///      ERC-7943-inspired preflight and recovery event; eligibility is checked by the pool and only
///      delayed, consent-based recovery may move balances without the ordinary hook.
contract PoolToken is ERC20, ERC20Permit, IPoolToken {
    address public immutable pool;
    uint8 public immutable cls;

    constructor(string memory name_, string memory symbol_, uint8 cls_) ERC20(name_, symbol_) ERC20Permit(name_) {
        pool = msg.sender;
        cls = cls_;
    }

    modifier onlyPool() {
        if (msg.sender != pool) revert OnlyPool();
        _;
    }

    /// @notice Returns the number of decimal places.
    function decimals() public pure override(ERC20, IERC20Metadata) returns (uint8) {
        return 6;
    }

    /// @inheritdoc IPoolToken
    function mint(address to, uint256 amount) external onlyPool {
        _mint(to, amount);
    }

    /// @inheritdoc IPoolToken
    function burn(address from, uint256 amount) external onlyPool {
        _burn(from, amount);
    }

    /// @inheritdoc IPoolToken
    function recoveryTransfer(address from, address to, uint256 amount) external onlyPool {
        super._update(from, to, amount);
        emit ForcedTransfer(from, to, amount);
    }

    /// @inheritdoc IPoolToken
    function canTransfer(address from, address to, uint256 amount) external view returns (bool) {
        return from != address(0) && amount <= balanceOf(from) && ICohortPool(pool).canTransfer(from, to);
    }

    function _update(address from, address to, uint256 amount) internal override {
        if (from != address(0) && to != address(0)) ICohortPool(pool).beforeTokenTransfer(from, to, amount);
        super._update(from, to, amount);
    }
}
