// Demo data for the first pool page. Nothing here is live: the app has no chain connection yet, and every
// figure is a target the owner set on 26 Nov 2026 (illustrative) or demo state.
// The page shows a "Demo data" chip while this module is the source.
import type { Status } from "../copy";

export const DEMO = true;

export const pool = {
  name: "SkyWeb Bond Pool",
  cohort: "Cohort 1",
  manager: "SkyWeb program",
  series: "SW-1 · v0.3",
  status: "Subscribing",
  target: 350_000, // USDT
  raised: 215_000, // USDT in escrow (demo)
  subscribers: 29, // demo
  closes: new Date("2026-12-13T16:00:00Z"),
  minimum: 1_000, // USDT, demo: the legal route sets the real minimum
  termMonths: 6, // fixed and closed-ended: no extension
  // In the event of a black swan, the fund pays out this return instead of the tier return, as an APY.
  defaultFloorRate: 0.07,
  valueDate: new Date("2026-12-21T00:00:00Z"), // demo: the investment value date starts the term
};

/**
 * Return tiers. The target APY goes up with how much one wallet holds in the pool, in total: a larger holding
 * gets a higher return. `from` is the smallest holding in the tier, in USDT; the top tier runs to the pool cap.
 * The default floor is the same for every tier.
 */
export const tiers = [
  { name: "Kite", from: 1_000, apy: 0.12 },
  { name: "Glider", from: 25_000, apy: 0.15 },
  { name: "Flyer", from: 100_000, apy: 0.18 },
] as const;
export type Tier = (typeof tiers)[number];

/** The tier for a wallet that holds `holding` USDT in the pool. Below the minimum, the first tier. */
export function tierFor(holding: number): Tier {
  let found: Tier = tiers[0];
  for (const tier of tiers) if (holding >= tier.from) found = tier;
  return found;
}

/** The holding range of a tier, for display: "1,000–24,999". */
export function tierRange(tier: Tier): [number, number] {
  const next = tiers[tiers.indexOf(tier) + 1];
  return [tier.from, next ? next.from - 1 : pool.target];
}

/**
 * The share of principal earned over the term. The rates are APYs (compounded), so six months of 18 % APY
 * earns 8.63 %, not 9 %. The page shows the APY; these shares only work out the amounts.
 */
const overTerm = (apy: number) => (1 + apy) ** (pool.termMonths / 12) - 1;

export const redemptionDate = (() => {
  const date = new Date(pool.valueDate);
  date.setUTCMonth(date.getUTCMonth() + pool.termMonths);
  return date;
})();

export const facts: { label: string; value: string; status?: Status }[] = [
  { label: "Vehicle", value: "Cayman Islands fund" },
  { label: "Asset", value: "EGX Bonds, issued by EGX Bond LLC" },
  { label: "Term", value: "6 months, fixed. The pool closes at redemption" },
  { label: "Pool tokens", value: "Pool tokens are minted the moment the pool locks in, in three classes: Kite, Glider and Flyer, one for each return tier. There is no early redemption, but holders can sell them on the open market at any time. Each token keeps its class rate." },
  { label: "Indicative price", value: "1.00 USD per token at the value date, growing at the class APY. At month three: Kite 1.0287, Glider 1.0356, Flyer 1.0422. The market sets its own price." },
  { label: "Target return", value: "12–18 % APY, by tier. A larger holding gets a higher tier" },
  { label: "Payment", value: "One payment at month six: principal and return" },
  { label: "Floor", value: "In the event of a black swan, the fund will pay out a 7 % APY payout." },
  { label: "Settlement", value: "USDT" },
  { label: "Subscription period", value: "45 days, or earlier at the cap" },
  { label: "If the target is missed", value: "Escrow returns every subscription" },
  { label: "Related party", value: "SkyWeb and WebWing are developed by the same team" },
];

export const parties = [
  { name: "EGX Bond LLC", role: "Issues the EGX Bonds" },
  { name: "Cayman Islands fund", role: "Holds the EGX Bonds · checked by administrator and custodian" },
  { name: "Investors", role: "Hold pool tokens in three classes" },
];

