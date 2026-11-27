---
title: WebWing White Paper
version: "0.4"
date: 26 November 2026
status: Draft for review
---

# WebWing White Paper

**Onchain access to project finance and private credit, starting with the SkyWeb Bond Pool**

Version 0.4 · 26 November 2026 · Draft for review

> **Important notice.** This draft is not an offer to buy any security, fund interest or token. No regulator has approved the fund, pool tokens or bonds in it. All rates are targets, not guarantees. You can lose some or all of your money. Read the full notice in Appendix B. Version 0.3 is withdrawn.

---

## Summary

WebWing is building a marketplace where RWA and Web3 projects list pools and raise funds from anyone, onchain. Eligible investors subscribe in USDT. WebWing operates the software for subscriptions, escrow, records and reporting.

The first pool is a private credit pool: the **SkyWeb Bond Pool, Cohort 1**. Investors hold pool tokens in a SkyWeb fund class. SkyWeb and WebWing are developed by the same team. Principal and return fall due in one payment at month six. If payment is late or short, the unpaid claim stays open. The term does not extend.

| Term | First pool |
|---|---|
| Target raise and cap | 350,000 USDT |
| Minimum subscription | 1,000 USDT, or more where the law of your country requires it |
| Term | 6 months, fixed. No extension and no early redemption, but you can sell your pool tokens on the open market at any time. |
| Pool tokens | Minted when the pool locks in, in three classes: Kite, Glider and Flyer. Transferable; each token keeps its class rate. |
| Target return | 12–18 % APY, by tier (5.83–8.63 % over six months) |
| Tiers | Kite 12 % · Glider 15 % · Flyer 18 %, set by the USDT that one wallet subscribes |
| Floor | In the event of a black swan, the fund will pay out a 7 % APY payout (3.44 % over six months). |
| Payment | One payment due at month six: principal and return |
| Settlement | USDT. The fund obligation is in USD. |
| Fees | Not final. All figures are before fees. |
| Asset | EGX Bonds, issued by EGX Bond LLC, held by the Cayman Islands fund |
| If the pool does not close | Claim your USDT from escrow. |
| If settlement fails after close | Cash still in escrow is refundable. Cash already released follows the recovery rule (Section 13). |
| Status | Design draft. The legal route, the floor terms and the fees are not final. |

**What this pool is not**

- It is not a deposit, and it is not insured.
- The floor is not a guarantee.
- The pool tokens are not backed by USDT.
- WebWing does not owe the return. The fund owes it to you.

**Read Section 7, Key risks, before you rely on any figure in this paper.**

---

# Part A: The offer

## 1. The platform

WebWing gives eligible investors access to project finance and private credit onchain, with these controls:

- A Cayman Islands fund holds the assets.
- An administrator and a custodian, named in the offering documents, check the assets and keep the register.
- Escrow holds subscriptions until the pool is funded.
- The administrator reconciles the legal register with the onchain pool tokens.

Each pool is listed by its own manager, with its own vehicle, terms and parties. The first pool is SkyWeb's. SkyWeb and WebWing are developed by the same team, so the first pool is a related-party listing (Section 3).

The legal route is not final. No subscriptions open until counsel confirms the route and the required registrations and approvals are in place. The WebWing platform does not hold the assets or owe the investor claim.

## 2. Calendar

**Illustrative calendar.** Day 0: subscriptions open. Before day 45: the pool locks in when accepted subscriptions reach 350,000 USDT, and pool tokens are minted. About day 53: investment value date. Six calendar months later: maturity. The opening time, the closing deadline (exclusive) and the latest settlement time are published in UTC before opening. The terms series fixes the dates.

## 3. Who owes what

**EGX Bond LLC owes the bond payments to the fund. The fund owes investors their redemption payments. WebWing owes neither payment.**

![Figure 1. Who owes what](figures/flow.svg)

| Party | Role |
|---|---|
| EGX Bond LLC | Issues the EGX Bonds |
| SkyWeb program and Cayman Islands fund | The SkyWeb program manages the fund. The fund holds the EGX Bonds and owes investors their redemption amounts under the fund documents. |
| WebWing | Platform and software operator |
| Fund administrator | Keeps the investor register, calculates redemption amounts and reconciles assets |
| Custodian | Confirms custody and title of the EGX Bonds |
| Distributor and payment provider | Approve the investor route. Convert and transfer USDT and USD. |

