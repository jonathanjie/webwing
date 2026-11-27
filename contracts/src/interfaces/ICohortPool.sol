// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title Cohort pool
/// @notice Escrow, lifecycle, waterfall and claims for one cohort (SkyWeb Bond Pool, Cohort 1). Not upgradeable.
///         Rules: white paper v0.4, Sections 6, 12, 13 and 14; build spec docs/contracts/SPEC.md.
///         FROZEN INTERFACE: every lane builds against this file. Change it only through the lead.
interface ICohortPool {
    // ------------------------------------------------------------------------------------------------ types

    enum Stage {
        Subscribing, // now < deadline and totalAccepted < cap
        Missed, // now >= deadline and totalAccepted < cap
        LockedIn, // totalAccepted == cap; not confirmed, not failed; within the release window or fully released within confirmation grace
        SettlementFailed, // failSettlement() called, or the applicable release/confirmation deadline passed
        Active, // confirmed and now < maturity (the value date may still be ahead)
        Redemption, // confirmed and now >= maturity, not resolved
        Resolved // resolve() called; final
    }

    /// @dev Subscribe covers subscribe(); Refund covers refund(); Claim covers claim(); Transfer covers token
    ///      transfers; Release covers executeRelease().
    enum Action {
        Subscribe,
        Release,
        Transfer,
        Claim,
        Refund
    }

    /// @notice Constructor input. Factors are WAD (1e18). Tier floors and amounts are USDT base units (6 decimals).
    struct Config {
        address usdt; // must report decimals() == 6
        address registry; // IEligibilityRegistry
        uint256 cap; // 350_000e6
        uint256 minimum; // 1_000e6; must equal tierFloors[0]
        uint256[3] tierFloors; // [1_000e6, 25_000e6, 100_000e6], strictly ascending
        uint256[3] factors; // six-month payment per token: Kite, Glider, Flyer
        uint256 floorFactor; // six-month floor payment per token; WAD < floor < factors[0] < factors[1] < factors[2]
        uint64 deadline; // subscription deadline
        uint64 latestSettlementTime; // > deadline
        uint256 maxRecoveryCosts; // cap on tranche 0
        address settlementRecipient; // the only address escrow can be released to
        address reconciliationAddress; // the only address surplus can be swept to, after resolve()
        string tokenNamePrefix; // "WebWing SkyWeb Cohort 1" -> "WebWing SkyWeb Cohort 1 Kite"
        string tokenSymbolPrefix; // "WWSW1" -> "WWSW1-KITE"
        /// @notice Extra seconds for confirmation after full release, in (0, 90 days].
        uint64 confirmationGrace;
    }

    /// @notice Initial role holders. The constructor rejects a zero address and one address holding both roles of a
    ///         separated pair; `_grantRole` enforces the same pairs for life.
    struct Roles {
        address admin; // DEFAULT_ADMIN_ROLE: the 48-hour TimelockController
        address operator; // OPERATOR_ROLE (3-of-5 Safe)        | pair with authoriser
        address authoriser; // AUTHORISER_ROLE (independent)     | pair with operator and administrator
        address administrator; // ADMINISTRATOR_ROLE (fund administrator)
        address resolver; // RESOLVER_ROLE: the timelock (resolve() waits 48 hours)
        address guardian; // GUARDIAN_ROLE (2-of-3 Safe)        | pair with ratifier
        address ratifier; // RATIFIER_ROLE (independent)
        address recoveryAdmin; // RECOVERY_ADMIN_ROLE                | pair with recoveryApprover
        address recoveryApprover; // RECOVERY_APPROVER_ROLE
    }

    /// @notice Everything the dapp needs about the pool, in one read.
    /// @dev Tranches: 0 recovery costs, 1 principal, 2 floor return, 3 return above the floor.
    struct PoolInfo {
        Stage stage;
        uint256 cap;
        uint256 minimum;
        uint256 totalAccepted;
        uint256 totalMinted;
        uint256 released;
        uint64 deadline;
        uint64 latestSettlementTime;
        uint64 lockedInAt;
        uint64 valueDate;
        uint64 maturity;
        uint256[3] tierFloors;
        uint256[3] factors;
        uint256 floorFactor;
        uint256[3] supply; // minted supply per class
        uint256[4] owed; // per tranche, fixed at maturity (or at failure)
        uint256[4] funded; // per tranche, integer USDT base units
        uint256 surplus;
        address[3] tokens;
        address usdt;
        address registry;
    }

    /// @notice Everything the dapp needs about one wallet, in one read.
    struct HolderInfo {
        uint256 accepted; // USDT accepted into escrow
        bool minted;
        uint8 cls; // class reached (valid when accepted >= minimum)
        uint256[3] balances; // pool token balances per class
        uint256 claimable; // USDT claimable now
        uint256 claimed; // USDT claimed so far
        bool eligible;
        uint64 eligibleUntil;
        bool frozen; // frozen by an approved wallet recovery
    }

