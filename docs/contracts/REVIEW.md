# Security review record

Internal review before the external audit. It does not replace the audit. Reviewer: Fable (final review), 27 Nov 2026, with throwaway proof tests for each defect. Fixes by the contract lane (Astra); every fix re-verified by Fable. Static analysis: [ANALYSIS.md](ANALYSIS.md).

## Findings

| ID | Severity | Title | Status |
|---|---|---|---|
| R-1 | High | A holder could be owed 1 base unit more than the pool holds, so the last claim reverted | Fixed: `owed[2]` and `owed[3]` round up; test `testExactFunding*` |
| R-2 | High | A USDT-blocked recovery-cost recipient stopped every redemption deposit | Fixed: costs are credited and pulled with `withdrawRecoveryCosts()`; test `testBlockedCostRecipient` |
| R-3 | High | A late but fully released settlement made the pool principal-only for good | Fixed: the time limit fails the settlement only when `released < totalAccepted`; test `testFullyReleasedCanConfirmLate` |
| R-4 | Medium | A guardian pause near the deadline can force a missed cap | Owner decision 13 ([OWNER-DECISIONS.md](OWNER-DECISIONS.md)) |
| R-5 | Low | An unapproved recovery proposal blocked transfers to its target for 30 days | Fixed: unapproved proposals expire after 7 days; test `testUnapprovedTargetUnblocksAtSevenDays` |
| R-6 | Low | Rounding dust could not be swept | Fixed: at zero supply the unowed remainder moves to surplus; test `testDustLeavesSellerAccrualReserved` |
| R-7 | Low | The USDT mock sat in the production source tree | Fixed: moved to `contracts/test/mocks` |
| R-8 | Low | Claims did not burn while recovery costs were unfunded | Fixed: only the holder tranches decide the burn; test `testUnfundedCostsDoNotPreventBurn` |
| R-9 | Info | `executeRecovery` wrote state after the token move | Fixed: state first |
| R-10 | Info | Fully released but never confirmed: the pool stays locked in until `failSettlement()` | Monitoring item in [MAINNET-CHECKLIST.md](MAINNET-CHECKLIST.md) |
| L-1 | High (lane bug) | Every incoming USDT transfer reverted with `InvalidConfig` | Fixed during the unit-test round |

Checked and sound: the transfer hook (caller check, class from `msg.sender`, no re-entry path), role pairs in `_grantRole`, the recovery freeze and nonce, lazy minting on the failure path, tranche order. Re-check after the fixes: total entitlement per tranche is at most the funded amount; three probes (single holder exact deposit; mixed tiers with transfers across three part deposits; failure with part release, late deposit and `resolve()`) ended with the pool balance equal to the accounted surplus (1–2 base units).

## Dapp review (live mode)

Fixed: indicative price interpolated from the on-chain factor; "Awaiting payment" before the first deposit and no floor status inferred from ratios; incremental, chunked event scanning; a settlement-failed state; bigint money end to end; error cleared after refresh; wallet chooser; frozen-wallet notice; shared card components; plain-words revert decoding; accepted position before minting; own transactions show in Activity at once.

## Verdict

Ready for an external audit and a public testnet rehearsal. Not ready for mainnet until the owner decisions, the audit and the items in [MAINNET-CHECKLIST.md](MAINNET-CHECKLIST.md) are done.