export const documents = [
  { title: "Terms series SW-1", meta: "Version 0.3 · return, fees, dates, default terms", status: "open" as Status },
  { title: "Fund documents", meta: "Cayman fund class · offering memorandum", status: "open" as Status },
  { title: "White paper", meta: "Version 0.4 · the full terms, risks and controls", href: "../papers/webwing-white-paper-v0.4.pdf" },
  { title: "Litepaper", meta: "Version 0.4 · the terms and risks on three pages", href: "../papers/webwing-litepaper-v0.4.pdf" },
  { title: "Product guide", meta: "How a pool works, stage by stage", href: "../guide/" },
];

export const openTerms = ["Fund documents and the floor payout terms", "Custody of the EGX Bonds", "Minimum ticket for each investor route"];

/** Demo wallet: what "Connect wallet" pretends to find. */
export const demoWallet = { address: "0x7a3c5e1b9d24f08a6c3e2b17d590a4f2c6e891c4", balance: 150_000 }; // enough to reach the top tier

/**
 * What a wallet that holds `amount` USDT in the pool receives at redemption, and the floor payout in a black
 * swan. The tier applies to the whole holding, so a top-up that reaches a new tier lifts all of it.
 */
export function redemption(amount: number) {
  const tier = tierFor(amount);
  const termReturn = overTerm(tier.apy);
  return {
    when: redemptionDate,
    tier,
    principal: amount,
    earned: amount * termReturn,
    total: amount * (1 + termReturn),
    floor: amount * (1 + overTerm(pool.defaultFloorRate)),
  };
}

// ------------------------------------------------------------------------------------------------ stages

/** The stages of the pool. The demo stage bar jumps between them; a live app reads the stage from the chain. */
export type Stage = "subscribing" | "missed" | "locked" | "term" | "matured" | "blackswan";
export type ClassName = Tier["name"];

export const stages: { id: Stage; label: string; status: string; now: Date }[] = [
  { id: "subscribing", label: "Subscribing", status: "Subscribing", now: new Date("2026-11-27T09:00:00Z") },
  { id: "missed", label: "Target missed", status: "Target missed", now: new Date("2026-12-14T09:00:00Z") },
  { id: "locked", label: "Locked in", status: "Locked in", now: new Date("2026-12-12T09:00:00Z") },
  { id: "term", label: "Month 3", status: "In term", now: new Date("2027-03-21T00:00:00Z") },
  { id: "matured", label: "Month 6", status: "Payment due", now: redemptionDate },
  { id: "blackswan", label: "Black swan", status: "Floor payout", now: redemptionDate },
];
export const stageInfo = (id: Stage) => stages.find((stage) => stage.id === id)!;

/** Stages after lock-in: pool tokens exist. */
export const hasTokens = (id: Stage) => id === "locked" || id === "term" || id === "matured" || id === "blackswan";

export const tierByName = (name: ClassName) => tiers.find((tier) => tier.name === name)!;

/**
 * Months from the value date to `at`, with the part month as a fraction of that month. 21 Mar 2027 is 3.
 * Before the value date it is 0.
 */
function monthsSinceValueDate(at: Date): number {
  const start = pool.valueDate;
  if (at <= start) return 0;
  let months = (at.getUTCFullYear() - start.getUTCFullYear()) * 12 + at.getUTCMonth() - start.getUTCMonth();
  const anchor = (count: number) => Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + count, start.getUTCDate());
  if (anchor(months) > at.getTime()) months -= 1;
  const part = (at.getTime() - anchor(months)) / (anchor(months + 1) - anchor(months));
  return Math.min(pool.termMonths, months + part);
}

/**
 * The indicative price of one pool token, in USD: 1.00 at the value date, growing at the class APY.
 * price = (1 + APY) ^ (months since the value date / 12), the same rule as the six-month return, so month
 * three gives 1.0287 / 1.0356 / 1.0422 and month six gives the redemption price. This is a reference, not a
 * market price: the secondary market sets its own price.
 */
export function indicativePrice(apy: number, at: Date): number {
  return (1 + apy) ** (monthsSinceValueDate(at) / 12);
}

/** What one token pays at month six: its class return for the term, or the floor in a black swan. */
export function paymentPerToken(apy: number, blackSwan: boolean): number {
  return 1 + overTerm(blackSwan ? pool.defaultFloorRate : apy);
}
