- Incoming USDT: `_receiveCash` always reverted with `InvalidConfig`; it now uses `SafeERC20.safeTransferFrom` and measures only that transfer’s balance increase. Subscriptions require exact receipt; redemption deposits credit the net receipt. Donations do not enter the pool counters.

## Final review fixes

Verification: `forge test` passed all 65 tests across 15 suites (none skipped). `forge build --sizes` reported a 21,713-byte `CohortPool` runtime, 2,863 bytes below the deployment limit.

- Full-rate claims could exceed the sum of rounded-down tranche requirements. Tranches 2 and 3 now round aggregate funding requirements up; individual entitlements still round down.
- A blocked recovery-cost recipient could halt deposits. Deposits now credit each recipient separately; `withdrawRecoveryCosts()` pays only the caller’s credit.
- Fully released escrow could time out before confirmation. Only incompletely released escrow now fails automatically; the original value-date and maturity limits still apply.
- Unapproved recovery proposals reserved the target for 30 days. They now expire after 7 days; approved proposals retain the 30-day deadline from creation.
- Final rounding dust could not be swept. The last burn now moves only unowed holder funding to surplus, excluding seller accruals, unminted positions, and cost credits.
- Unfunded recovery costs delayed burns for fully funded holders. Only holder tranches now control the full-payment burn.
- The devnet cash mock lived in production sources. It now lives in `contracts/test/mocks/` and consumers import it there.
- Recovery moved tokens before updating the wallet records. The pool now settles and moves the wallet records and clears the proposal before transferring tokens.
