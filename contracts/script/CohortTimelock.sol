// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";

// Configure OZ's initial roles atomically. Proposers execute, but only the named cancellers cancel.
contract CohortTimelock is TimelockController {
    constructor(uint256 delay, address[] memory proposers, address[] memory cancellers)
        TimelockController(delay, new address[](0), proposers, address(0))
    {
        for (uint256 i; i < proposers.length; ++i) _grantRole(PROPOSER_ROLE, proposers[i]);
        for (uint256 i; i < cancellers.length; ++i) _grantRole(CANCELLER_ROLE, cancellers[i]);
    }
}