**Related parties.** SkyWeb and WebWing are developed by the same team. Before any subscription, the offering documents state:

- any relationship among EGX Bond LLC, the SkyWeb program, the fund and WebWing
- any common owners, directors or officers among them
- all fees and other benefits that each of them receives from the pool
- any sponsor contribution. It buys no pool tokens and does not count toward the target or any tier.

Independent decision-makers approve related-party terms (Section 14).

## 4. Return tiers

**A larger subscription gets a higher target return: 12 %, 15 % or 18 % APY.**

*T* is the total USDT accepted from one wallet by lock-in.

| Tier | Wallet subscription *T* | Target APY | Return over six months |
|---|---|---|---|
| Kite | 1,000 ≤ *T* < 25,000 USDT | 12 % | 5.83 % |
| Glider | 25,000 ≤ *T* < 100,000 USDT | 15 % | 7.24 % |
| Flyer | 100,000 ≤ *T* ≤ 350,000 USDT | 18 % | 8.63 % |

**Rules**

1. **Lock-in fixes the class.** All accepted USDT counts, including top-ups. Cancelled, refunded and rejected amounts do not count. A conversion shortfall (Section 12) does not change the tier. If a partial bond purchase reduces accepted subscriptions (Section 13), the administrator recalculates the affected tiers before issue, with investor consent.
2. **The tier applies to the whole holding.** There is no blended rate.
3. **One wallet, one investor.** Each wallet is bound to one verified investor. The administrator checks beneficial ownership and source of funds. A wallet cannot hold money for other people, and Cohort 1 accepts no nominee wallets.
4. **The class follows the token.** Pool tokens are minted at lock-in in the class the wallet reached. Holders can transfer or sell them on secondary markets, and holders are encouraged to. The buyer receives the class rate: a Flyer token pays 18 % APY to whoever holds it at month six.
5. **The floor is the same for every tier.**

**Indicative price.** The pool page shows an indicative price for each class: 1.00 USD per token at the investment value date, growing at the class APY, so price = (1 + class APY)^(months since the value date / 12), with part of a month counted by day. At month three this is about 1.0287 for Kite, 1.0356 for Glider and 1.0422 for Flyer. The secondary market sets its own price, which can be higher or lower.

Each token class is intended to be a separate fund class or sub-class. Counsel confirms this before the offering documents are issued.

**How rates are shown.** Six months of 18 % APY is 8.63 %, not 9 % (Appendix A). Payments use the full-precision factor.

**Worked examples.** Illustrative targets, not guaranteed. They assume 1 USDT = 1 USD in and out, no fees and full payment.

| Subscription | Tier | Target payment at month six | Floor at 7 % APY |
|---|---|---|---|
| 1,000 USDT | Kite | 1,058.30 | 1,034.41 |
| 10,000 USDT | Kite | 10,583.01 | 10,344.08 |
| 25,000 USDT | Glider | 26,809.51 | 25,860.20 |
| 100,000 USDT | Flyer | 108,627.80 | 103,440.80 |

The cohort's target total is between 370,405.18 USDT (all Kite) and 380,197.32 USDT (all Flyer).

## 5. The floor

**In the event of a black swan, the fund will pay out a 7 % APY payout.**

That is 3.44 % over six months, the same for every tier. The fund documents will define when the floor applies. Payment is not guaranteed.

## 6. Redemption at month six

**One payment falls due at month six. If it is short, every holder keeps a claim for the balance.**

**Full payment.** The administrator calculates each holding's amount under its tier. Each holder of pool tokens at month six claims one payment at the class rate, and the tokens are burned. The pool ends after all payments, unclaimed balances and records are reconciled. Money does not roll into a later pool.

**Late or short payment.** The pool goes into a recovery state. This is not an extension and adds no return. For each holder, the administrator keeps the amount due, the payments made and the unpaid balance. Each new receipt pays only unpaid balances. Pool tokens are burned only when their claim is paid or legally resolved.

**Order of payment after a shortfall.** The offering documents set the binding order. The proposed order is:

1. permitted recovery costs
2. unpaid principal, pro rata to unpaid principal
3. unpaid floor return (the 7 % APY part of the floor payout), pro rata to the unpaid floor return
4. unpaid tier return above the floor, pro rata to that unpaid amount

