# Owner decisions before mainnet

Record each decision with the date, owner and counsel's approval. The defaults below describe v1, not approved offering terms. Resolve differences with the white paper before accepting subscriptions. See [SPEC, Section 10](SPEC.md) and [white paper, Sections 9–14](../whitepaper/WebWing_White_Paper_v0.4.md).

1. **Can investors cancel before the subscription deadline?**
   - Default: No cancellation in v1. If the cap is not reached, investors can claim refunds after the deadline.
   - No cancellation: Investors cannot withdraw if their circumstances change.
   - Allow cancellation before lock-in: Investors can hold space under the cap and withdraw at the last minute. This option needs new code and tests.
2. **Which secondary-market venues and DEX pools can trade the tokens?**
   - Default: None in v1. Transfers go only to eligible wallets. A buyer or a fair price may not be available.
   - Keep wallet-only transfers: Liquidity can be low.
   - Approve venues: A venue can hold cash entitlements that it cannot claim or pass to investors. This option needs a separate design, legal approval and tests.
3. **Is principal owed in USDT or USD?**
   - Default: 1 pool token = 1 USDT of principal owed, plus the applicable return in USDT.
   - Keep USDT principal: A depeg can change the USD value of the claim. The paper currently specifies USD principal.
   - Use USD principal at the executed conversion rate, after disclosed costs: Rate changes and fees can reduce principal or increase the USDT needed for payment. This option needs new accounting and tests.
4. **What is the maximum recovery cost?**
   - Default: 10,500 USDT (3 % of the 350,000 USDT cap). The administrator and authoriser approve costs. Costs take priority over principal in the waterfall.
   - Keep 3 % or set a lower limit: Necessary recovery work can exceed the limit.
   - Increase the limit: Less money can remain for investors. Fix the limit in the deployment parameters and offering terms.
5. **Can the fund make a smaller investment with investor consent?**
   - Default: Not supported in v1. Confirmation needs the full accepted amount to be released. The administrator must fail settlement rather than confirm a smaller investment. The failure waterfall pays principal only.
   - Fail settlement: Investors can wait for recovery of released cash and can lose principal.
   - Allow a smaller investment: Without consent, investors can receive different exposure than agreed. This option needs a consent process, revised allocations, custody checks and new code.
6. **Can holders transfer tokens after maturity?**
   - Default: Transfers remain open to eligible wallets, subject to pause and recovery controls. Cash already accrued stays with the prior holder. Future entitlements follow the token.
   - Keep transfers open: Buyers can misunderstand which amounts remain due.
   - Close transfers at maturity: Holders lose the option to sell unpaid claims. This option needs new code and terms.
7. **Which chain and USDT address will the fund use?**
   - Default: No chain or address selected. The example file has placeholders. The contract requires USDT decimals to be 6.
   - Use a chain with issuer-supported USDT and 6 decimals: Fees, outages, issuer freezes and finality can affect payments.
   - Use another chain that meets the same requirements: Wallet support and liquidity can be lower. Reject tokens with other decimal counts or unverified addresses.
8. **Who checks investor eligibility?**
   - Default: The registry has an eligibility administrator role. No provider or mainnet role address is set.
   - Use the fund administrator: Eligibility errors or staff shortages can delay access.
   - Use an independent regulated provider: Provider outages and incorrect records can block investors. Define expiry, revocation, wallet binding and privacy controls for either option.
9. **Who holds each role?**
   - Default: Mainnet role addresses are placeholders. The paper specifies a 3-of-5 operator Safe and a separate independent authoriser, plus a 2-of-3 guardian Safe and an independent ratifier. Code checks role separation, not Safe thresholds or actual independence.
   - Assign separate parties: Name the operator, authoriser, administrator, guardian, ratifier, recovery administrator, recovery approver and eligibility administrator. Name the governance Safe as timelock proposer and an independent canceller. The timelock holds admin and resolver roles. Record every Safe threshold, signer and replacement procedure. Loss of signers or disagreement can delay action.
   - Share signers or use lower thresholds where code permits: Conflicts of interest and key loss can weaken controls. Do not bypass the required role separation or paper thresholds.
10. **How long is the timelock delay?**
    - Default: 48 hours (172,800 seconds). The mainnet script requires at least 48 hours. The pool is not upgradeable.
    - Keep 48 hours: Reviewers have limited time to detect and cancel harmful role or resolution changes.
    - Use a longer delay: Emergency governance actions can take longer.
11. **When do subscriptions close and settlement end?**
    - Default: The example sets the exclusive subscription deadline to 13 Dec 2026, 16:00 UTC and the latest settlement time to 27 Dec 2026, 16:00 UTC (14 days later). These dates are not final.
    - Keep these dates: A late launch can leave too little time to raise the cap or settle the investment.
    - Set new dates: A longer window can hold investor cash without return for longer. A shorter window can cause settlement failure. The script requires a future deadline and a later settlement time.
12. **What legal route and financial terms apply?**
    - Default: No approved route or final fees. Code uses a 350,000 USDT cap, a 1,000 USDT minimum, 12/15/18 % tier APYs and a 7 % floor APY for a six-month term.
    - Keep the terms if counsel approves: Country minimums, fees and the legal floor conditions can conflict with the code or investor expectations.
    - Change the terms or choose a separate note instead of a closed-ended fund: Changes can require new approvals, a new deployment and tests. Set fees, custody, conversion rules and the reserve before opening.
13. **Can a pause of subscriptions near the deadline cause a missed cap?**
    - Default: Yes. Guardians can pause subscriptions for 72 hours. The deadline does not move. Subscription retains its 90-day lifetime pause budget.
    - Keep this: A pause in the last days can stop the pool from reaching the cap, and every investor then takes a refund.
    - Extend the deadline by the paused time: Investors keep their full subscription window. This needs new code, tests and a disclosed latest possible deadline.


## Owner decisions — 27 Nov 2026

- **Decided: exit pause budgets.** Claim and Refund each get 14 days for the life of the pool, including ratification. The remaining three actions retain 90 days each.
- **Decided: optional sanctions screening by chain.** Configure an immutable oracle or explicitly select zero. Screen subscriptions and token recipients. Oracle failure denies eligibility but never blocks a claim or refund at pool level.
- **Decided: fail by default (27 Nov 2026).** A fully released pool must be confirmed by the end of its confirmation grace or it becomes principal-only. The owner may adjust the 30-day example before deployment (1 second to 90 days); the deployed value cannot change.
