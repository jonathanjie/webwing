# WebWing contracts and live dapp: build spec

Overview diagram: [contracts-at-a-glance.svg](contracts-at-a-glance.svg).

Status: v1 for build (27 Nov 2026). Source of rules: white paper v0.4, Sections 6, 12, 13 and 14 (`docs/whitepaper/WebWing_White_Paper_v0.4.md`). Where this spec and the paper differ, the paper wins; report the difference.

## 0. Goal and what "mainnet ready" means here

Contracts, tests, deploy scripts and a live dapp that are ready for an external audit and a public testnet rehearsal. Mainnet launch still needs (owner and counsel, not code): chain choice, the USDT address, Safe and timelock addresses, an audit with resolved findings, legal approvals, the administrator's acceptance. `docs/contracts/MAINNET-CHECKLIST.md` lists them. No lane deploys to any public network.

## 1. Toolchain and layout

- Foundry (forge, anvil, cast), Solidity `0.8.28`, optimizer on, `via_ir = false`. OpenZeppelin Contracts `5.6.1` from npm (`node_modules/@openzeppelin/contracts`).
- `foundry.toml` at repo root: `src = "contracts/src"`, `test = "contracts/test"`, `script = "contracts/script"`, `out = "contracts/out"`, `cache_path = "contracts/cache"`, `libs = ["node_modules"]`, remapping `@openzeppelin/=node_modules/@openzeppelin/`. Fuzz runs 1,000; invariant runs 256, depth 64.
- Frontend chain access: `viem` (exact version pinned in package.json). Injected wallets via EIP-6963 discovery with `window.ethereum` fallback.

```
contracts/
  src/
    interfaces/IEligibilityRegistry.sol  ICohortPool.sol  IPoolToken.sol
    EligibilityRegistry.sol
    PoolToken.sol
    CohortPool.sol
    libraries/Waterfall.sol            (optional: pure maths helpers)
  test/
    mocks/MockUSDT.sol                 USDT-like: 6 decimals, transfer/transferFrom return NOTHING, blocklist, approve-to-nonzero requires zero first
    mocks/FeeOnTransferToken.sol       for the balance-delta check
    unit/*.t.sol                       acceptance tests (Section 7)
    invariant/*.t.sol                  handlers + invariants (Section 7)
  script/
    Deploy.s.sol                       reads deploy/params/<network>.json, writes deployments/<chainId>.json
    Devnet.s.sol                       local anvil: deploys MockUSDT + everything, funds and allowlists anvil accounts
deploy/params/devnet.json  deploy/params/example-mainnet.json
deployments/<chainId>.json            { chainId, blockNumber, usdt, registry, pool, tokens: {Kite, Glider, Flyer}, roles }
```

## 2. Units and constants

- USDT base unit = 1e-6 USDT. All amounts are integer base units.
- Pool tokens: ERC-20, 6 decimals. **1 token base unit per accepted USDT base unit.** Indicative price 1.00 at the value date.
- Factors are WAD (1e18) fixed point, set in the constructor, immutable:

| Name | Value (WAD) | Source |
|---|---|---|
| Kite factor | 1058300524425836236 | 1.12 ^ 0.5 |
| Glider factor | 1072380529476360830 | 1.15 ^ 0.5 |
| Flyer factor | 1086278049120021572 | 1.18 ^ 0.5 |
| Floor factor | 1034408043278860046 | 1.07 ^ 0.5 |

  Values are floor(sqrt(x) × 1e18), checked with 60-digit decimals. Constructor checks: `WAD < floor < Kite < Glider < Flyer`.
- Cohort 1 params: cap 350,000e6; minimum 1,000e6; tier floors [1,000e6, 25,000e6, 100,000e6]; deadline 13 Dec 2026 16:00 UTC; latest settlement time = deadline + 14 days; max recovery costs 10,500e6 (3 % of cap).

## 3. Contracts

### 3.1 EligibilityRegistry

