// All visible text of the landing page. The page reads this object only; change text here.
// Sources: WebWing white paper, the competitor study and DESIGN-LANGUAGE.md ("Voice").
//
// Every figure carries a status (see `Status`). A figure is never shown without one.

export type Status = "proposed" | "illustrative" | "pending" | "open" | "evidenced";

/**
 * Statuses that are tracked but not shown as a tag. The owner asked on 25 Nov 2026 to remove the words
 * "Preview" and "Proposed" from the site for now; remove "proposed" from this set to show those tags again.
 */
export const HIDDEN_STATUSES = new Set<Status>(["proposed"]);

export const STATUS_LABEL: Record<Status, string> = {
  proposed: "Proposed",
  illustrative: "Illustrative",
  pending: "Pending",
  open: "Open term",
  evidenced: "Evidenced",
};

export type LedgerLine = { text: string; status: Status };
export type Card = { anchor: "bond" | "holding" | "root"; title: string; main: { label: string; value: string }; rows: { label: string; value: string }[]; status: Status };
export type Stage = { no: string; title: string; text: string; ledger: LedgerLine[]; card?: Card };

// Links are written from the site root. layout.ts adds the path back to the root on pages in sub-folders.
const GUIDE = "guide/";
const HOW = "how-it-works/";
const APP = "app/";