Each step is paid in full before the next step receives money.

![Figure 2. Order of payment after a shortfall](figures/order.svg)

Holders keep any further claim that the fund documents give them.

## 7. Key risks

Sections 6 and 11–14 describe the controls. They reduce these risks but do not remove them.

| Risk | What it means |
|---|---|
| Loss of capital | You can lose some or all of your money. |
| Late payment | If the EGX Bonds pay late, your payment can come after month six. |
| No early redemption | You cannot redeem before month six, but you can sell your pool tokens on the open market at any time. A buyer or a fair price may not be available, and the market price can differ from the indicative price. |
| Settlement | After money leaves escrow, the contract cannot refund it. |
| USDT and conversion | USDT can lose its USD price, and its issuer can freeze tokens. Costs and rate movements can reduce the amount invested and paid. |
| Smart contracts and keys | Code errors or key failure can delay or lose payments. |
| Legal and regulatory | The legal route is not confirmed. Laws can change. |
| Tax | Tax depends on your country and can reduce your return. |
| No protection scheme | There is no deposit insurance or compensation scheme. |

## 8. How to subscribe

1. Connect your wallet and complete the eligibility check.
2. Read and accept the terms series.
3. Type the amount. The pool page shows your tier, your target payment and your floor, tagged "illustrative".
4. Send USDT to escrow. Your subscription shows as pending. Time in escrow earns no return.
5. If the pool does not close by the deadline, claim your USDT from escrow.
6. At lock-in, your accepted USDT sets your class, and pool tokens of that class are minted to your wallet. A conversion loss does not change the class. If a revised allocation reduces your accepted USDT, you approve the new amount and class. If settlement fails after cash has left escrow, that cash must be recovered first (Section 13).
7. From lock-in, you can hold, transfer or sell your pool tokens on the open market at any time. Each token keeps its class rate, and the pool page shows each class's indicative price.
8. During the term, the pool page reports the fund's holdings and any missed or late bond payment.
9. At month six, claim your payment. Your claim stays open if your eligibility expires or your wallet is recovered. Any unpaid balance stays a claim under Section 6.

## 9. Open terms

| Term | Decision needed |
|---|---|
| Floor payout | Fix the terms of the 7 % APY floor payout in the fund documents |
| Tiers | Confirm the bands, the rates, the class structure and whether rates are before or after fees |
| Fees | Fix the fees and fund expenses |
| Custody | Confirm custody and title of the EGX Bonds. Name the custodian. |
| Legal route | Confirm the fund classification and the approvals (Section 10) |
| Minimum subscription | Set it for each country and investor group |
| Secondary markets | Choose the venues and the eligibility checks for pool token transfers |
| Settlement | Fix the chain, token address, conversion rule, payment window and latest settlement time |

Public materials, including this paper if published, need a permitted marketing route in each country.

---

# Part B: How it is built and controlled

## 10. Legal route and records

**Fund route.** Investors cannot redeem early, which fits a closed-ended fund. The tiered target return and the floor also make the product similar to a debt instrument. Counsel must confirm the classification.

| Route | Fit |
|---|---|
| Closed-ended private fund | Possible, because investors cannot redeem early. The fund registers with CIMA before it accepts capital. Money in escrow must not count as accepted capital before registration and tokenisation approval. Check investor limits against retail access. |
| Separately issued note | Possible if the intent is a debt claim with a fixed return. A tokenised note needs its own virtual-asset and securities analysis. |

The mutual-fund routes apply only if counsel classifies the product as a mutual fund. The registered-fund route needs CI$80,000 (US$96,000) per investor, so it does not suit small tickets.

**Tokenisation.** Counsel confirms the Cayman tokenisation law and the CIMA approval route, with citations, before publication. No approval has been given at the date of this paper. The administrator keeps the legal register and reconciles it to the onchain pool tokens and custody records. The offering documents say which record wins if they differ. A wallet balance alone is not the legal record.

**Privacy.** Identity, ownership and tax records stay offchain with the administrator and regulated providers. The blockchain shows only balances, approved transactions and minimal eligibility references. Cayman formation does not remove the duty to identify owners and controllers. The paper makes no promise of anonymity.

