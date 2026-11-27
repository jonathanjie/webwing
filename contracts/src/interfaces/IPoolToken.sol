// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";

/// @title Pool token (one deployment per class: 0 Kite, 1 Glider, 2 Flyer)
/// @notice ERC-20 with 6 decimals, deployed by the CohortPool constructor. One token base unit per accepted USDT
///         base unit. Holder-to-holder transfers call `ICohortPool.beforeTokenTransfer` before balances change.
///         FROZEN INTERFACE: change only through the lead.
interface IPoolToken is IERC20Metadata {
    /// @notice True if a direct transfer of amount would meet balance and pool restrictions now.
    function canTransfer(address from, address to, uint256 amount) external view returns (bool);
    event ForcedTransfer(address indexed from, address indexed to, uint256 amount);
    error OnlyPool();

    /// @notice The CohortPool that deployed this token. Immutable.
    function pool() external view returns (address);

    /// @notice The class of this token: 0 Kite, 1 Glider, 2 Flyer. Immutable.
    function cls() external view returns (uint8);

    /// @notice Pool only. Mints at lock-in.
    function mint(address to, uint256 amount) external;

    /// @notice Pool only. Burns on a fully paid or resolved claim.
    function burn(address from, uint256 amount) external;

    /// @notice Pool only. Moves a holding during an approved wallet recovery. Skips the transfer hook.
    function recoveryTransfer(address from, address to, uint256 amount) external;
}
