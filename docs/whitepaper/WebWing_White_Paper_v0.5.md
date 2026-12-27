# A bond pool in practice

WebWing models a single project financing pool. The SkyWeb example follows a subscription from escrow to a possible payment six months after the investment starts.

> **Simulation only.** Investments are closed. This paper describes a software demonstration. It makes no offer or solicitation. Never send money or connect a wallet to try it.

## What the screen represents

| Item | Illustrative assumption |
| --- | --- |
| Cohort | SkyWeb Bond Pool · SW-1 |
| Funding target | 350,000 demo USDT across all subscribers |
| Opening scene | 215,000 demo USDT from 29 sample wallets |
| Term | Six calendar months from the investment value date |
| Asset | Bonds held through an example fund |
| Holder payment | A claim on available cash, subject to the terms and costs |

## Who is responsible?

WebWing supplies software and records. SkyWeb is the example manager. The fund would hold the bonds and the issuer would owe the fund. An administrator would reconcile investor records with the fund’s accounts and custody evidence.

SkyWeb and WebWing share a development team. Any live arrangement would require disclosure and independent review of conflicts. A token alone cannot establish ownership of an underlying bond.

[Explore the demo](https://webwing.jon-marinachain.chatgpt.site/app/) · [Read the product guide](https://webwing.jon-marinachain.chatgpt.site/guide/)

---

# From escrow to settlement

The stage selector lets you compare alternative histories. The dates below describe a fixed example. They do not announce a fundraising window.

## Three decisions determine the path

1. **Accept a subscription.** The demo starts with a 150,000 USDT sample wallet. Enter whole units. The first subscription starts at 1,000 USDT. The model does not allow cancellation before close.
2. **Compare the total with the target.** If the pool is short at the deadline, each subscriber can claim a refund from escrow. Reaching the target closes subscriptions. A separate step issues tokens based on each wallet’s total at lock-in.
3. **Confirm settlement.** The contract design separates proposal, approval and execution of cash releases. The administrator can confirm after full issuance and release. In a live pool, the administrator would also have to verify title and cash independently.

| Sample date · UTC | What it means |
| --- | --- |
| 27 Nov 2026 | Opening scene in the simulation |
| 12 Dec 2026 | Example in which the target is met early |
| 13 Dec 2026, 16:00 | Deadline on the alternative missed-target path |
| 21 Dec 2026 | Value date if the investment settles |
| 21 Jun 2027 | Maturity in the six-month example |

> **Failed settlement is different from a missed target.** After lock-in, only unreleased funds and later recoveries can cover principal claims. Released cash can be lost. The demo explains this outcome in its assumptions.

---

# What a rate means

An annual percentage yield (APY) describes a full year. The example uses six months. One accepted demo USDT corresponds to one token at inception, with no fees or conversion losses.

## Class depends on the wallet total at lock-in

| Class | Accepted USDT | Target APY | Six-month gain |
| --- | --- | ---: | ---: |
| Kite | 1,000 to below 25,000 | 12% | 5.83% |
| Glider | 25,000 to below 100,000 | 15% | 7.24% |
| Flyer | 100,000 through 350,000 | 18% | 8.63% |

A wallet that adds 2,000 to 23,000 before lock-in enters Glider for the entire 25,000. A later transfer preserves the class of the transferred tokens.

## Model value during the term

The indicative value of one token is (1 + APY) raised to the power of elapsed calendar months divided by 12. A partial month counts in proportion to the time between consecutive monthly anniversaries. The model stops at six months.

| Example value in USDT | Inception | Month 3 | Month 6 |
| --- | ---: | ---: | ---: |
| Kite | 1.0000 | 1.0287 | 1.0583 |
| Glider | 1.0000 | 1.0356 | 1.0724 |
| Flyer | 1.0000 | 1.0422 | 1.0863 |

> **A model value is not a bid.** These figures assume full funding. There is no early redemption. A transfer would require an eligible recipient, and a buyer might never be available.

---

# How much can be claimed?

At maturity a holder can claim only the cash allocated to that position. The result depends on collections, approved costs, timing and the number of tokens still held.

## Three possible outcomes for 10,000 Kite tokens

| Funding assumption | Six-month change | Payment in USDT |
| --- | ---: | ---: |
| Full target at 12% APY | +583.01 | 10,583.01 |
| Lower example at 7% APY | +344.08 | 10,344.08 |
| Only 60% of principal funded | −4,000.00 | 6,000.00 |

Compare the first two rows in the stage selector. Use the recovery slider under “Possible outcomes” to model the third. If there is no cash or recovery, the payment could be zero. The 7% example creates no minimum payment obligation.

## How the contract design accounts for receipts

1. **Approved costs.** Eligible recovery costs can reduce the cash available to holders. The demo assumes no costs.
2. **Principal.** Available cash goes toward principal before returns. In the failed-settlement branch, only principal is due.
3. **Return.** If enough cash remains after principal, the model funds a common return first, then the additional amount for each class. This order cannot create missing cash.

A holder keeps the amounts already accrued when transferring tokens. Later funding accrues to the new holder. Claims can arrive in stages. The public demo simplifies each maturity scenario to one claim and an illustrative receipt.

> **Rounding.** Amounts on this page round to two decimals. Calculations use the unrounded factor. The contract accounts in six-decimal token units.

---

# Conditions for a real pool

The demonstration does not establish that an offering is authorised, an asset is in custody or any return will be funded. A live pool requires evidence beyond software tests.

## Decisions that remain open

| Area | Required evidence or decision |
| --- | --- |
| Investor rights | Executed fund documents, investor eligibility by jurisdiction, transfer rules and a process for resolving disputes |
| Asset and custody | Verified title, collateral, valuation, custody statements, enforceability and independent reconciliation |
| Currency and costs | Reconcile USDT accounting with any USD obligations, conversion rates, fees, recovery costs and reserves |
| Losses and timing | Document settlement deadlines, any confirmation grace, payment shortfalls, recoveries and final closure |
| Governance | Verify role holders, independent approvals, delays, monitoring, incident response and recovery procedures |

## Operational limits

The design uses a non-upgradeable pool and delayed governance for administrative decisions. Separate people must be able to review payment instructions and reconcile the fund’s records. A software role assignment alone cannot prove this independence.

A borrower can default, a custodian can fail and USDT can lose value or be frozen. Contract or operational errors can also delay or prevent payment. A live pilot needs independent review, a public testnet rehearsal with test assets and written approval before accepting capital.

> **Document status.** This edition supersedes v0.4 for the public demo. It describes the simulation and leaves the final legal and economic terms open.
