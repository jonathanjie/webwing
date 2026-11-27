// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISanctionsList} from "../../src/interfaces/ISanctionsList.sol";

/// @notice Local test fixture, not a production source of sanctions data.
contract MockSanctionsList is ISanctionsList {
    error Unavailable();
    mapping(address => bool) private sanctioned;
    bool private unavailable;

    function setSanctioned(address account, bool status) external { sanctioned[account] = status; }
    function setUnavailable(bool status) external { unavailable = status; }

    function isSanctioned(address account) external view returns (bool) {
        if (unavailable) revert Unavailable();
        return sanctioned[account];
    }
}
