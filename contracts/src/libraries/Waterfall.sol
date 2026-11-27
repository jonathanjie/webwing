// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title Sequential payment waterfall
/// @dev Priority-payment pattern: goldfinch-eng/mono, Waterfall.sol, bb25167 (MIT).
///      Four fixed buckets replace callable-loan time slices. No interest or custody logic.
///      Math.min: OpenZeppelin/openzeppelin-contracts, Math.sol, v5.6.1 (MIT).
library Waterfall {
    /// @notice Allocate a receipt to costs, principal, floor and excess, in order.
    function pay(uint256[4] memory owed, uint256[4] memory funded, uint256 amount)
        internal
        pure
        returns (uint256[4] memory newFunded, uint256 surplus)
    {
        newFunded = funded;
        surplus = amount;
        for (uint256 t; t < 4 && surplus != 0; ++t) {
            uint256 portion = Math.min(surplus, owed[t] - newFunded[t]);
            newFunded[t] += portion;
            surplus -= portion;
        }
    }
}