**Access by country.** Retail participation is not available in a country unless a documented legal route exists there. Each route records who may market, onboard and accept orders, who holds keys and cash, and which pages and rates may be shown.

## 11. Asset review

Before investment, the credit committee reviews the EGX Bonds, their issuer, the bond documents and the custody arrangements. The administrator reconciles the fund's holdings with the custodian's records, and the pool page reports them.

## 12. USDT settlement

**Amounts.** Subscriptions, the cap and the tier bands are in USDT. At investment, the administrator records each holder's USD principal at the executed conversion rate, after disclosed costs. A sponsor contribution creates no pool tokens and no tier.

**Conversion stress.** The plan is to buy 343,000 USD of EGX Bonds and keep a 7,000 USD liquidity reserve. At 0.98 USD per USDT, the conversion leaves a 7,000 USD shortfall. Before opening, the documents choose one rule:

- a funded sponsor contribution, disclosed as a related-party transaction
- a smaller bond purchase with a fully funded reserve, for example 336,000 USD of bonds and a 7,000 USD reserve. Each affected investor approves it after the revised principal and holdings are disclosed. Tiers still use the accepted USDT.
- reject the conversion quote before any USDT is released, and make all subscriptions refundable

**Payment.** At redemption, the administrator converts each USD amount to USDT under the published rule. The rule names the price source, the execution window, the permitted deviation and the fees. A stale price or a deviation outside the limit stops the payment until it is resolved. Each payment is rounded down to six decimals. The administrator accounts for any amount left after rounding. It does not belong to the operator.

**Incidents.** A depeg, a sanctioned wallet, a chain outage, a missing bank payment and a missed bond payment each have their own procedure. Pause only the affected action. A blocked payment stays allocated to its lawful owner. It cannot go to other holders or to a new wallet without lawful authority.

## 13. Smart contracts

The contracts handle eligibility, escrow, settlement, pool tokens and redemption. They enforce these rules.

**Subscriptions and close**

- Accepted subscriptions never exceed the cap. Requests are processed in onchain order. Partial acceptance needs the investor's prior consent. Rejected, cancelled and refunded amounts do not count toward the cap.
- A new wallet must meet its minimum. A wallet that already meets its minimum may take the exact amount left below the cap.
- Cohort 1 closes only if accepted subscriptions reach 350,000 USDT before the published deadline. Otherwise no investment occurs, and every accepted balance becomes refundable from escrow without operator approval. Refund rights do not expire with an eligibility credential.
- Tiers compare integer USDT base units. Each valid amount maps to exactly one tier. Invalid amounts are rejected.

**Settlement and issue**

- Cash is released only on approved settlement instructions, against delivery of the bonds where the settlement provider supports it.
- A failed or partial bond purchase, or no confirmed settlement by the latest settlement time, stops further cash releases. Uncommitted balances stay refundable to pool token holders, and the tokens are burned against the refund. The administrator records and pursues claims for cash already released. The terms series defines how funds are recovered and who pays the recovery costs.
- A smaller investment needs each affected investor's consent, a revised allocation and confirmation by the administrator and custodian.
- Pool tokens are minted once, at lock-in, in the class each wallet reached. The terms series fixes the token price and precision before opening. Tokens, USD principal, assets, cash and disclosed costs must reconcile before the cohort becomes active.
- Pool tokens can be transferred to eligible wallets. A transfer moves the token's class and its claim to the new holder.

**Payments**

- Payments use fixed-point return factors. Each distribution reserves cash for each holder, in the Section 6 order, up to what that holder is still owed. Reserved cash waits for the holder's claim, so claiming early or late gives the same result.
- Each holder starts their own claim. Only a successful transfer reduces the unpaid balance. Total payments never exceed the funds or a holder's amount due. One failed recipient does not stop others.
- The contracts accept only the approved USDT address on the designated chain. They check actual balance changes, support transfers without a return value and block reentrancy.

**Control**

- No role and no upgrade can exceed the cap, create unfunded pool tokens, redirect investor assets, or change an issued holding's tier, rate, maturity or claim.
- Wallet recovery needs verified identity, independent administrator approval and proof of control of the new wallet. The old wallet loses all authority. Pool tokens, class, payments and claims stay the same. Recovery does not merge holdings or recalculate tiers.

