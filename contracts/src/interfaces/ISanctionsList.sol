// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Read-only interface for the Chainalysis sanctions oracle.
interface ISanctionsList {
    function isSanctioned(address account) external view returns (bool);
}
