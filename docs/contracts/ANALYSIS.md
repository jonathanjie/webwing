# Static analysis

Slither 0.11.6 completed with 10 medium/high reports (39 contracts, 64 detectors). [Raw output](slither-medium-high.txt). Command: `slither . --filter-paths "node_modules|lib/|mocks|test|script" --exclude-informational --exclude-low`. Slither exits nonzero when it reports findings.

| Detector | Count | Triage |
|---|---:|---|
| reentrancy-balance / reentrancy-no-eth | 1 / 2 | In `claim` and `_claimUpdated`, the intermediate reads, mint and burn target the pool’s immutable class tokens. Mint and burn do not invoke the transfer hook. The public claim holds the reentrancy guard throughout, including settlement and cash payout. |
| incorrect-equality | 4 | `_requireLock` and `stage` check the unset timestamp; `poolInfo` checks the failure enum; `subscribe` compares accepted funds with the cap. None tests a raw cash balance for lifecycle decisions. |
| uninitialized-local | 2 | `burned` and `remainder` are unsigned local accumulators. Solidity initializes them to zero. |
| weak-prng | 1 | `_earned` uses modulo for fixed-point fractional carry, not randomness. |

No actionable defect identified in these reports. This is static analysis, not an audit. For prior review results see [REVIEW.md](REVIEW.md).

## Provenance

| Pattern | Source file and revision | Licence | WebWing adaptation |
|---|---|---|---|
| Subscription and lock-in | Legion-Team/legion-protocol-contracts `src/raise/LegionCapitalRaise.sol` (`314e40a`); OpenZeppelin/openzeppelin-contracts `contracts/crowdsale/distribution/RefundableCrowdsale.sol` (`8378289`, v2.5.1) | MIT | Exact-cap lock-in, cohort tiers and a missed-cap refund. Reference only. |
| Per-account rewards | Synthetix pattern via curvefi/multi-rewards `contracts/MultiRewards.sol` (`99995f9`) | MIT fork | Deposit-funded per-class rates; retain fractional base units instead of discarding them at each checkpoint. |
| Waterfall | goldfinch-eng/mono `packages/protocol-l2/contracts/protocol/core/callable/structs/Waterfall.sol` (`bb25167`) | MIT | Priority allocation only. Four fixed buckets, ceiling-rounded obligations and explicit surplus. |
| Time-limited pause | lidofinance/gate-seals `contracts/GateSeal.vy` (`0409a59`) | MIT | Separate action budgets, cooldown and ratification. |
| Eligibility and recovery signals | [ERC-7943](https://eips.ethereum.org/EIPS/eip-7943), specification | CC0 | Selected view names and event shapes only; not a full implementation. Pool emits wallet freeze state changes; each moved class token emits its own forced transfer. |
| Imported primitives | OpenZeppelin/openzeppelin-contracts, v5.6.1 (`5fd1781`): AccessControl, ReentrancyGuard, SafeERC20, IERC20Metadata, Math, EIP712, SignatureChecker, Nonces, ERC20 and ERC20Permit | MIT | Direct imports. Nonces are consumed on proposal; the existing getter remains available. |

See [PRIOR-ART.md](PRIOR-ART.md) for source links and audit scope. No upstream audit covers this integration.

## Deployment size and exit controls

At 200 optimizer runs the previous pool runtime was 22,955 bytes. One run measured 22,569 bytes before adding the new controls: 2,007 bytes free, below the 2,500-byte target. The profile now uses one run to favor smaller deployment bytecode over repeated-call gas efficiency. Pause budgets and wallet recovery use a linked `PoolControls` library; this adds library deployment cost and delegate-call overhead. Role checks, entitlement movement and asset custody remain in the pool. The resulting pool runtime is 20,799 bytes, leaving 3,777 bytes under EIP-170. The previous Slither report predates this change set.
