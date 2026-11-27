# Dapp plan: the full investor journey on demo data

Status: draft for advice (27 Nov 2026). Owner decision: finish the whole journey as a mock first; write the EVM contracts after the UX is agreed. The chain is not chosen, so nothing here names one.

## Goal

An investor can walk through every stage of the first pool in the browser, with a demo wallet and demo money:
subscribe → pool locks in (or misses the cap) → pool tokens minted → term (hold, transfer, see the indicative price) → month six (claim the payment, or the floor in a black swan).

## Constraints (owner rules, do not break)

- Copy follows the white paper v0.4 and litepaper v0.4 (`docs/whitepaper/`). Plain words, ASD-STE100, short sentences.
- Follow the confidential copy rules in `private/README.md` (local only, never published).
- Asset line: "EGX Bonds, issued by EGX Bond LLC, held by the Cayman Islands fund". No bond details.
- Floor wording, verbatim: "In the event of a black swan, the fund will pay out a 7 % APY payout."
- Never write "principal is guaranteed". All rates are targets.
- No "Preview" or "Proposed" words. "Demo" is fine (the app already shows a "Demo data" chip).
- SkyWeb and WebWing are "developed by the same team" (not the same entity).
- Design: same tokens and density as `site/src/styles/app.css` (silk paper, ink, amber = money, hatching = escrow, hairline rules, 3 px radius, Newsreader / IBM Plex Sans / IBM Plex Mono). See `DESIGN-LANGUAGE.md`.
- Works at 390 px width with no horizontal page scroll.

## Terms the mock must follow

| Item | Value |
|---|---|
| Cap / target | 350,000 USDT. Closes only if the cap is reached before the deadline (13 Dec 2026) |
| Minimum | 1,000 USDT |
| Tiers (by wallet total at lock-in) | Kite 1,000–24,999 at 12 % APY; Glider 25,000–99,999 at 15 %; Flyer 100,000–350,000 at 18 % |
| Pool tokens | 1 token per accepted USDT, minted at lock-in, class = the wallet's tier. Transferable. A token keeps its class rate whoever holds it |
| Value date / term | 21 Dec 2026; one payment at 21 Jun 2027 |
| Indicative price | (1 + class APY) ^ (months since value date / 12), as in `indicativePrice()` in data.ts. Month 3: 1.0287 / 1.0356 / 1.0422. Month 6: 1.0583 / 1.0724 / 1.0863. "The market sets its own price" |
| Floor | 7 % APY → 1.0344 per token at month six, every class |
| Early redemption | None. Holders can sell or transfer tokens at any time |
| Missed cap | Every subscriber claims their USDT back from escrow |

## Stages (the demo clock)

| Stage id | Demo date | Pool status shown | Investor can |
|---|---|---|---|
| `subscribing` | 27 Nov 2026 | Subscribing | Subscribe and top up |
| `missed` | 14 Dec 2026 | Target missed | Claim refund |
| `locked` | 12 Dec 2026 | Locked in | See minted tokens; wait for the value date; transfer |
| `term` | 21 Mar 2027 (month 3) | In term | See indicative value; transfer tokens; read fund reports |
| `matured` | 21 Jun 2027 | Payment due | Claim the payment (tokens × month-six price for the class) |
| `blackswan` | 21 Jun 2027 | Floor payout | Claim the floor payment (tokens × 1.0344) |

A **demo stage bar** (fixed to the bottom, small, mono, only while `DEMO` is true) lets a viewer jump between stages and reset. Jumping past `subscribing` with no position seeds a 25,000 USDT subscription for the demo wallet so later stages have something to show. Other investors fill the pool to the cap in `locked` and later.

## Architecture

One entry (`site/app/index.html`), hash routes: `#/` pool page, `#/portfolio`, `#/activity`.

```
site/src/app/
  main.ts        router + mount; listens to the store and re-renders the active view
  data.ts        terms (exists; add stage dates and pricing helpers)
  store.ts       demo state + actions + localStorage persistence (wrapped in try/catch) + subscribe()
  format.ts      usdt, cents, date, percent, price formatters, tag()
  views/shell.ts app bar (nav enabled), demo stage bar
  views/pool.ts  the pool page; the aside card changes per stage
  views/portfolio.ts  positions by class, indicative value, payment due, transfer form, claim / refund
  views/activity.ts   list of demo transactions (subscribe, mint, transfer, refund, claim) with short demo tx hashes
```

Store shape (sketch):