- `setEligibility(address wallet, uint64 expiry, bytes32 ref)` and `setEligibilityBatch(...)`: `ELIGIBILITY_ROLE`. `revoke(address)`. `ref` is a hash reference to the offchain KYC record, never personal data.
- `isEligible(address) view returns (bool)`: `expiry > block.timestamp`.
- `setVenue(address venue, bool allowed)`: `ELIGIBILITY_ROLE`; venues (DEX pools, escrow contracts of approved secondary markets) count as eligible recipients.
- Events: `EligibilitySet(wallet, expiry, ref)`, `VenueSet(venue, allowed)`.

### 3.2 PoolToken (three deployments: Kite, Glider, Flyer)

- OZ `ERC20` + `ERC20Permit`. Name "WebWing SkyWeb Cohort 1 Kite", symbol "WWSW1-KITE" (and GLIDER, FLYER). `decimals() = 6`.
- `mint(to, amount)` and `burn(from, amount)`: only the pool (immutable `pool`). `recoveryTransfer(from, to, amount)`: only the pool.
- `_update` override: for a holder-to-holder transfer (from ≠ 0, to ≠ 0, not a pool call) it calls `pool.beforeTokenTransfer(from, to, amount)` before balances change. The pool reverts if transfers are paused or `to` is not eligible, and settles redemption accruals for both wallets.

### 3.3 CohortPool