export const copy = {
  meta: { title: "WebWing | Where Projects Take Flight" },
  nav: {
    brand: "WebWing",
    by: "Open project finance",
    links: [
      { label: "The Pool", href: "#marketplace" },
      { label: "How It Works", href: HOW },
    ],
    cta: { label: "Open the App", href: APP },
  },
  hero: {
    label: "Open Project Finance, Onchain",
    headline: ["Where Projects", "Take Flight."],
    lede: "Back the projects that used to be out of reach. WebWing is an onchain marketplace where RWA and Web3 projects raise funds from anyone, starting with its first pool.",
    /** The drawing's title block, bottom right of the hero, as on an engineering sheet. */
    titleBlock: [
      { label: "Drawing", value: "WebWing · Pool 01" },
      { label: "Manager", value: "SkyWeb" },
      { label: "Sheet", value: "01 of 08" },
      { label: "Scale", value: "1 : 40" },
    ],
    primary: { label: "Read the Guide", href: GUIDE },
    secondary: { label: "How It Works", href: HOW },
  },
  story: {
    label: "How a Pool Works",
    heading: "From Subscription to Redemption at Month Six",
    pool: "Worked example · SkyWeb bond pool · Cohort 1",
    phasesLabel: "Pool phases",
    stagesLabel: "Stages",
    tags: [
      { anchor: "target", text: "350,000 USDT target", from: 0.7, to: 5.2 },
      { anchor: "redemption", text: "Redemption", from: 5.35, to: 99 },
    ],
  },
  phases: [
    { name: "Subscribe", until: 3 },
    { name: "Invest", until: 5 },
    { name: "Redeem", until: 6 },
  ],
  stages: [
    {
      no: "01",
      title: "Terms Published",
      text: "The manager publishes a versioned terms series: the vehicle, the asset, the return, the fees and the default terms. The target line stays dashed until the cohort closes.",
      ledger: [
        { text: "Terms series SW-1 · v0.3", status: "proposed" },
        { text: "Vehicle · SkyWeb Cayman fund class", status: "proposed" },
      ],
    },
    {
      no: "02",
      title: "Subscriptions in Escrow",
      text: "Eligible investors subscribe in USDT. Each block is one 10,000 USDT unit. Hatched blocks are held in escrow, not yet invested.",
      ledger: [
        { text: "Eligibility and wallet control checked", status: "pending" },
        { text: "Escrow · 215,000 of 350,000 USDT", status: "illustrative" },
      ],
    },
    {
      no: "03",
      title: "Pool Locks In",
      text: "At 350,000 USDT the pool locks in and stops taking money. Pool tokens are minted at once, in the class each wallet reached: Kite, Glider or Flyer. If the deadline passes first, escrow returns every subscription.",
      ledger: [
        { text: "Cap reached · 350,000 USDT", status: "illustrative" },
        { text: "Pool tokens minted · three classes", status: "proposed" },
      ],
    },
    {
      no: "04",
      title: "Bond Purchase",
      text: "The vehicle buys the identified bonds and the blocks turn solid. The page says “settlement pending” until the custodian confirms title, and only then “invested”.",
      ledger: [
        { text: "Bond purchase · 343,000 USD", status: "pending" },
        { text: "Liquidity reserve · 7,000 USD", status: "illustrative" },
        { text: "Custodian confirms title", status: "pending" },
      ],
      card: {
        anchor: "bond",
        title: "The bond",
        main: { label: "Asset", value: "EGX Bonds" },
        rows: [{ label: "Issuer", value: "EGX Bond LLC" }],
        status: "illustrative",
      },
    },
    {
      no: "05",
      title: "Term Starts",
      text: "The administrator reconciles the purchase against the pool tokens. The six-month term starts on the investment value date. There is no early redemption, but holders can sell their tokens on the open market at any time. Each token keeps its class rate.",
      ledger: [
        { text: "Pool tokens at USD 1.00", status: "illustrative" },
        { text: "Term starts · investment value date", status: "proposed" },
      ],
    },
    {
      no: "06",
      title: "Redemption",
      text: "The term is fixed at six months. At month six the pool redeems every pool token and closes. Each holder receives the principal and the return in one payment. A larger holding gets a higher tier.",
      ledger: [
        { text: "Return · 12–18 % APY, by tier", status: "illustrative" },
        { text: "Floor · 7 % APY", status: "illustrative" },
      ],
      card: {
        anchor: "holding",
        title: "A 10,000 USDT holding",
        main: { label: "Paid at month six", value: "10,583 USDT" },
        rows: [
          { label: "Principal", value: "10,000" },
          { label: "Return · Kite tier, 12 % APY", value: "583" },
          { label: "Floor · 7 % APY", value: "10,344" },
        ],
        status: "illustrative",
      },
    },
  ] satisfies Stage[],
  marketplace: {
    label: "Open Access",
    heading: ["Project Finance,", "Open to Anyone."],
    text: "Project finance has been the business of banks and private funds. WebWing is building a marketplace where RWA and Web3 projects list pools and raise funds from anyone, onchain. The first pool is SkyWeb's, run by the same team that develops WebWing.",
    steps: [
      { title: "Read the pool", text: "Each pool shows what it funds, what it targets and who owes what, before anyone subscribes." },
      { title: "Pitch in", text: "Subscribe in USDT. Your money waits in escrow until the pool locks in. Then you receive pool tokens in your tier's class, which you can hold, transfer or sell." },
      { title: "Get paid at month six", text: "The term is fixed. At month six the pool redeems: your principal and the return, in one payment." },
    ],
    poolsLabel: "The First Pool",
    pools: [
      {
        name: "SkyWeb bond pool",
        manager: "SkyWeb program",
        status: "proposed" as Status,
        first: true,
        statusText: "First pool",
        rows: [
          { label: "Vehicle", value: "Cayman Islands fund" },
          { label: "Asset", value: "EGX Bonds, issued by EGX Bond LLC" },
          { label: "Cohort target", value: "350,000 USDT" },
          { label: "Term", value: "6 months, fixed" },
          { label: "Target return", value: "12–18 % APY, by tier" },
          { label: "Floor", value: "7 % APY" },
        ],
        href: APP,
        link: "View the pool",
      },
    ],
  },
  structure: {
    label: "Structure",
    heading: ["Five Records", "Define Every Pool."],
    text: "Every listing names the same five records before anyone subscribes, so pools from different managers can be read side by side.",
    columns: ["Record", "What it identifies", "First pool"],
    rows: [
      { icon: "manager", record: "Manager", what: "The accountable investment team and its mandate", example: "SkyWeb program" },
      { icon: "vehicle", record: "Legal vehicle", what: "The party that holds the assets or owes the claim", example: "Cayman fund class" },
      { icon: "pool", record: "Pool", what: "One strategy, with its own claim and payments", example: "EGX Bonds" },
      { icon: "series", record: "Terms series", what: "A versioned set of rates, fees, dates and rules", example: "SW-1, v0.3" },
      { icon: "cohort", record: "Funding cohort", what: "One subscription batch and its holders", example: "Cohort 1, 350,000 USDT" },
    ],
  },
  parties: {
    label: "Who Owes What",
    heading: ["Every Claim", "Has a Named Party."],
    text: "Each payment has one party that owes it. WebWing runs the platform and owes investors nothing.",
    nodes: [
      { icon: "issuer", name: "EGX Bond LLC", role: "Issues the EGX Bonds" },
      { icon: "vehicle", name: "Cayman Islands fund", role: "Holds the EGX Bonds for the fund class", checks: ["Administrator", "Custodian"] },
      { icon: "cohort", name: "Investors", role: "Hold pool tokens in three classes" },
    ],
    links: ["Return and principal", "Redemption at month six"],
    operator: { name: "WebWing", role: "Subscriptions, escrow, records and reporting. Owes investors nothing." },
  },
  open: {
    label: "Before Any Pool Opens",
    heading: ["Open Terms,", "Shown as Open."],
    text: "These items must be settled and evidenced before the first cohort can take money. Until then, the page shows them as open.",
    items: [
      { term: "Fund documents", detail: "Offering memorandum, terms series and the terms of the 7 % APY floor payout" },
      { term: "Custody", detail: "Who holds the EGX Bonds for the fund, and how title is confirmed" },
      { term: "Fund and distribution route", detail: "Permitted investors and minimum ticket in each jurisdiction" },
      { term: "Expenses and support", detail: "Final fund, platform and conversion costs; any funded expense support" },
    ],
  },
  research: {
    label: "Research",
    heading: ["Read the Design", "before the Product."],
    items: [
      { title: "Product guide", meta: "Seven chapters · follows one pool end to end", href: GUIDE },
    ],
  },
  howTeaser: {
    label: "How a Pool Works",
    heading: ["Three Phases,", "Six Months."],
    phases: [
      { name: "Subscribe", text: "Investors pitch in. Money waits in escrow until the target is reached." },
      { name: "Invest", text: "Pool tokens are minted when the pool locks in. The fund buys the asset and the custodian confirms title." },
      { name: "Redeem", text: "At month six the pool pays back the principal and the return, in one payment." },
    ],
    link: { label: "See how a pool works", href: HOW },
  },
  howPage: {
    label: "How It Works",
    heading: ["How a Pool", "Takes Flight."],
    lede: "Follow the first pool from its first subscription to redemption at month six, then see who owes what and the records behind every pool.",
  },
  cta: {
    label: "Next Step",
    heading: "Follow the First Pool from Escrow to Month Six.",
    text: "The guide explains each stage with worked figures and names the party responsible for every step.",
    button: { label: "Read the Guide", href: GUIDE },
  },
  /** The papers, served from site/public/papers (copied there by scripts/export-paper.mjs). */
  papers: [
    { title: "White paper", meta: "v0.4 · PDF", href: "papers/webwing-white-paper-v0.4.pdf" },
    { title: "Litepaper", meta: "v0.4 · PDF", href: "papers/webwing-litepaper-v0.4.pdf" },
  ],
  footer: {
    note: "Nothing on this site is an offer or solicitation to buy any security or fund interest. Rates, sizes and dates are illustrative and can change. Capital in any pool is at risk.",
    date: "WebWing · 2026",
  },
};