```ts
type Stage = "subscribing" | "missed" | "locked" | "term" | "matured" | "blackswan";
type ClassName = "Kite" | "Glider" | "Flyer";
type Activity = { id: string; at: Date; kind: "subscribe" | "refund" | "mint" | "transfer" | "claim"; text: string; amount: number; unit: "USDT" | ClassName; tx: string };
state = { stage, connected, accepted, walletUsdt, subscribed, refunded, tokens: Record<ClassName, number>, claimed: number, activity: Activity[] }
```

Actions: `connect`, `subscribe(amount)`, `setStage(stage)` (applies mint / seeding), `claimRefund()`, `transfer(cls, amount, to)`, `claim()`, `reset()`.

## Pool page per stage (aside card)

- subscribing: the existing Subscribe form + "Your position" (pending, in escrow).
- missed: "Target missed" card: your escrow balance, **Claim refund** button, then "Refunded" state.
- locked: "Pool locked in" card: your class, tokens minted, value date, "Term starts 21 Dec 2026".
- term: "Your pool tokens" card: tokens, class rate, indicative price and value, payment date, links to Portfolio for transfer.
- matured / blackswan: "Payment due" card: amount due, **Claim payment** button, then "Paid" state. Black swan shows the floor sentence verbatim.

The funding ruler shows "350,000 USDT · locked in" after lock-in; the status dot and label change per stage.

## Portfolio

One row per class held: class, tokens, class APY, indicative price, indicative value, target payment at month six, floor. Actions per row: Transfer (address + amount, validates a 0x address and the balance) and, at month six, Claim. Totals row. Empty state with a link to the pool. A short note: "No early redemption. You can sell or transfer pool tokens at any time. The market sets its own price."

## Activity

Newest first. Date, action, amount + unit, demo tx hash (mono, shortened). Empty state.

## Advice applied (Fable, 27 Nov 2026)

- One focal figure per screen. Stage card = mono label, one serif figure, at most four rows, one button, one "what comes next" line. Build it with `stageCard()` from `views/parts.ts`.
- After `subscribing`, drop the Subscribe form and the "Your redemption" panel from the pool page. Keep the tiers table with the wallet's class marked.
- missed: escrow balance → Claim refund. locked: tokens minted and class, "Return starts 21 Dec 2026". term: indicative value; price and payment date as rows; link to Portfolio; one fund-report line ("EGX Bonds, issued by EGX Bond LLC, held by the Cayman Islands fund" and "No late or missed payment reported"). matured / blackswan: amount due → Claim payment, then "Paid", the amount and the tx hash. Black swan shows the floor sentence verbatim.
- Ruler: hatched = escrow. After lock-in, solid `--capital` with the wallet's part outlined in ink. In `missed`, a `--pending` hatch and "Returned from escrow".
- State dot: amber while money is in the pool, `--open` for missed and floor payout, `--evidenced` when paid.
- Portfolio: the demo wallet holds one class, so one position block per class held, not a table with totals. Focal point: indicative value. Rows: tokens, class APY, indicative price, target payment at month six, floor. Transfer behind a quiet button; show recipient and amount in a confirm step before sending.
- Activity: a plain ledger (`.schedule`): date, action, signed amount with unit, short hash. No filters. At 390 px, hide the hash column and show the hash under the action.
- Amber only on money figures. Buttons stay ink. Portfolio and Activity use one column, max 880 px.
- Keep form drafts in the view; re-render only parts on store changes so inputs keep focus. Tokens are integers.

## Out of scope for this round

Real wallet, contracts, a multi-pool marketplace index, secondary-market order book, KYC flow screens.

## Checks (done means all pass)

1. `npm run build` passes (tsc + vite).
2. Each stage renders with no console errors at 1440 and 390 px width; no horizontal scroll at 390.
3. Figures: Glider 25,000 → 25,000 tokens; month six 26,809.51; floor 25,860.20; month-3 indicative value 25,888.95. Show prices to 4 places, multiply by the full price, round once to cents.
4. Transfer reduces tokens and adds an Activity entry; claim pays once and cannot repeat; refund pays once.
5. Reload keeps the demo state; Reset clears it.
6. Owner rules: the rendered text (not CSS or code) has no "guarantee", "Preview" or "Proposed", nor any word in `private/banned-words.json` when that file exists.

## Resume point

Check the boxes below as work lands.

- [x] Fable advice on this plan applied
- [x] store.ts, format.ts, parts.ts, router and shell (lead)
- [x] pool.ts stage cards (Astra)
- [x] portfolio.ts and activity.ts (Sol)
- [x] Fable review of the built UI; fixes applied (checks: scripts/check-dapp.mjs, scripts/check-dapp-flows.mjs; dev server on 4180)
- [x] All checks pass (27 Nov 2026)