Holds escrow, runs the lifecycle, the waterfall and claims. **Not upgradeable** (stronger than the paper's timelocked-upgrade rule: no upgrade can change an issued holding). Each cohort is a new deployment.

**Stages** (`stage() view returns (Stage)`; some are computed from time):

```solidity
enum Stage { Subscribing, Missed, LockedIn, SettlementFailed, Active, Redemption, Resolved }
```

| Stage | Condition |
|---|---|
| Subscribing | now < deadline and totalAccepted < cap |
| Missed | now ≥ deadline and totalAccepted < cap (never locked in) |
| LockedIn | totalAccepted == cap, settlement not confirmed, not failed, now ≤ latestSettlementTime |
| SettlementFailed | `failSettlement()` called, or LockedIn and now > latestSettlementTime |
| Active | settlement confirmed, now < maturity |
| Redemption | settlement confirmed, now ≥ maturity, not resolved |
| Resolved | `resolve()` called (final) |

**Subscribing**

- `subscribe(uint256 amount, bool allowPartial) returns (uint256 accepted)`. Requires stage Subscribing, subscribe not paused, `isEligible(msg.sender)`.
  - Room = cap − totalAccepted. If amount > room: revert unless `allowPartial`, then accept room.
  - A wallet with accepted == 0 must reach `minimum` with this subscription. A wallet that already meets the minimum may take any amount up to room (this lets the last wallet fill the cap exactly).
  - Pull with SafeERC20 `safeTransferFrom`; accepted = actual balance increase (balance delta). If the delta ≠ the requested accepted amount, revert (no fee-on-transfer tokens).
  - When totalAccepted reaches cap: record `lockedInAt`, emit `LockedIn`.
- `cancel()`: stage Subscribing; returns the wallet's whole accepted balance; reduces totalAccepted. (Rejected, cancelled and refunded amounts do not count toward the cap.)
- `refund()`: stage Missed; returns the wallet's accepted balance. No eligibility check, no role, not blocked by eligibility expiry. Can be paused only via the pause rules in 3.4.
- `tierOf(uint256 amount) pure returns (uint8 cls)`: 0 Kite, 1 Glider, 2 Flyer; reverts below minimum. Integer comparison with the floors.

**Lock-in and minting**

- `mintTokens(address[] holders)`: anyone, any stage after LockedIn except Missed. For each holder with accepted > 0 and not yet minted: mint `accepted` tokens of `tierOf(accepted)`. Idempotent. The operator batch-mints right after lock-in; `claimTokens()` = mint for msg.sender.

**Settlement** (three-of-five operators + independent authoriser; on chain these are two roles held by two different Safes)

- `proposeRelease(uint256 amount) returns (uint256 id)`: `OPERATOR_ROLE`, stage LockedIn.
- `approveRelease(uint256 id)`: `AUTHORISER_ROLE`.
- `executeRelease(uint256 id)`: `OPERATOR_ROLE`, approved, stage LockedIn, release not paused. Sends to the immutable `settlementRecipient`. Sum released ≤ totalAccepted.
- `confirmSettlement(uint64 valueDate, uint64 maturity)`: `ADMINISTRATOR_ROLE`, stage LockedIn, all accepted holders minted (`totalMinted == totalAccepted`), `maturity − valueDate` within [181 days, 184 days], `valueDate ≥ lockedInAt`. Sets both once. Unreleased escrow stays in the pool as `carriedFunds` and joins the first redemption deposit.
- `failSettlement()`: `ADMINISTRATOR_ROLE`, stage LockedIn. Also automatic after latestSettlementTime. Freezes `failureRatio = remainingEscrow × WAD / totalTokenSupply` (supply of all classes, counting unminted accepted amounts as supply).
- `refundUncommitted()`: stage SettlementFailed. Mints first if needed, burns all the caller's tokens of every class, pays `tokens × failureRatio / WAD` (round down). Claims for released cash are pursued offchain by the administrator (paper Section 13); a later onchain recovery is out of scope for v1 and listed as an open item.

**Redemption: waterfall with per-token entitlement** (paper Section 6)

Owed amounts, fixed at maturity from minted supply `S_c` per class (no mint or burn happens between confirmation and maturity):

- Tranche 0, recovery costs: `approvedCosts` (≤ maxRecoveryCosts), paid to `costRecipient`.
- Tranche 1, principal: `Σ S_c`.
- Tranche 2, floor return: `Σ S_c × (floor − WAD) / WAD`.
- Tranche 3, return above the floor: `Σ S_c × (factor_c − floor) / WAD`.

Each tranche t ≥ 1 has a funded ratio `r_t` in WAD, from 0 to WAD. A deposit fills tranche 0, then raises r1 to WAD, then r2, then r3. Leftover above full payment stays as `surplus` (accounted, not owned by the operator; swept only to the administrator's reconciliation address after `resolve()` and when total token supply is 0).

`entitlementPerToken(cls) = r1 + r2 × (floor − WAD)/WAD + r3 × (factor_c − floor)/WAD` (WAD per token base unit).

Holder accounting (dividend-checkpoint pattern): `accrued[holder]` and `paidPerToken[holder][cls]`. Settling a holder adds `balance_c × (entitlementPerToken(c) − paidPerToken[holder][c]) / WAD` to accrued and moves the checkpoint. Settle both wallets before any transfer (via the token hook) and before claim and recovery.

- `depositRedemption(uint256 amount)`: anyone; stage Redemption; balance-delta check; allocates through the tranches; the first call also allocates `carriedFunds`. Emits ratios.
- `approveRecoveryCosts(uint256 amount, address recipient)`: `ADMINISTRATOR_ROLE` proposes, `AUTHORISER_ROLE` confirms (two calls, two roles); stage Redemption; total ≤ maxRecoveryCosts; applies only to deposits after confirmation.
- `claim() returns (uint256 paid)`: stage Redemption or Resolved; settles; pays accrued with `safeTransfer` and a balance-delta check; if every tranche is full (r3 == WAD) or the stage is Resolved, burns all the caller's tokens. **No eligibility check** (claims stay open when eligibility expires). A failed transfer reverts only that caller's claim. Claiming early or late gives the same total.
- `claimable(address) view returns (uint256)`.
- `resolve()`: `ADMINISTRATOR_ROLE` through the 48-hour timelock (role held by the timelock); stage Redemption. After it, claims pay what is entitled and burn the tokens. Deposits are still accepted until total supply is 0, so late recoveries still reach holders.
- Rounding: always down, per holder. `Σ claims ≤ Σ deposits` is an invariant.

### 3.4 Control

- Roles (OZ `AccessControl`): `DEFAULT_ADMIN_ROLE` (48-hour `TimelockController`; proposer = governance Safe; canceller = independent canceller), `OPERATOR_ROLE`, `AUTHORISER_ROLE`, `ADMINISTRATOR_ROLE`, `GUARDIAN_ROLE`, `RATIFIER_ROLE`, `RECOVERY_ADMIN_ROLE`, `RECOVERY_APPROVER_ROLE`, `ELIGIBILITY_ROLE` (registry). The constructor rejects one address holding both roles of a pair (operator/authoriser, administrator/authoriser, recovery admin/approver, guardian/ratifier).
- **Pause per action**: `enum Action { Subscribe, Release, Transfer, Claim, Refund }`. `pause(Action)`: `GUARDIAN_ROLE` (two-of-three Safe); sets `pausedUntil[a] = now + 72 hours`. `ratifyPause(Action, uint64 until)`: `RATIFIER_ROLE`, extends to at most 30 days per call. `unpause(Action)`: guardian or ratifier. A pause expires by itself.
- **No role can**: exceed the cap, mint without accepted USDT, send escrow anywhere except `settlementRecipient` or back to its subscriber, change factors, tiers, maturity or a holder's class, or move a holder's tokens except by wallet recovery.
- **Wallet recovery**: `proposeRecovery(old, new)`: `RECOVERY_ADMIN_ROLE`. `approveRecovery(id, bytes newWalletSig)`: `RECOVERY_APPROVER_ROLE`; `newWalletSig` is an EIP-712 signature by `new` over `(old, new, nonce, pool, chainId)`; executes after a 48-hour delay via `executeRecovery(id)` (anyone). Moves the accepted balance, minted flag, tokens of every class (`recoveryTransfer`), accrued and checkpoints. `new` must hold nothing in this pool. Old wallet keeps nothing. Class and amounts never change.
- Reentrancy: `ReentrancyGuard` on every state-changing external function. Checks-effects-interactions everywhere.
- Only the immutable USDT address is accepted.
- Custom errors, not revert strings. NatSpec on every external function.

### 3.5 Events (the dapp's Activity reads these)

`Subscribed(holder, amount, holderTotal, poolTotal)`, `Cancelled(holder, amount)`, `Refunded(holder, amount)`, `LockedIn(timestamp)`, `TokensMinted(holder, cls, amount)`, `ReleaseProposed(id, amount)`, `ReleaseApproved(id)`, `ReleaseExecuted(id, amount, recipient)`, `SettlementConfirmed(valueDate, maturity)`, `SettlementFailedAt(remaining, ratio)`, `UncommittedRefunded(holder, tokensBurned, amount)`, `RedemptionDeposited(from, amount, toCosts, r1, r2, r3)`, `RecoveryCostsApproved(amount, recipient)`, `Claimed(holder, amount, tokensBurned)`, `Paused(action, until)`, `Unpaused(action)`, `RecoveryProposed(id, old, new)`, `WalletRecovered(old, new)`, `Resolved(timestamp)`. Index `holder`.

## 4. Dapp: live mode

- `site/src/app/store.ts` becomes a facade over a `PoolSource` interface. `demo` source = today's behaviour (default). `chain` source = viem reads/writes. Selected by `VITE_WEBWING_NETWORK` (`demo` | `devnet` | a chain id with a deployments file). The views keep calling the same store functions; add async action results and pending/error state.
- Stage mapping: Subscribing→subscribing, Missed→missed, LockedIn and SettlementFailed→locked (with a settlement-failed card), Active→term, Redemption→matured (full) or blackswan-style "payment" card showing the actual funded ratios, Resolved→matured.
- Wallet: EIP-6963 discovery, connect, account and chain change events, wrong-network prompt (`wallet_switchEthereumChain`). Show "Not eligible" when the registry says so, with no subscribe button.
- Subscribe flow: read allowance; USDT needs `approve(0)` before a new non-zero approve when allowance ≠ 0; approve exact amount; then `subscribe(amount, allowPartial)`; show each step and the tx hash; decode custom errors into plain words.
- Activity: `getLogs` for the wallet's indexed events from `deployments.blockNumber`.
- The demo stage bar shows only in demo mode. The "Demo data" chip shows only in demo mode; live mode shows the network name.

## 5. Local devnet and end-to-end tests

- `npm run devnet`: starts anvil (chain id 31337), runs `Devnet.s.sol` (MockUSDT, registry, tokens, pool with short test dates, roles to anvil accounts 1–8, allowlists accounts 9–12, mints them 500,000 USDT), writes `deployments/31337.json`.
- E2E (`npm run test:e2e`): Playwright with an injected EIP-1193 provider (`e2e/provider.ts`) that forwards to anvil and signs with anvil's unlocked accounts (`eth_sendTransaction`). Time travel with `evm_increaseTime` + `evm_mine`. Scenarios: subscribe through approve; fill the cap with several accounts; lock-in and batch mint; release, confirm; maturity; full deposit and claim; shortfall deposit (floor only) and claim; missed cap and refund; transfer between eligible wallets and rejection to an ineligible one; wrong network prompt.

## 6. Owner rules for any copy

Never "guarantee(d)"; no "Preview"/"Proposed"; no bond details; the confidential copy rules in `private/` (local only); floor sentence verbatim: "In the event of a black swan, the fund will pay out a 7 % APY payout." Plain, short sentences (ASD-STE100).

## 7. Tests required (paper Section 13 "Assurance")

Unit: amounts at each tier threshold (999.999999, 1,000, 24,999.999999, 25,000, 99,999.999999, 100,000); minimum for new vs existing wallets; exact fill of the cap; cap race (two subscribers, second gets partial only with consent); cancel; deadline miss and refund without roles; refund after eligibility expiry; batch mint idempotence; release needs both roles and only goes to the recipient; confirm requires all minted and the maturity window; settlement failure (manual and by time) and pro-rata refund; transfers to eligible / ineligible / venue; transfer pause expiry; full redemption for mixed tiers; part payments (principal only, principal + part floor, floor full + part excess) with mixed tiers and transfers between deposits; claim early vs late equality; recovery costs cap and two-role rule; failed USDT transfer to a blocked holder does not block others; no-return-value USDT; fee-on-transfer rejected; wallet recovery with signature, delay and replay rejection; role separation in the constructor; resolve via timelock only; surplus sweep rules; reentrancy attempt via a malicious token is not possible (only USDT accepted) but test the guard with a hook token in a separate harness.

Invariant: totalAccepted ≤ cap; Σ token supply == totalAccepted after minting until claims/refunds burn; Σ paid to holders + costs + surplus ≤ Σ deposits + carried funds; per holder claimed ≤ owed; entitlement per token never decreases; pool USDT balance ≥ Σ accrued-unclaimed after settle; tranche order (r2 > 0 ⇒ r1 == WAD; r3 > 0 ⇒ r2 == WAD).

## 8. Lanes (file ownership)

| Lane | Worker | Owns | Depends on |
|---|---|---|---|
| A. Core contracts + unit tests | Sol | foundry.toml, contracts/src/**, contracts/test/mocks/**, contracts/test/unit/** | spec |
| B. Deploy and devnet | Astra | contracts/script/**, deploy/**, deployments/ (generated), scripts/devnet.mjs | lane A interfaces |
| C. Dapp chain source | Sol | site/src/app/chain/**, site/src/app/store.ts, small view changes for async state | lane A ABI |
| D. E2E harness and scenarios | Astra | e2e/**, playwright config, scripts/e2e.mjs | B, C |
| E. Invariant + fuzz tests, static analysis | Astra | contracts/test/invariant/**, contracts/test/fuzz/**, docs/contracts/ANALYSIS.md | A |
| F. Security review + mainnet checklist | Astra (adversarial), Fable (final) | docs/contracts/REVIEW.md, docs/contracts/MAINNET-CHECKLIST.md | A–E |

The lead (orchestrator) owns package.json, this spec, docs/dapp/PLAN.md and merges.

## 9. Resume point

- [x] Spec advice applied (Fable) — Section 10, frozen interfaces in contracts/src/interfaces
- [x] A (Astra wrote CohortPool after Sol stalled; Sol wrote the token, registry and first tests)  - [x] B  - [x] C  - [x] D (9 e2e scenarios)  - [x] E (fuzz + invariants)  - [x] F (Fable review: 3 high + 4 low defects fixed and re-verified; see REVIEW.md)
- [x] `forge test` green (67), `npm run build` green, `npm run test:e2e` green (9) — 27 Nov 2026

## 10. Decisions after Fable's security advice (27 Nov 2026). This section overrides Sections 1–9.

The frozen interfaces in `contracts/src/interfaces/*.sol` are the source of truth for every signature, event, error, enum and struct. Read them before Section 3.

1. **No cancel in v1.** Removes cap griefing (hold room, cancel at the deadline). Owner decision pending (`docs/contracts/OWNER-DECISIONS.md`).
2. **No venues in v1.** A DEX pool holding tokens at a deposit would accrue cash it cannot claim. Recipients must be eligible wallets. Secondary venues come with their own design.
3. **Pause limits.** 72 hours per guardian pause; a guardian cannot pause the same action again until 7 days after an unratified pause ended; a ratifier extends at most 30 days from now per call; Claim and Refund at most 14 days paused each in total; other actions at most 90 days each.
4. **Role pairs enforced for life** in `_grantRole`: operator/authoriser, administrator/authoriser, guardian/ratifier, recoveryAdmin/recoveryApprover. `RESOLVER_ROLE` is separate and held by the timelock; `ADMINISTRATOR_ROLE` is not the timelock.
5. **Wallet recovery:** while a proposal is pending, transfers to the new wallet are blocked; approval freezes the old wallet (no transfer, claim, refund or subscribe); guardian or recovery admin can cancel; proposals expire after 30 days; signature by the new wallet via OZ `SignatureChecker` (EOA or ERC-1271), EIP-712 domain "WebWing CohortPool" version "1", with a deadline and a per-wallet nonce.
6. **Resolve closes deposits.** Anyone may call `sweepSurplus()` after resolution or with zero outstanding token supply. It sends only accounted surplus to the reconciliation address.
7. **USDT:** constructor requires `decimals() == 6`. Incoming transfers (subscribe) require the exact amount received (fee-on-transfer rejected); `depositRedemption` credits what was received and never reverts on a fee. Outgoing transfers (refund, claim, release, sweep) have **no** balance-delta check.
8. **Internal counters only**, never `balanceOf(this)`, for escrow, released, funded and surplus. Donations are ignored.
9. **Dates:** `lockedInAt ≤ valueDate ≤ latestSettlementTime`; `maturity − valueDate ∈ [181, 184] days`.
10. **Confirm requires `released == totalAccepted`.** A smaller investment needs investor consent, which v1 does not support: the administrator fails the settlement instead.
11. **Settlement failure = principal-only waterfall.** On failure, `owed[1] = totalAccepted`, `owed[2] = owed[3] = 0`, unreleased escrow is credited to tranche 1, later recoveries arrive through `depositRedemption`. Tokens burn only when principal is fully paid or after `resolve()`. Holders not yet minted are minted lazily on claim. No `failureRatio`, no `refundUncommitted`.
12. **Hook:** `beforeTokenTransfer` accepts calls only from the three pool tokens, takes the class from `msg.sender`, and rejects `to` = pool or any pool token.
13. **Funded amounts are integers** (`funded[t]`, base units). Ratios are derived with `Math.mulDiv`, rounded down. Entitlement per token (WAD per base unit) for class c: `funded1·WAD/owed1 + funded2·(floor−WAD)/owed2 + funded3·(factor_c−floor)/owed3`, each term skipped when owed is 0, computed with `mulDiv` so it never exceeds the full amount.
14. **The pool constructor deploys the three tokens.** Check the 24 KB size limit (`forge build --sizes`); split helpers into a library if needed.
15. **1 token = 1 USDT owed (stated assumption).** The paper records USD principal at the executed rate and converts at payment; v1 keeps the claim in USDT. Owner decision pending.
16. **maxRecoveryCosts (3 % of cap) needs owner approval.** Kept as a constructor parameter.
17. **Transfers stay open after maturity** (the paper: sell at any time), so the checkpoint design stays.
18. The adversarial review (lane F) goes to Astra; Fable gives the final review.

### Owner changes — 27 Nov 2026 (override earlier rules)

- Claim and Refund each have a 14-day lifetime pause budget, including ratifications. Subscribe, Transfer and Release each retain 90 days. Cooldowns and the 72-hour guardian window are unchanged.
- Anyone may call `sweepSurplus` after resolution or when all three outstanding token supplies are zero. Only accounted surplus is sent, always to the immutable reconciliation address. Unminted claims, accrued seller claims, donations and unpaid costs are not surplus.
- Recovery-cost proposals expire at proposal time plus seven days. After an **approved** wallet recovery expires or is cancelled, the old wallet cannot be frozen again for 30 days from expiry or cancellation, respectively. Proposing does not freeze a wallet.
- A chain may specify an immutable Chainalysis-shaped `sanctionsList`. Zero disables it. Eligibility requires valid KYC and a negative sanctions response. Oracle failure denies eligibility. Subscription and receipt of tokens require eligibility; claims and refunds do not consult the registry or oracle.
- Exit liveness applies to a *presently payable* refund or claim; it does not create a right to withdraw during subscription, lock-in or the active term. A fully released, unconfirmed pool stays LockedIn through `latestSettlementTime + confirmationGrace` (inclusive), then defaults to SettlementFailed. An incompletely released pool still fails immediately after `latestSettlementTime`. The value-date bounds do not move. `confirmationGrace` is immutable, between 1 second and 90 days; the mainnet example uses 30 days and devnet uses one day. Anyone may call `recordFailure()` to persist the failure and emit `SettlementFailedAt` once. Only unreleased cash initially funds principal; later recoveries pay principal, then surplus.

### Shared file schemas (fixed now)

`deploy/params/<network>.json`:
```json
{
  "network": "devnet",
  "usdt": "0x… or \"mock\"", "sanctionsList": "0x… or \"mock\"",
  "cap": "350000000000", "minimum": "1000000000",
  "tierFloors": ["1000000000", "25000000000", "100000000000"],
  "factors": ["1058300524425836236", "1072380529476360830", "1086278049120021572"],
  "floorFactor": "1034408043278860046",
  "deadline": 1797177600, "latestSettlementTime": 1798387200, "confirmationGrace": 2592000,
  "maxRecoveryCosts": "10500000000",
  "settlementRecipient": "0x…", "reconciliationAddress": "0x…",
  "tokenNamePrefix": "WebWing SkyWeb Cohort 1", "tokenSymbolPrefix": "WWSW1",
  "timelockDelay": 172800,
  "roles": { "timelockProposers": ["0x…"], "timelockCancellers": ["0x…"], "operator": "0x…", "authoriser": "0x…", "administrator": "0x…", "guardian": "0x…", "ratifier": "0x…", "recoveryAdmin": "0x…", "recoveryApprover": "0x…", "eligibilityAdmin": "0x…" }
}
```
For devnet, `deadline`/`latestSettlementTime` may be `"+3600"` style offsets from deploy time.

`deployments/<chainId>.json` (written by the scripts, read by the dapp and e2e):
```json
{ "chainId": 31337, "network": "devnet", "blockNumber": 1, "usdt": "0x…", "registry": "0x…", "sanctionsList": "0x…", "pool": "0x…", "timelock": "0x…",
  "tokens": { "Kite": "0x…", "Glider": "0x…", "Flyer": "0x…" },
  "roles": { "operator": "0x…", "authoriser": "0x…", "administrator": "0x…", "guardian": "0x…", "ratifier": "0x…", "recoveryAdmin": "0x…", "recoveryApprover": "0x…", "eligibilityAdmin": "0x…" },
  "eligible": ["0x…"] }
```

ABI for the dapp: `site/src/app/chain/abi.ts`, generated from `contracts/out/{CohortPool,PoolToken,EligibilityRegistry}.sol/*.json` by `scripts/gen-abi.mjs` (lane C owns both), exported `as const` for viem types. Until lane A lands, lane C generates from the interfaces (`ICohortPool`, `IPoolToken`, `IEligibilityRegistry`); the frozen interfaces guarantee the same ABI.

Devnet roles (anvil default accounts): 0 deployer, 1 operator, 2 authoriser, 3 administrator, 4 guardian, 5 ratifier, 6 recoveryAdmin, 7 recoveryApprover, 8 eligibilityAdmin + timelock proposer/canceller and resolver via timelock with delay 60 s on devnet. Accounts 9–12 eligible investors, 500,000 USDT each. Account 13 not eligible. settlementRecipient = account 14, reconciliationAddress = account 15.