    // ------------------------------------------------------------------------------------------------ events

    event Subscribed(address indexed holder, uint256 amount, uint256 holderTotal, uint256 poolTotal);
    event Refunded(address indexed holder, uint256 amount);
    event LockedIn(uint64 timestamp);
    event TokensMinted(address indexed holder, uint8 indexed cls, uint256 amount);
    event ReleaseProposed(uint256 indexed id, uint256 amount);
    event ReleaseApproved(uint256 indexed id);
    event ReleaseExecuted(uint256 indexed id, uint256 amount, address recipient);
    event SettlementConfirmed(uint64 valueDate, uint64 maturity);
    event SettlementFailedAt(uint64 timestamp, uint256 unreleased);
    event RedemptionDeposited(address indexed from, uint256 credited, uint256[4] funded);
    event RecoveryCostsProposed(uint256 amount, address recipient);
    event RecoveryCostsApproved(uint256 amount, address recipient);
    event RecoveryCostsWithdrawn(address recipient, uint256 amount);
    event Claimed(address indexed holder, uint256 amount, uint256 tokensBurned);
    event Paused(Action indexed action, uint64 until);
    event PauseRatified(Action indexed action, uint64 until);
    event Unpaused(Action indexed action);
    event RecoveryProposed(uint256 indexed id, address indexed oldWallet, address indexed newWallet);
    event RecoveryApproved(uint256 indexed id, uint64 executableAt);
    event RecoveryCancelled(uint256 indexed id);
    /// @notice Recovery changed a wallet's freeze state; expiry also lifts a freeze without a transaction.
    event Frozen(address indexed account, bool frozen);
    /// @notice Pool compliance checks only; the class token also checks the sender's balance.
    function canTransfer(address from, address to) external view returns (bool);
    event WalletRecovered(uint256 indexed id, address indexed oldWallet, address indexed newWallet);
    event Resolved(uint64 timestamp);
    event SurplusSwept(address to, uint256 amount);

    // ------------------------------------------------------------------------------------------------ errors

    error InvalidConfig();
    error RolesNotSeparated();
    error WrongStage(Stage current);
    error ActionPaused(Action action);
    error NotEligible(address wallet);
    error BelowMinimum();
    error CapExceeded(uint256 room);
    error ZeroAmount();
    error NothingToRefund();
    error NothingToClaim();
    error TransferAmountMismatch(uint256 expected, uint256 received);
    error NotAllMinted();
    error InvalidDates();
    error ReleaseNotApproved(uint256 id);
    error ReleaseAlreadyExecuted(uint256 id);
    error ReleaseExceedsEscrow();
    error NotFullyReleased();
    error RecoveryCostsExceeded();
    error NoPendingRecoveryCosts();
    error OnlyPoolToken();
    error InvalidRecipient(address to);
    error WalletFrozen(address wallet);
    error PauseCooldown(Action action);
    error PauseLimitReached(Action action);
    error RecoveryNotFound(uint256 id);
    error RecoveryNotReady(uint256 id);
    error RecoveryExpired(uint256 id);
    error RecoveryTargetNotEmpty(address wallet);
    error InvalidSignature();
    error SignatureExpired();
    error NothingToSweep();

    // ------------------------------------------------------------------------------------------------ subscribing

    /// @notice Subscribes `amount` USDT (base units) to escrow. Stage Subscribing, caller eligible, not paused.
    ///         A wallet with nothing accepted must reach the minimum; a wallet at the minimum may take any amount up
    ///         to the room left. Above the room: reverts unless `allowPartial`, then accepts the room.
    /// @return accepted The amount accepted.
    function subscribe(uint256 amount, bool allowPartial) external returns (uint256 accepted);

    /// @notice Returns the caller's whole accepted balance. Stage Missed. No role, no eligibility check.
    function refund() external returns (uint256 amount);

    /// @notice The class for a wallet total: 0 Kite, 1 Glider, 2 Flyer. Reverts BelowMinimum.
    function tierOf(uint256 amount) external view returns (uint8 cls);

    // ------------------------------------------------------------------------------------------------ minting

    /// @notice Mints each holder's tokens in its class. Anyone; any stage from LockedIn on. Idempotent.
    function mintTokens(address[] calldata holders) external;

    /// @notice mintTokens for the caller.
    function claimTokens() external;

    // ------------------------------------------------------------------------------------------------ settlement

    /// @notice OPERATOR_ROLE; stage LockedIn.
    function proposeRelease(uint256 amount) external returns (uint256 id);

    /// @notice AUTHORISER_ROLE.
    function approveRelease(uint256 id) external;

    /// @notice OPERATOR_ROLE; approved; stage LockedIn; not paused. Sends to the settlement recipient.
    function executeRelease(uint256 id) external;

