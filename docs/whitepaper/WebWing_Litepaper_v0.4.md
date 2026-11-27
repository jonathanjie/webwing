---
title: WebWing Litepaper
label: Litepaper · Version 0.4
version: "0.4"
date: 26 November 2026
status: Draft for review
---

# WebWing Litepaper

**Onchain access to project finance and private credit, starting with the SkyWeb Bond Pool**

Version 0.4 · 26 November 2026 · Draft for review

> **Important notice.** This draft is not an offer to buy any security, fund interest or token, and it is not a prospectus. No regulator has approved the fund, pool tokens or bonds in it. It may be distributed only to eligible investors where local law permits. All rates are targets, not guarantees. You can lose some or all of your money. Forward-looking statements can change without notice. This litepaper summarises the WebWing White Paper v0.4. The executed offering documents apply over both.

---

## Summary

WebWing is building a marketplace where RWA and Web3 projects list pools and raise funds from anyone, onchain. Eligible investors subscribe in USDT. WebWing operates the software for subscriptions, escrow, records and reporting.

The first pool is a private credit pool: the **SkyWeb Bond Pool, Cohort 1**. Investors hold pool tokens in a SkyWeb fund class. SkyWeb and WebWing are developed by the same team.

| Term | First pool |
|---|---|
| Target raise and cap | 350,000 USDT. The pool closes only if it reaches the cap before the deadline. |
| Subscription period | Up to 45 days, ending earlier if the cap is reached |
| Minimum subscription | 1,000 USDT, or more where the law of your country requires it |
| Term | Six calendar months from the bond purchase date, expected around day 53. No extension and no early redemption, but you can sell your pool tokens on the open market at any time. |
| Pool tokens | Minted when the pool locks in, in three classes: Kite, Glider and Flyer. Transferable; each token keeps its class rate. |
| Target return | 12–18 % APY, by tier (5.83–8.63 % over six months) |
| Floor | In the event of a black swan, the fund will pay out a 7 % APY payout (3.44 % over six months). |
| Payment | One payment due at month six: principal and return |
| Settlement | The fund owes USD and pays in USDT. The conversion rate and costs affect how much USDT you receive. The pool tokens are not backed by USDT. |
| Fees | Not final. All figures are before fees. |
| Asset | EGX Bonds, issued by EGX Bond LLC, held by the Cayman Islands fund |
| Protection | Not a deposit. No insurance or compensation scheme. |
| Status | Design draft. The legal route, the floor terms and the fees are not final. No subscriptions open until the approvals are in place. |

## Who owes what

![Figure 1. Who owes what](figures/flow.svg)

EGX Bond LLC owes the bond payments to the fund. The fund owes you your redemption payment. WebWing owes neither payment. The administrator keeps the investor register. The custodian confirms custody and title of the bonds. SkyWeb and WebWing are developed by the same team, so the first pool is a related-party listing. The offering documents disclose that relationship, any other links to EGX Bond LLC and all fees each party receives.

## Return tiers and pool tokens

Your wallet's total accepted USDT at lock-in, including top-ups, sets your class. Pool tokens of that class are minted to your wallet the moment the pool locks in. You can hold them, transfer them or sell them on secondary markets, and holders are encouraged to. Each token keeps its class rate: a Flyer token pays 18 % APY to whoever holds it at month six. A conversion loss does not change the class.

**Indicative price.** The pool page shows an indicative price for each class: 1.00 USD per token at the investment value date, growing at the class APY, so price = (1 + class APY)^(months since the value date / 12), with part of a month counted by day. At month three this is about 1.0287 for Kite, 1.0356 for Glider and 1.0422 for Flyer. The secondary market sets its own price, which can be higher or lower.

| Tier | Wallet subscription | Target APY / six-month return | Target payment at month six (example) | Floor at 7 % APY |
|---|---|---|---|---|
| Kite | 1,000 to under 25,000 USDT | 12 % / 5.83 % | 10,000 → 10,583.01 | 10,344.08 |
| Glider | 25,000 to under 100,000 USDT | 15 % / 7.24 % | 25,000 → 26,809.51 | 25,860.20 |
| Flyer | 100,000 to 350,000 USDT | 18 % / 8.63 % | 100,000 → 108,627.80 | 103,440.80 |

Examples are illustrative targets. They assume 1 USDT = 1 USD in and out, no fees and full payment.

## The floor

**In the event of a black swan, the fund will pay out a 7 % APY payout.**

That is 3.44 % over six months, the same for every tier. The fund documents will define when the floor applies. Payment is not guaranteed.

## How it works for you

1. Connect your wallet, complete the eligibility check and accept the terms.
2. Type the amount. The pool page shows your tier, target payment and floor.
3. Send USDT to escrow. Time in escrow earns no return.
4. If the cap is missed, claim your USDT from escrow.
5. If the cap is reached, the pool locks in and your pool tokens are minted. The fund buys the EGX Bonds and the term starts. If settlement fails, cash still in escrow is refundable, and the administrator pursues any cash already released.
6. During the term, the pool page reports the fund's holdings and any missed or late bond payment.
7. At month six, claim your payment.

**If the payment is short,** you keep a claim for any unpaid balance. The offering documents set the binding order. The proposed order is permitted recovery costs, unpaid principal, unpaid floor return (7 % APY), then unpaid return above the floor. Within each step, cash is shared in proportion to what each holder is still owed.

## Key risks

Controls reduce these risks but do not remove them (white paper, Sections 6 and 11–14).

- **Loss of capital.** You can lose some or all of your money.
- **No early redemption.** You cannot redeem before month six, but you can sell your pool tokens on the open market at any time. A buyer or a fair price may not be available, and the market price can differ from the indicative price. If the EGX Bonds pay late, your payment can come after month six.
- **Settlement and USDT.** After cash leaves escrow, the contract cannot refund it. USDT can lose its USD price or be frozen.
- **Smart contracts.** Code errors or key failures can delay payments or cause a loss of funds.
- **Legal, regulatory and tax.** The legal route is not confirmed. Tax depends on your country.