**Assurance.** ERC-7540 is the model for asynchronous deposits and redemptions. ERC-3643 is the reference for identity-aware controls and recovery. Each rule above has an acceptance test, including amounts at each threshold, cap races, partial purchase, part payments to mixed tiers, failed USDT transfers, conversion failures, expired eligibility, replayed authorisations, wallet recovery and final reconciliation. Before live capital, WebWing publishes the test suite and results, the reviewed contract source and addresses, the audit scope and resolved findings, the administrator's acceptance and a completed rehearsal. Audits reduce code risk. They do not prove that the bond exists, that the offer is lawful or that the claim is enforceable.

## 14. Governance

| Decision | Authority |
|---|---|
| Approve the investment | A five-person credit committee with at least three independent members. At least three independent members who are not recused must approve. Members with a conflict do not vote. |
| Independence | An independent member has had no employment, ownership or fee link with EGX Bond LLC or the SkyWeb program in the last three years. The documents name who appoints them. |
| Move cash | Three of five operational signers plus a separate independent authoriser, on an approved instruction. Amounts and recipients are limited to the cohort. |
| Pause | Two of three guardians can pause one action. Without independent ratification within 72 hours, the pause ends, subject to legal restrictions. |
| Upgrade | A 48-hour timelock, independent review and cancellation authority. An upgrade cannot change issued tiers, rates, maturity or claims. Other changes that affect investor rights also need administrator approval, investor consent and regulatory approval. |
| Workout | 75 % of outstanding USD principal held by disinterested investors. A workout cannot override protected individual rights or reduce a claim without the consent that the law and the fund documents require. |

## 15. Later stages

**Participation record.** WebWing records settled principal and days held, so that a later governance release can identify early users. The record gives no right to a token, payment or other benefit, and WebWing can change or end it.

**The marketplace.** WebWing is built to become a marketplace where RWA and Web3 projects list pools for fundraising and crowdfunding. Each listing will have its own manager, vehicle, terms, parties and admission review, and no term of the first pool applies to it. More listings open after the first pool completes its full cycle.

**Governance token.** A governance token is not part of the first pool, and no token allocation exists.

---

# Appendices

## A. Glossary

| Term | Meaning |
|---|---|
| APY | Annual percentage yield: a yearly rate with compounding. Six months of an APY is (1 + APY)^(6/12) − 1. |
| Base unit | The smallest USDT amount, 0.000001 USDT |
| CIMA | Cayman Islands Monetary Authority |
| Cohort | One subscription batch with its own assets, ledger and dates |
| Delivery against payment | The cash and the bonds change hands at the same time |
| Depeg | When USDT trades away from 1 USD |
| Escrow | A contract that holds USDT until the close conditions are met |
| Floor | The 7 % APY payout that the fund will pay in the event of a black swan |
| Indicative price | 1.00 USD per pool token at the value date, growing at the class APY. A reference only: the market sets its own price. |
| Investment value date | The date the bonds are bought. The term starts on this date. |
| Liquidity reserve | Cash that the fund keeps and does not invest |
| Lock-in | The time when accepted subscriptions reach 350,000 USDT, before the deadline. Pool tokens are minted at lock-in. If the deadline passes first, the pool does not lock in. |
| Pool token | A token that represents a holding in the fund. Its class (Kite, Glider or Flyer) sets its rate. |
| Pro rata | In proportion to each holding |
| Terms series | The versioned set of rates, tiers, fees, dates and rules for a cohort (here, SW-1) |
| Timelock | A delay before an approved software change can take effect |
| Workout | An agreed change to the terms after a missed payment |

## B. Important notice

This paper is a draft for discussion. It is not an offer, invitation, solicitation or recommendation to buy any security, fund interest or token in any country. It is not a prospectus, an offering memorandum or a product highlights sheet. No fund, class, token or bond described here is registered, approved or recognised by any regulator at the date of this paper.

An offer, if made, will be made only by the executed offering documents, only to persons who are eligible under them and only where it is lawful. If this paper and the offering documents differ, the offering documents apply.

All rates, amounts and dates are targets or illustrations. They are not guaranteed and are not forecasts. You can lose some or all of your money. Get your own legal, tax and financial advice.

This paper contains forward-looking statements. They can change without notice. WebWing has no duty to update this paper.
