// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ISanctionsList} from "./interfaces/ISanctionsList.sol";
import {IEligibilityRegistry} from "./interfaces/IEligibilityRegistry.sol";

/// @title Expiring wallet eligibility
/// @dev OpenZeppelin/openzeppelin-contracts AccessControl.sol, v5.6.1 (5fd1781, MIT).
///      ERC-7943-inspired canTransact reports expiry-based eligibility, not a transferable identity.
contract EligibilityRegistry is AccessControl, IEligibilityRegistry {
    bytes32 public constant ELIGIBILITY_ROLE = keccak256("ELIGIBILITY_ROLE");
    mapping(address => uint64) public eligibleUntil;

    /// @inheritdoc IEligibilityRegistry
    address public immutable sanctionsList;

    constructor(address admin, address eligibilityAdmin, address sanctionsList_) {
        if (admin == address(0) || eligibilityAdmin == address(0)) revert ZeroAddress();
        sanctionsList = sanctionsList_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ELIGIBILITY_ROLE, eligibilityAdmin);
    }

    /// @inheritdoc IEligibilityRegistry
    function setEligibility(address wallet, uint64 expiry, bytes32 ref) external onlyRole(ELIGIBILITY_ROLE) {
        _set(wallet, expiry, ref);
    }

    /// @inheritdoc IEligibilityRegistry
    function setEligibilityBatch(address[] calldata wallets, uint64[] calldata expiries, bytes32[] calldata refs)
        external
        onlyRole(ELIGIBILITY_ROLE)
    {
        if (wallets.length != expiries.length || wallets.length != refs.length) revert LengthMismatch();
        for (uint256 i; i < wallets.length; ++i) _set(wallets[i], expiries[i], refs[i]);
    }

    /// @inheritdoc IEligibilityRegistry
    function canTransact(address account) external view returns (bool) {
        return isEligible(account);
    }

    function _set(address wallet, uint64 expiry, bytes32 ref) private {
        if (wallet == address(0)) revert ZeroAddress();
        eligibleUntil[wallet] = expiry;
        emit EligibilitySet(wallet, expiry, ref);
    }

    /// @inheritdoc IEligibilityRegistry
    function isEligible(address wallet) public view returns (bool) {
        if (eligibleUntil[wallet] <= block.timestamp) return false;
        if (sanctionsList == address(0)) return true;
        if (sanctionsList.code.length == 0) return false;
        try ISanctionsList(sanctionsList).isSanctioned(wallet) returns (bool sanctioned) {
            return !sanctioned;
        } catch {
            return false;
        }
    }
}
