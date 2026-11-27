// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {IERC20, SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";
import {ICohortPool} from "./interfaces/ICohortPool.sol";
import {IEligibilityRegistry} from "./interfaces/IEligibilityRegistry.sol";
import {Nonces} from "@openzeppelin/contracts/utils/Nonces.sol";
import {Waterfall} from "./libraries/Waterfall.sol";
import {PoolToken} from "./PoolToken.sol";

/// @title Fixed-term cohort escrow and entitlement distribution
/// @dev Escrow references: Legion-Team/legion-protocol-contracts, LegionCapitalRaise.sol (314e40a),
///      and OpenZeppelin/openzeppelin-contracts, RefundableCrowdsale.sol (8378289), both MIT.
///      Lock-in is exact-cap, tiered and irreversible. Checkpoints follow curvefi/multi-rewards,
///      contracts/MultiRewards.sol (99995f9, MIT): funded classes replace time-based rewards.
///      Pauses reference lidofinance/gate-seals, contracts/GateSeal.vy (0409a59, MIT), with
///      independent per-action budgets and ratification. ERC-7943 views/events are a subset.
///      OZ imports above are unmodified v5.6.1 (5fd1781, MIT). Reference patterns are not an audit.
contract CohortPool is ICohortPool, AccessControl, ReentrancyGuard, EIP712, Nonces {
    using SafeERC20 for IERC20;
    uint256 private constant WAD = 1e18;
    bytes32 public constant OPERATOR_ROLE = keccak256("OPERATOR_ROLE");
    bytes32 public constant AUTHORISER_ROLE = keccak256("AUTHORISER_ROLE");
    bytes32 public constant ADMINISTRATOR_ROLE = keccak256("ADMINISTRATOR_ROLE");
    bytes32 public constant RESOLVER_ROLE = keccak256("RESOLVER_ROLE");
    bytes32 public constant GUARDIAN_ROLE = keccak256("GUARDIAN_ROLE");
    bytes32 public constant RATIFIER_ROLE = keccak256("RATIFIER_ROLE");
    bytes32 public constant RECOVERY_ADMIN_ROLE = keccak256("RECOVERY_ADMIN_ROLE");
    bytes32 public constant RECOVERY_APPROVER_ROLE = keccak256("RECOVERY_APPROVER_ROLE");
    bytes32 private constant RECOVERY_TYPEHASH =
        keccak256("Recovery(address oldWallet,address newWallet,uint256 nonce,uint256 deadline)");

    PoolInfo private pool;
    IERC20 private immutable cash;
    IEligibilityRegistry private immutable registry;
    address private immutable settlementRecipient;
    address private immutable reconciliationAddress;
    uint256 private immutable maxCosts;
    bool private failed;
    bool private resolved;

    struct Wallet {
        uint256 accepted;
        bool minted;
        uint256 claimed;
        uint256 entitlements;
        uint256 fraction;
        uint256[3] entitlementPerTokenPaid;
    }
    mapping(address => Wallet) private wallets;

    struct Release {
        uint256 amount;
        bool approved;
        bool executed;
    }
    mapping(uint256 => Release) private releases;
    uint256 private releaseCount;

    struct Costs {
        uint256 amount;
        address recipient;
    }
    Costs private pendingCosts;
    address private costRecipient;
    mapping(address => uint256) private withdrawableCosts;
    // Holder funding that has not already been claimed or classified as dust.
    uint256 private holderReserve;
    uint256 private settledUnclaimed;

    struct PauseWindow {
        uint64 start;
        uint64 end;
        uint64 priorDuration;
        bool ratified;
    }
    mapping(Action => PauseWindow) private pauses;

    struct Recovery {
        address oldWallet;
        address newWallet;
        uint64 expires;
        uint64 executable;
        uint256 nonce;
    }
    mapping(uint256 => Recovery) private recoveries;
    mapping(address => uint256) private pending;

    uint256 private recoveryCount;

    constructor(Config memory c, Roles memory r) EIP712("WebWing CohortPool", "1") {
        if (
            c.usdt.code.length == 0 || c.registry.code.length == 0 || c.settlementRecipient == address(0)
                || c.reconciliationAddress == address(0) || c.minimum == 0 || c.minimum != c.tierFloors[0]
                || c.cap < c.minimum || c.minimum >= c.tierFloors[1] || c.tierFloors[1] >= c.tierFloors[2]
                || c.floorFactor <= WAD || c.floorFactor >= c.factors[0] || c.factors[0] >= c.factors[1]
                || c.factors[1] >= c.factors[2] || c.deadline <= block.timestamp || c.latestSettlementTime <= c.deadline
                || IERC20Metadata(c.usdt).decimals() != 6
        ) revert InvalidConfig();
        cash = IERC20(c.usdt);
        registry = IEligibilityRegistry(c.registry);
        settlementRecipient = c.settlementRecipient;
        reconciliationAddress = c.reconciliationAddress;
        maxCosts = c.maxRecoveryCosts;
        pool.usdt = c.usdt;
        pool.registry = c.registry;
        pool.cap = c.cap;
        pool.minimum = c.minimum;
        pool.tierFloors = c.tierFloors;
        pool.factors = c.factors;
        pool.floorFactor = c.floorFactor;
        pool.deadline = c.deadline;
        pool.latestSettlementTime = c.latestSettlementTime;
        _grantRole(DEFAULT_ADMIN_ROLE, r.admin);
        _grantRole(OPERATOR_ROLE, r.operator);
        _grantRole(AUTHORISER_ROLE, r.authoriser);
        _grantRole(ADMINISTRATOR_ROLE, r.administrator);
        _grantRole(RESOLVER_ROLE, r.resolver);
        _grantRole(GUARDIAN_ROLE, r.guardian);
        _grantRole(RATIFIER_ROLE, r.ratifier);
        _grantRole(RECOVERY_ADMIN_ROLE, r.recoveryAdmin);
        _grantRole(RECOVERY_APPROVER_ROLE, r.recoveryApprover);
        string[3] memory names = [" Kite", " Glider", " Flyer"];
        string[3] memory symbols = ["-KITE", "-GLIDER", "-FLYER"];
        for (uint8 i; i < 3; ++i) {
            pool.tokens[i] = address(
                new PoolToken(
                    string.concat(c.tokenNamePrefix, names[i]), string.concat(c.tokenSymbolPrefix, symbols[i]), i
                )
            );
        }
    }

    /// @notice Next recovery proposal nonce, retained for existing clients.
    function recoveryNonces(address account) external view returns (uint256) {
        return nonces(account);
    }

    function _expect(Stage expected) private view {
        Stage current = stage();
        if (current != expected) revert WrongStage(current);
    }

    function _open(Action a) private view {
        if (isPaused(a)) revert ActionPaused(a);
    }

    function _live(address h) private view returns (bool) {
        return block.timestamp < recoveries[pending[h]].expires;
    }

    function _frozen(address h) private view returns (bool) {
        Recovery storage r = recoveries[pending[h]];
        return _live(h) && r.oldWallet == h && r.executable != 0;
    }

    function _available(address h) private view {
        if (_frozen(h)) revert WalletFrozen(h);
    }

    function _balance(address h, uint8 i) private view returns (uint256) {
        return PoolToken(pool.tokens[i]).balanceOf(h);
    }

    /// @inheritdoc ICohortPool
    function stage() public view returns (Stage) {
        if (resolved) return Stage.Resolved;
        if (pool.maturity != 0) return block.timestamp < pool.maturity ? Stage.Active : Stage.Redemption;
        if (pool.lockedInAt == 0) return block.timestamp < pool.deadline ? Stage.Subscribing : Stage.Missed;
        return failed || (block.timestamp > pool.latestSettlementTime && pool.released < pool.totalAccepted)
            ? Stage.SettlementFailed
            : Stage.LockedIn;
    }

    /// @inheritdoc ICohortPool
    function poolInfo() external view returns (PoolInfo memory info) {
        info = pool;
        info.stage = stage();
        if (info.stage == Stage.SettlementFailed && !failed) {
            info.owed[1] = info.totalAccepted;
            info.funded[1] = info.totalAccepted - info.released;
        }
    }

    /// @inheritdoc ICohortPool
    function holderInfo(address h) external view returns (HolderInfo memory info) {
        Wallet storage w = wallets[h];
        info.accepted = w.accepted;
        info.minted = w.minted;
        info.claimed = w.claimed;
        if (w.accepted != 0) info.cls = tierOf(w.accepted);
        for (uint8 i; i < 3; ++i) info.balances[i] = _balance(h, i);
        info.claimable = claimable(h);
        info.eligibleUntil = registry.eligibleUntil(h);
        info.eligible = registry.isEligible(h);
        info.frozen = _frozen(h);
    }

    /// @inheritdoc ICohortPool
    function token(uint8 cls) external view returns (address) {
        return pool.tokens[cls];
    }

    /// @inheritdoc ICohortPool
    function accepted(address h) external view returns (uint256) {
        return wallets[h].accepted;
    }

    /// @inheritdoc ICohortPool
    function tierOf(uint256 amount) public view returns (uint8) {
        if (amount < pool.minimum) revert BelowMinimum();
        return amount >= pool.tierFloors[2] ? 2 : amount >= pool.tierFloors[1] ? 1 : 0;
    }

    /// @inheritdoc ICohortPool
    function isPaused(Action action) public view returns (bool) {
        return block.timestamp < pauses[action].end;
    }

    /// @inheritdoc ICohortPool
    function entitlementPerToken(uint8 cls) public view returns (uint256 value) {
        if (!failed && stage() == Stage.SettlementFailed) {
            return Math.mulDiv(pool.totalAccepted - pool.released, WAD, pool.totalAccepted);
        }
        uint256[3] memory rates = [WAD, pool.floorFactor - WAD, pool.factors[cls] - pool.floorFactor];
        for (uint8 t = 1; t <= 3; ++t) {
            if (pool.owed[t] != 0) value += Math.mulDiv(pool.funded[t], rates[t - 1], pool.owed[t]);
        }
    }

    /// @dev Unlike StakingRewards, carry the fractional base unit across updates so claim timing cannot lose value.
    function _earned(uint256 units, uint256 delta, uint256 fraction)
        private
        pure
        returns (uint256 whole, uint256 remainder)
    {
        // Keep fractional base units across checkpoints, so frequent settlement cannot destroy accrual.
        remainder = fraction + mulmod(units, delta, WAD);
        whole = Math.mulDiv(units, delta, WAD) + remainder / WAD;
        remainder %= WAD;
    }

    /// @inheritdoc ICohortPool
    function claimable(address h) public view returns (uint256 value) {
        Wallet storage w = wallets[h];
        uint256 remainder = w.fraction;
        value = w.entitlements;
        for (uint8 i; i < 3; ++i) {
            uint256 units = _balance(h, i);
            uint256 rate = entitlementPerToken(i);
            (uint256 gain, uint256 next) = _earned(units, rate - w.entitlementPerTokenPaid[i], remainder);
            value += gain;
            remainder = next;
            if (!w.minted && w.accepted != 0 && tierOf(w.accepted) == i) {
                (gain, next) = _earned(w.accepted, rate, remainder);
                value += gain;
                remainder = next;
            }
        }
    }

    /// @inheritdoc ICohortPool
    function subscribe(uint256 amount, bool allowPartial) external nonReentrant returns (uint256 taken) {
        _expect(Stage.Subscribing);
        _open(Action.Subscribe);
        _available(msg.sender);
        if (!registry.isEligible(msg.sender)) revert NotEligible(msg.sender);
        if (amount == 0) revert ZeroAmount();
        uint256 room = pool.cap - pool.totalAccepted;
        if (amount > room && !allowPartial) revert CapExceeded(room);
        taken = Math.min(amount, room);
        Wallet storage w = wallets[msg.sender];
        if (w.accepted + taken < pool.minimum) revert BelowMinimum();
        uint256 received = _receiveCash(taken);
        if (received != taken) revert TransferAmountMismatch(taken, received);
        w.accepted += taken;
        pool.totalAccepted += taken;
        emit Subscribed(msg.sender, taken, w.accepted, pool.totalAccepted);
        if (pool.totalAccepted == pool.cap) {
            pool.lockedInAt = uint64(block.timestamp);
            emit LockedIn(pool.lockedInAt);
        }
    }

    function _receiveCash(uint256 amount) private returns (uint256) {
        // Measure only this transfer. Escrow, funding, and surplus use internal counters.
        uint256 beforeTransfer = cash.balanceOf(address(this));
        cash.safeTransferFrom(msg.sender, address(this), amount);
        return cash.balanceOf(address(this)) - beforeTransfer;
    }

    /// @inheritdoc ICohortPool
    function refund() external nonReentrant returns (uint256 amount) {
        _expect(Stage.Missed);
        _open(Action.Refund);
        _available(msg.sender);
        amount = wallets[msg.sender].accepted;
        if (amount == 0) revert NothingToRefund();
        wallets[msg.sender].accepted = 0;
        pool.totalAccepted -= amount;
        cash.safeTransfer(msg.sender, amount);
        emit Refunded(msg.sender, amount);
    }

    /// @inheritdoc ICohortPool
    function mintTokens(address[] calldata holders) external nonReentrant syncFailure {
        _requireLock();
        for (uint256 i; i < holders.length; ++i) _mintHolder(holders[i]);
    }

    function _requireLock() private view {
        if (pool.lockedInAt == 0) revert WrongStage(stage());
    }
    modifier syncFailure() {
        if (!failed && stage() == Stage.SettlementFailed) _recordFailure();
        _;
    }

    function _recordFailure() private {
        failed = true;
        pool.owed[1] = pool.totalAccepted;
        pool.funded[1] = pool.totalAccepted - pool.released;
        holderReserve += pool.funded[1];
        emit SettlementFailedAt(uint64(block.timestamp), pool.funded[1]);
    }

    modifier updateEntitlement(address account) {
        for (uint8 cls; cls < 3; ++cls) _updateEntitlement(account, cls);
        _;
    }

    function _updateEntitlement(address h, uint8 i) private {
        Wallet storage w = wallets[h];
        uint256 rate = entitlementPerToken(i);
        (uint256 gain, uint256 fraction) = _earned(_balance(h, i), rate - w.entitlementPerTokenPaid[i], w.fraction);
        w.entitlementPerTokenPaid[i] = rate;
        w.fraction = fraction;
        w.entitlements += gain;
        settledUnclaimed += gain;
    }

    function _mintHolder(address h) private {
        Wallet storage w = wallets[h];
        uint256 amount = w.accepted;
        if (w.minted || amount == 0) return;
        _mintAccepted(h, amount);
    }

    function _mintAccepted(address h, uint256 amount) private updateEntitlement(h) {
        Wallet storage w = wallets[h];
        uint8 i = tierOf(amount);
        // Unminted subscription units participated from the start of a failed settlement.
        (uint256 gain, uint256 fraction) = _earned(amount, w.entitlementPerTokenPaid[i], w.fraction);
        w.entitlements += gain;
        settledUnclaimed += gain;
        w.fraction = fraction;
        w.minted = true;
        pool.totalMinted += amount;
        pool.supply[i] += amount;
        PoolToken(pool.tokens[i]).mint(h, amount);
        emit TokensMinted(h, i, amount);
    }

    /// @inheritdoc ICohortPool
    function claimTokens() external nonReentrant syncFailure {
        _requireLock();
        _mintHolder(msg.sender);
    }

    /// @inheritdoc ICohortPool
    function proposeRelease(uint256 amount) external nonReentrant onlyRole(OPERATOR_ROLE) returns (uint256 id) {
        _expect(Stage.LockedIn);
        if (amount == 0) revert ZeroAmount();
        if (amount > pool.totalAccepted - pool.released) revert ReleaseExceedsEscrow();
        id = ++releaseCount;
        releases[id].amount = amount;
        emit ReleaseProposed(id, amount);
    }

    /// @inheritdoc ICohortPool
    function approveRelease(uint256 id) external nonReentrant onlyRole(AUTHORISER_ROLE) {
        _expect(Stage.LockedIn);
        Release storage r = releases[id];
        if (r.amount == 0) revert ReleaseNotApproved(id);
        if (r.executed) revert ReleaseAlreadyExecuted(id);
        r.approved = true;
        emit ReleaseApproved(id);
    }

    /// @inheritdoc ICohortPool
    function executeRelease(uint256 id) external nonReentrant onlyRole(OPERATOR_ROLE) {
        _expect(Stage.LockedIn);
        _open(Action.Release);
        Release storage r = releases[id];
        if (r.executed) revert ReleaseAlreadyExecuted(id);
        if (!r.approved) revert ReleaseNotApproved(id);
        if (r.amount > pool.totalAccepted - pool.released) revert ReleaseExceedsEscrow();
        r.executed = true;
        pool.released += r.amount;
        cash.safeTransfer(settlementRecipient, r.amount);
        emit ReleaseExecuted(id, r.amount, settlementRecipient);
    }

    /// @inheritdoc ICohortPool
    function confirmSettlement(uint64 valueDate, uint64 maturity) external nonReentrant onlyRole(ADMINISTRATOR_ROLE) {
        _expect(Stage.LockedIn);
        if (pool.totalMinted != pool.totalAccepted) revert NotAllMinted();
        if (pool.released != pool.totalAccepted) revert NotFullyReleased();
        if (
            valueDate < pool.lockedInAt || valueDate > pool.latestSettlementTime
                || maturity < uint256(valueDate) + 181 days || maturity > uint256(valueDate) + 184 days
        ) revert InvalidDates();
        pool.valueDate = valueDate;
        pool.maturity = maturity;
        pool.owed[1] = pool.totalAccepted;
        // Round funding requirements up; a fully funded tranche pays its exact per-token rate.
        pool.owed[2] = Math.mulDiv(pool.totalAccepted, pool.floorFactor - WAD, WAD, Math.Rounding.Ceil);
        uint256 remainder;
        for (uint8 i; i < 3; ++i) {
            uint256 premium = pool.factors[i] - pool.floorFactor;
            pool.owed[3] += Math.mulDiv(pool.supply[i], premium, WAD);
            remainder += mulmod(pool.supply[i], premium, WAD);
        }
        pool.owed[3] += Math.ceilDiv(remainder, WAD);
        emit SettlementConfirmed(valueDate, maturity);
    }

    /// @inheritdoc ICohortPool
    function failSettlement() external nonReentrant onlyRole(ADMINISTRATOR_ROLE) {
        if (stage() != Stage.SettlementFailed || failed) _expect(Stage.LockedIn);
        _recordFailure();
    }

    /// @inheritdoc ICohortPool
    function depositRedemption(uint256 amount) external nonReentrant syncFailure returns (uint256 credited) {
        _requirePaymentStage();
        if (amount == 0) revert ZeroAmount();
        credited = _receiveCash(amount);
        (uint256[4] memory funded, uint256 left) = Waterfall.pay(pool.owed, pool.funded, credited);
        uint256 costs = funded[0] - pool.funded[0];
        pool.funded = funded;
        pool.surplus += left;
        holderReserve += credited - left - costs;
        if (costs != 0) withdrawableCosts[costRecipient] += costs;
        emit RedemptionDeposited(msg.sender, credited, pool.funded);
    }

    /// @inheritdoc ICohortPool
    function withdrawRecoveryCosts() external nonReentrant {
        uint256 amount = withdrawableCosts[msg.sender];
        if (amount == 0) revert NothingToClaim();
        delete withdrawableCosts[msg.sender];
        cash.safeTransfer(msg.sender, amount);
        emit RecoveryCostsWithdrawn(msg.sender, amount);
    }

    function _requirePaymentStage() private view {
        Stage current = stage();
        if (current != Stage.Redemption && current != Stage.SettlementFailed) revert WrongStage(current);
    }

    /// @inheritdoc ICohortPool
    function proposeRecoveryCosts(uint256 amount, address recipient)
        external
        nonReentrant
        onlyRole(ADMINISTRATOR_ROLE)
    {
        _expect(Stage.Redemption);
        if (amount == 0) revert ZeroAmount();
        if (amount > maxCosts - pool.owed[0]) revert RecoveryCostsExceeded();
        if (recipient == address(0) || (pool.owed[0] != pool.funded[0] && recipient != costRecipient)) {
            revert InvalidRecipient(recipient);
        }
        pendingCosts = Costs(amount, recipient);
        emit RecoveryCostsProposed(amount, recipient);
    }

    /// @inheritdoc ICohortPool
    function approveRecoveryCosts() external nonReentrant onlyRole(AUTHORISER_ROLE) {
        _expect(Stage.Redemption);
        Costs memory c = pendingCosts;
        if (c.amount == 0) revert NoPendingRecoveryCosts();
        delete pendingCosts;
        pool.owed[0] += c.amount;
        costRecipient = c.recipient;
        emit RecoveryCostsApproved(c.amount, c.recipient);
    }

    /// @inheritdoc ICohortPool
    function claim() external nonReentrant syncFailure returns (uint256 paid) {
        if (!resolved) _requirePaymentStage();
        _open(Action.Claim);
        _available(msg.sender);
        _mintHolder(msg.sender);
        return _claimUpdated();
    }

    function _claimUpdated() private updateEntitlement(msg.sender) returns (uint256 paid) {
        bool burn = resolved || pool.funded[1] == pool.owed[1] && pool.funded[2] == pool.owed[2]
            && pool.funded[3] == pool.owed[3];
        uint256 burned;
        for (uint8 i; i < 3; ++i) {
            uint256 units = _balance(msg.sender, i);
            if (burn && units != 0) {
                burned += units;
                pool.supply[i] -= units;
                PoolToken(pool.tokens[i]).burn(msg.sender, units);
            }
        }
        Wallet storage w = wallets[msg.sender];
        paid = w.entitlements;
        if (paid == 0 && burned == 0) revert NothingToClaim();
        w.entitlements = 0;
        w.claimed += paid;
        settledUnclaimed -= paid;
        holderReserve -= paid;
        // A seller may have accrued cash but no tokens. An unminted subscriber still owns units.
        if (
            burned != 0 && pool.totalMinted == pool.totalAccepted && pool.supply[0] == 0 && pool.supply[1] == 0
                && pool.supply[2] == 0
        ) {
            pool.surplus += holderReserve - settledUnclaimed;
            holderReserve = settledUnclaimed;
        }
        if (paid != 0) cash.safeTransfer(msg.sender, paid);
        emit Claimed(msg.sender, paid, burned);
    }

    /// @inheritdoc ICohortPool
    function beforeTokenTransfer(address from, address to, uint256) external nonReentrant syncFailure {
        uint8 cls;
        while (cls < 3 && pool.tokens[cls] != msg.sender) ++cls;
        if (cls == 3) revert OnlyPoolToken();
        _checkTransfer(from, to);
        _updateTransferAccounts(from, to);
    }

    function _updateTransferAccounts(address from, address to) private updateEntitlement(from) {
        if (to != from) {
            for (uint8 i; i < 3; ++i) _updateEntitlement(to, i);
        }
    }

    function _invalidTarget(address to) private view returns (bool) {
        return
            to == address(this) || to == address(0) || to == pool.tokens[0] || to == pool.tokens[1]
                || to == pool.tokens[2];
    }

    function _validTarget(address to) private view {
        if (_invalidTarget(to)) revert InvalidRecipient(to);
        if (!registry.isEligible(to)) revert NotEligible(to);
    }

    // Return the first hook failure so the preflight and reverting transfer cannot drift.
    function _transferRestriction(address from, address to) private view returns (bytes4) {
        if (isPaused(Action.Transfer)) return ActionPaused.selector;
        if (_frozen(from) || _frozen(to)) return WalletFrozen.selector;
        if (_invalidTarget(to)) return InvalidRecipient.selector;
        if (!registry.isEligible(to)) return NotEligible.selector;
        if (_live(to) && recoveries[pending[to]].newWallet == to) return InvalidRecipient.selector;
        return bytes4(0);
    }

    /// @inheritdoc ICohortPool
    function canTransfer(address from, address to) external view returns (bool) {
        return from != address(0) && _transferRestriction(from, to) == bytes4(0);
    }

    function _checkTransfer(address from, address to) private view {
        bytes4 reason = _transferRestriction(from, to);
        if (reason == bytes4(0)) return;
        if (reason == ActionPaused.selector) revert ActionPaused(Action.Transfer);
        if (reason == WalletFrozen.selector) revert WalletFrozen(_frozen(from) ? from : to);
        if (reason == NotEligible.selector) revert NotEligible(to);
        revert InvalidRecipient(to);
    }

    /// @inheritdoc ICohortPool
    function resolve() external nonReentrant syncFailure onlyRole(RESOLVER_ROLE) {
        _requirePaymentStage();
        resolved = true;
        emit Resolved(uint64(block.timestamp));
    }

    /// @inheritdoc ICohortPool
    function sweepSurplus() external nonReentrant onlyRole(ADMINISTRATOR_ROLE) {
        _expect(Stage.Resolved);
        uint256 amount = pool.surplus;
        if (amount == 0) revert NothingToSweep();
        pool.surplus = 0;
        cash.safeTransfer(reconciliationAddress, amount);
        emit SurplusSwept(reconciliationAddress, amount);
    }

    /// @inheritdoc ICohortPool
    function pause(Action action) external nonReentrant syncFailure onlyRole(GUARDIAN_ROLE) {
        PauseWindow storage p = pauses[action];
        if (isPaused(action)) revert ActionPaused(action);
        if (!p.ratified && p.end != 0 && block.timestamp < uint256(p.end) + 7 days) revert PauseCooldown(action);
        p.priorDuration += p.end - p.start;
        if (uint256(p.priorDuration) + 72 hours > 90 days) revert PauseLimitReached(action);
        p.start = uint64(block.timestamp);
        p.end = p.start + 72 hours;
        p.ratified = false;
        emit Paused(action, p.end);
    }

    /// @inheritdoc ICohortPool
    function ratifyPause(Action action, uint64 until) external nonReentrant syncFailure onlyRole(RATIFIER_ROLE) {
        PauseWindow storage p = pauses[action];
        if (!isPaused(action) || until <= p.end || until > block.timestamp + 30 days) revert InvalidDates();
        if (uint256(p.priorDuration) + until - p.start > 90 days) revert PauseLimitReached(action);
        p.ratified = true;
        p.end = until;
        emit PauseRatified(action, until);
    }

    /// @inheritdoc ICohortPool
    function unpause(Action action) external nonReentrant syncFailure {
        if (!hasRole(RATIFIER_ROLE, msg.sender)) _checkRole(GUARDIAN_ROLE);
        if (isPaused(action)) {
            pauses[action].end = uint64(block.timestamp);
            emit Unpaused(action);
        }
    }

    function _grantRole(bytes32 role, address who) internal override returns (bool) {
        if (who == address(0)) revert InvalidConfig();
        if (
            _conflict(role, who, OPERATOR_ROLE, AUTHORISER_ROLE)
                || _conflict(role, who, ADMINISTRATOR_ROLE, AUTHORISER_ROLE)
                || _conflict(role, who, GUARDIAN_ROLE, RATIFIER_ROLE)
                || _conflict(role, who, RECOVERY_ADMIN_ROLE, RECOVERY_APPROVER_ROLE)
        ) revert RolesNotSeparated();
        return super._grantRole(role, who);
    }

    function _conflict(bytes32 role, address who, bytes32 a, bytes32 b) private view returns (bool) {
        return role == a && hasRole(b, who) || role == b && hasRole(a, who);
    }

    /// @inheritdoc ICohortPool
    function proposeRecovery(address oldWallet, address newWallet)
        external
        nonReentrant
        syncFailure
        onlyRole(RECOVERY_ADMIN_ROLE)
        returns (uint256 id)
    {
        if (oldWallet == address(0) || oldWallet == newWallet || _live(oldWallet) || _live(newWallet)) {
            revert InvalidRecipient(newWallet);
        }
        _validTarget(newWallet);
        _requireEmpty(newWallet);
        id = ++recoveryCount;
        recoveries[id] = Recovery(oldWallet, newWallet, uint64(block.timestamp + 7 days), 0, _useNonce(oldWallet));
        pending[oldWallet] = id;
        pending[newWallet] = id;
        emit RecoveryProposed(id, oldWallet, newWallet);
    }

    function _requireEmpty(address h) private view {
        Wallet storage w = wallets[h];
        if (w.accepted != 0 || w.minted || w.entitlements != 0 || w.fraction != 0 || w.claimed != 0) {
            revert RecoveryTargetNotEmpty(h);
        }
        for (uint8 i; i < 3; ++i) if (_balance(h, i) != 0) revert RecoveryTargetNotEmpty(h);
    }

    function _proposal(uint256 id) private view returns (Recovery storage r) {
        r = recoveries[id];
        if (r.expires == 0) revert RecoveryNotFound(id);
        if (block.timestamp >= r.expires) revert RecoveryExpired(id);
    }

    function _clearRecovery(uint256 id, Recovery memory r) private {
        delete pending[r.oldWallet];
        delete pending[r.newWallet];
        delete recoveries[id];
    }

    /// @inheritdoc ICohortPool
    function approveRecovery(uint256 id, uint256 deadline, bytes calldata signature)
        external
        nonReentrant
        syncFailure
        onlyRole(RECOVERY_APPROVER_ROLE)
    {
        Recovery storage r = _proposal(id);
        if (r.executable != 0) revert RecoveryNotReady(id);
        if (block.timestamp > deadline) revert SignatureExpired();
        bytes32 digest =
            _hashTypedDataV4(keccak256(abi.encode(RECOVERY_TYPEHASH, r.oldWallet, r.newWallet, r.nonce, deadline)));
        if (!SignatureChecker.isValidSignatureNow(r.newWallet, digest, signature)) revert InvalidSignature();
        r.expires += 23 days; // Approved proposals expire 30 days after creation.
        r.executable = uint64(block.timestamp + 48 hours);
        emit Frozen(r.oldWallet, true);
        emit RecoveryApproved(id, r.executable);
    }

    /// @inheritdoc ICohortPool
    function cancelRecovery(uint256 id) external nonReentrant syncFailure {
        if (!hasRole(GUARDIAN_ROLE, msg.sender)) _checkRole(RECOVERY_ADMIN_ROLE);
        Recovery memory r = _proposal(id);
        _clearRecovery(id, r);
        if (r.executable != 0) emit Frozen(r.oldWallet, false);
        emit RecoveryCancelled(id);
    }

    /// @inheritdoc ICohortPool
    function executeRecovery(uint256 id) external nonReentrant syncFailure {
        Recovery memory r = _proposal(id);
        if (r.executable == 0 || block.timestamp < r.executable) revert RecoveryNotReady(id);
        address from = r.oldWallet;
        address to = r.newWallet;
        _validTarget(to);
        _requireEmpty(to);
        _moveWallet(from, to);
        _clearRecovery(id, r);
        for (uint8 i; i < 3; ++i) {
            uint256 units = _balance(from, i);
            if (units != 0) PoolToken(pool.tokens[i]).recoveryTransfer(from, to, units);
        }
        emit Frozen(from, false);
        emit WalletRecovered(id, from, to);
    }

    function _moveWallet(address from, address to) private updateEntitlement(from) {
        wallets[to] = wallets[from];
        delete wallets[from];
    }
}
