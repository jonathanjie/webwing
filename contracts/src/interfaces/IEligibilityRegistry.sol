// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title Eligibility registry
/// @notice Records which wallets passed the offchain eligibility check and until when. Only a hash reference to
///         the offchain record is stored, never personal data. FROZEN INTERFACE: change only through the lead.
interface IEligibilityRegistry {
    /// @notice True while this account meets registry eligibility requirements.
    function canTransact(address account) external view returns (bool);

    event EligibilitySet(address indexed wallet, uint64 expiry, bytes32 ref);

    error ZeroAddress();
    error LengthMismatch();

    /// @notice Sets or renews a wallet's eligibility. `expiry` of 0 revokes. ELIGIBILITY_ROLE only.
    function setEligibility(address wallet, uint64 expiry, bytes32 ref) external;

    /// @notice Batch form of setEligibility. ELIGIBILITY_ROLE only.
    function setEligibilityBatch(address[] calldata wallets, uint64[] calldata expiries, bytes32[] calldata refs) external;

    /// @notice Optional sanctions oracle used on this chain. Zero disables screening.
    function sanctionsList() external view returns (address);

    /// @notice True for unexpired wallets cleared by the configured oracle, if any.
    function isEligible(address wallet) external view returns (bool);

    /// @notice The stored expiry (0 when never set or revoked).
    function eligibleUntil(address wallet) external view returns (uint64);
}
