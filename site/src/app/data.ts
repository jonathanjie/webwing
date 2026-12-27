export const DEMO = true;

export const pool = {
  name: "SkyWeb Bond Pool",
  cohort: "Cohort 1",
  manager: "SkyWeb program",
  series: "SW-1 · demo",
  status: "Sample subscription",
  target: 350_000, // USDT
  raised: 215_000, // USDT in escrow (demo)
  subscribers: 29, // demo
  closes: new Date("2026-12-13T16:00:00Z"),
  minimum: 1_000, // USDT, demo: the legal route sets the real minimum
  termMonths: 6, // fixed and closed-ended: no extension
  // Alternate funding example only. Principal or return can be lost.
  defaultFloorRate: 0.07,
  valueDate: new Date("2026-12-21T00:00:00Z"), // demo: the investment value date starts the term
};

/**
 * Return tiers. The target APY goes up with how much one wallet holds in the pool, in total: a larger holding
 * gets a higher return. `from` is the smallest holding in the tier, in USDT; the top tier runs to the pool cap.
 * The lower funding example uses the same rate for each tier.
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

export const facts = [
  { label: "Vehicle", value: "Example fund" },
  { label: "Asset", value: "Bonds" },
  { label: "Term", value: "Six months from the investment value date. No early redemption." },
  { label: "Pool tokens", value: "The wallet total at lock-in sets the class. Tokens are issued after lock-in. Transfers require eligible recipients. No trading venue or buyer is assured." },
  { label: "Model value", value: "1.00 USDT per token at inception. The model uses elapsed calendar months divided by 12. This value is not a market quote." },
  { label: "Payment", value: "Only funded cash can be claimed. Claims can be partial or delayed, and you can lose your entire principal." },
  { label: "Currency", value: "One demo USDT per token, with no conversion costs. Final currency and fees remain open." },
  { label: "Subscription", value: "No cancellation before close. If the target is missed, each subscriber can claim a refund from escrow." },
  { label: "Failed settlement", value: "After lock-in, unreleased cash and later recoveries can fund principal-only claims. Money already released may be lost." },
  { label: "Related party", value: "SkyWeb and WebWing share a development team." },
];

export const parties = [
  { name: "Bond issuer" },
  { name: "Example fund" },
  { name: "Investors" },
];

export const documents = [
  { title: "White paper", meta: "v0.5 · Demo design and risks · PDF", href: "../papers/webwing-white-paper-v0.5.pdf" },
  { title: "Litepaper", meta: "v0.5 · The short guide · PDF", href: "../papers/webwing-litepaper-v0.5.pdf" },
  { title: "Product guide", meta: "How the simulation works", href: "../guide/" },
];

export const openTerms = ["Fund documents, fees and payment rules", "Asset ownership and custody", "Eligible investors and minimums by country"];

export const demoWallet = { balance: 150_000 };
export const demoRecipient = "Sample wallet B";

/**
 * What a wallet that holds `amount` USDT in the pool receives at redemption, and a lower funding
 * example. The tier applies to the whole holding, so a top-up that reaches a new tier lifts all of it.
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
  { id: "subscribing", label: "Subscribe", status: "Sample subscription", now: new Date("2026-11-27T09:00:00Z") },
  { id: "missed", label: "Target missed", status: "Target missed", now: new Date("2026-12-14T09:00:00Z") },
  { id: "locked", label: "Locked in", status: "Locked in", now: new Date("2026-12-12T09:00:00Z") },
  { id: "term", label: "Month 3", status: "In term", now: new Date("2027-03-21T00:00:00Z") },
  { id: "matured", label: "Month 6", status: "Target funded", now: redemptionDate },
  { id: "blackswan", label: "Lower funding", status: "Lower funding", now: redemptionDate },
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
 * The indicative price of one pool token, in demo USDT: 1.00 at the value date, growing at the class APY.
 * price = (1 + APY) ^ (months since the value date / 12), the same rule as the six-month return, so month
 * three gives 1.0287 / 1.0356 / 1.0422 and month six gives the redemption price. This is a reference, not a
 * market price: the secondary market sets its own price.
 */
export function indicativePrice(apy: number, at: Date): number {
  return (1 + apy) ** (monthsSinceValueDate(at) / 12);
}

/** What one token pays at month six: its class return for the term, or the lower funding scenario. */
export function paymentPerToken(apy: number, blackSwan: boolean): number {
  return 1 + overTerm(blackSwan ? pool.defaultFloorRate : apy);
}