    /// @notice ADMINISTRATOR_ROLE; stage LockedIn; all minted; released == totalAccepted (a smaller investment
    ///         needs investor consent, which v1 does not support). Fully released settlements may be confirmed through latestSettlementTime + confirmationGrace;
    ///         lockedInAt <= valueDate <= latestSettlementTime; maturity - valueDate in [181 days, 184 days].
    function confirmSettlement(uint64 valueDate, uint64 maturity) external;

    /// @notice ADMINISTRATOR_ROLE; stage LockedIn. Also applies by itself after the release deadline (fully released pools get confirmationGrace) (recorded on the
    ///         first state-changing call). On failure the pool owes principal only: unreleased escrow (internal
    ///         counter) becomes the first deposit to tranche 1; later recoveries come in through depositRedemption.
    function failSettlement() external;

    /// @notice Anyone can persist an elapsed settlement timeout. Repeated calls after recording have no effect.
    function recordFailure() external;

    // ------------------------------------------------------------------------------------------------ redemption

    /// @notice Anyone; stage Redemption or SettlementFailed. Credits the USDT actually received and allocates it
    ///         through the tranches in order.
    function depositRedemption(uint256 amount) external returns (uint256 credited);

    /// @notice ADMINISTRATOR_ROLE proposes; stage Redemption.
    function proposeRecoveryCosts(uint256 amount, address recipient) external;

    /// @notice AUTHORISER_ROLE confirms a proposal less than seven days old. Total approved <= maxRecoveryCosts. Applies to later deposits.
    function approveRecoveryCosts() external;

    /// @notice Withdraws the caller’s funded recovery costs; a blocked withdrawal does not block new deposits.
    function withdrawRecoveryCosts() external;

    /// @notice Stage Redemption, SettlementFailed or Resolved; not paused; caller not frozen. No eligibility check.
    ///         Pays what the caller is entitled to; burns the caller's tokens when every tranche is full or the stage
    ///         is Resolved.
    function claim() external returns (uint256 paid);

    /// @notice USDT the wallet can claim now.
    function claimable(address holder) external view returns (uint256);

    /// @notice USDT (WAD-scaled) one token base unit of class `cls` is entitled to so far. Never decreases.
    function entitlementPerToken(uint8 cls) external view returns (uint256);

    /// @notice RESOLVER_ROLE (the timelock); stage Redemption or SettlementFailed. Closes deposits.
    function resolve() external;

    /// @notice Anyone, when resolved or all class token supplies are zero. Sends only accounted surplus to the fixed reconciliation address.
    function sweepSurplus() external;

    // ------------------------------------------------------------------------------------------------ control

    /// @notice GUARDIAN_ROLE. Pauses one action for 72 hours. A guardian cannot pause the same action again until 7
    ///         days after an unratified pause ended. Lifetime limits, including ratifications: 14 days each for Claim and Refund; 90 days each otherwise.
    function pause(Action action) external;

    /// @notice RATIFIER_ROLE. Extends a running pause to `until` (at most 30 days from now, within the 90-day limit).
    function ratifyPause(Action action, uint64 until) external;

    /// @notice GUARDIAN_ROLE or RATIFIER_ROLE.
    function unpause(Action action) external;

    function isPaused(Action action) external view returns (bool);

    /// @notice RECOVERY_ADMIN_ROLE. While pending, transfers to `newWallet` are blocked.
    function proposeRecovery(address oldWallet, address newWallet) external returns (uint256 id);

    /// @notice RECOVERY_APPROVER_ROLE. `signature` is an EIP-712 signature by the new wallet (EOA or ERC-1271) over
    ///         Recovery(address oldWallet,address newWallet,uint256 nonce,uint256 deadline). Freezes the old wallet and
    ///         starts a 48-hour delay. An unapproved proposal expires after 7 days; approval extends expiry to 30 days from proposal. After expiry or cancellation of an approval,
    ///         the old wallet cannot be frozen again for 30 days.
    function approveRecovery(uint256 id, uint256 deadline, bytes calldata signature) external;

    /// @notice GUARDIAN_ROLE or RECOVERY_ADMIN_ROLE. Unfreezes the old wallet.
    function cancelRecovery(uint256 id) external;

    /// @notice Anyone, after the delay and before expiry. Moves the accepted balance, minted flag, tokens of every
    ///         class, accrued claims and checkpoints from old to new. The new wallet must hold nothing in this pool.
    function executeRecovery(uint256 id) external;

    /// @notice Pool tokens only (class taken from msg.sender). Reverts when transfers are paused, either wallet is
    ///         frozen, `to` is the pool or a pool token, `to` is a pending recovery target, or `to` is not eligible.
    ///         Settles both wallets' redemption accruals first.
    function beforeTokenTransfer(address from, address to, uint256 amount) external;

    // ------------------------------------------------------------------------------------------------ views

    function stage() external view returns (Stage);

    function poolInfo() external view returns (PoolInfo memory);

    function holderInfo(address holder) external view returns (HolderInfo memory);

    function token(uint8 cls) external view returns (address);

    function accepted(address holder) external view returns (uint256);
}
