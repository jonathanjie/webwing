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
  meta: { title: "WebWing | Project finance demo" },
  nav: {
    brand: "WebWing",
    by: "Project finance demo",
    links: [
      { label: "The Pool", href: "#marketplace" },
      { label: "How It Works", href: HOW },
    ],
    cta: { label: "Try the demo", href: APP },
  },
  hero: {
    label: "Project finance demo",
    headline: ["Where Projects", "Take Flight."],
    lede: "Try a six-month bond pool with simulated funds. Follow the money from escrow to maturity and see what happens if funding falls short.",
    /** The drawing's title block, bottom right of the hero, as on an engineering sheet. */
    titleBlock: [
      { label: "Drawing", value: "WebWing · Pool 01" },
      { label: "Manager", value: "SkyWeb" },
      { label: "Sheet", value: "01 of 08" },
      { label: "Scale", value: "1 : 40" },
    ],
    primary: { label: "Explore the pool", href: APP },
    secondary: { label: "Read the guide", href: GUIDE },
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
      text: "The SkyWeb example shows the asset, funding target and timeline. Fees, eligibility and fund documents still need approval. No investments are open.",
      ledger: [
        { text: "Terms series SW-1 · demo", status: "proposed" },
        { text: "Structure · illustrative fund class", status: "proposed" },
      ],
    },
    {
      no: "02",
      title: "Subscriptions in Escrow",
      text: "This simulation uses sample USDT. In a live pool, only eligible investors could subscribe. Hatched blocks show money still in escrow.",
      ledger: [
        { text: "Eligibility and wallet control checked", status: "pending" },
        { text: "Escrow · 215,000 of 350,000 USDT", status: "illustrative" },
      ],
    },
    {
      no: "03",
      title: "Pool Locks In",
      text: "Reaching the target closes subscriptions. Each wallet’s total sets its class. Tokens are issued after lock-in. If the pool falls short, each subscriber can claim a refund.",
      ledger: [
        { text: "Cap reached · 350,000 USDT", status: "illustrative" },
        { text: "Pool tokens minted · three classes", status: "proposed" },
      ],
    },
    {
      no: "04",
      title: "Bond Purchase",
      text: "In the example, the fund buys bonds. The administrator must verify settlement with the custodian. Cash released from escrow may be lost if settlement fails.",
      ledger: [
        { text: "Bond purchase · 343,000 USD", status: "pending" },
        { text: "Liquidity reserve · 7,000 USD", status: "illustrative" },
        { text: "Custodian confirms title", status: "pending" },
      ],
      card: {
        anchor: "bond",
        title: "The bond",
        main: { label: "Asset", value: "Bonds" },
        rows: [{ label: "Type", value: "Debt" }],
        status: "illustrative",
      },
    },
    {
      no: "05",
      title: "Term Starts",
      text: "A six-month term starts on the investment value date. There is no early redemption. Transfers require eligible recipients. There may be no buyer.",
      ledger: [
        { text: "Model value · 1.00 USDT per token", status: "illustrative" },
        { text: "Term starts · investment value date", status: "proposed" },
      ],
    },
    {
      no: "06",
      title: "Redemption",
      text: "At month six, holders can claim only what the pool has funded. This example shows a fully funded target. A shortfall could reduce the payment or cause a loss of principal.",
      ledger: [
        { text: "Return · 12–18 % APY, by tier", status: "illustrative" },
        { text: "Lower example · 7 % APY", status: "illustrative" },
      ],
      card: {
        anchor: "holding",
        title: "A 10,000 USDT holding",
        main: { label: "Fully funded example", value: "10,583 USDT" },
        rows: [
          { label: "Principal", value: "10,000" },
          { label: "Kite tier · 12 % APY", value: "583" },
          { label: "Lower example · 7 % APY", value: "10,344" },
        ],
        status: "illustrative",
      },
    },
  ] satisfies Stage[],
  marketplace: {
    label: "SkyWeb demo",
    heading: ["Project Finance,", "Step by Step."],
    text: "WebWing models how projects could raise capital from eligible investors. This demo uses a fictional balance and a sample bond pool. SkyWeb and WebWing share a development team.",
    steps: [
      { title: "Explore the terms", text: "See the funding target, term and risks. None of these figures is a live offer." },
      { title: "Try a subscription", text: "Use a demo wallet. If the target is missed, try claiming the simulated funds back from escrow." },
      { title: "Compare outcomes", text: "Compare two funding scenarios at maturity. Actual payments could be lower, including a total loss." },
    ],
    poolsLabel: "Example pool",
    pools: [
      {
        name: "SkyWeb bond pool",
        manager: "SkyWeb program",
        status: "proposed" as Status,
        first: true,
        statusText: "Demo pool",
        rows: [
          { label: "Vehicle", value: "Example fund" },
          { label: "Asset", value: "Bonds" },
          { label: "Cohort target", value: "350,000 USDT" },
          { label: "Term", value: "6 months, fixed" },
          { label: "Illustrative target", value: "12–18 % APY, by tier" },
          { label: "Capital at risk", value: "Up to 100% loss" },
        ],
        href: APP,
        link: "Open demo pool",
      },
    ],
  },
  structure: {
    label: "Structure",
    heading: ["Five Records", "Define Every Pool."],
    text: "These five records describe the simulated pool. Final terms would have to be approved before a live offer.",
    columns: ["Record", "What it identifies", "Demo pool"],
    rows: [
      { icon: "manager", record: "Manager", what: "The accountable investment team and its mandate", example: "SkyWeb program" },
      { icon: "vehicle", record: "Legal vehicle", what: "The party that holds the assets or owes the claim", example: "Example fund class" },
      { icon: "pool", record: "Pool", what: "One strategy, with its own claim and payments", example: "Bonds" },
      { icon: "series", record: "Terms series", what: "A versioned set of rates, fees, dates and rules", example: "SW-1 demo" },
      { icon: "cohort", record: "Funding cohort", what: "One subscription batch and its holders", example: "Cohort 1, 350,000 USDT" },
    ],
  },
  parties: {
    label: "Who Owes What",
    heading: ["Every Claim", "Has a Named Party."],
    text: "In this model the issuer owes the fund, and the fund is responsible for payments to investors. WebWing supplies the software.",
    nodes: [
      { icon: "issuer", name: "Bond issuer", role: "Issues the bonds" },
      { icon: "vehicle", name: "Example fund", role: "Holds bonds for the fund class", checks: ["Administrator", "Custodian"] },
      { icon: "cohort", name: "Investors", role: "Hold pool tokens in three classes" },
    ],
    links: ["Return and principal", "Redemption at month six"],
    operator: { name: "WebWing", role: "Provides the software and records." },
  },
  open: {
    label: "Before Any Pool Opens",
    heading: ["Open Terms,", "Shown as Open."],
    text: "These items must be settled and evidenced before the first cohort can take money. Until then, the page shows them as open.",
    items: [
      { term: "Fund documents", detail: "Fund documents, fees and conditions for any minimum payout" },
      { term: "Custody", detail: "Which custodian holds the bonds and verifies title" },
      { term: "Fund and distribution route", detail: "Permitted investors and minimum ticket in each jurisdiction" },
      { term: "Expenses and support", detail: "Costs of the fund, platform and currency conversion" },
    ],
  },
  research: {
    label: "Research",
    heading: ["Read the", "Pool Guide."],
    items: [
      { title: "Product guide", meta: "Eight chapters · worked examples and risks", href: GUIDE },
    ],
  },
  howTeaser: {
    label: "How a Pool Works",
    heading: ["Three Phases,", "Six Months."],
    phases: [
      { name: "Subscribe", text: "Simulated funds wait in escrow. If the target is missed, subscribers can claim refunds." },
      { name: "Invest", text: "After lock-in, tokens are issued in three classes. Settlement requires custody confirmation." },
      { name: "Redeem", text: "Only funded amounts can be claimed at maturity. Capital is at risk." },
    ],
    link: { label: "See how a pool works", href: HOW },
  },
  howPage: {
    label: "How It Works · Demo",
    heading: ["How a Pool", "Takes Flight."],
    lede: "Follow an example subscription, explore how escrow works and see what a holder can claim. This simulation uses no real funds.",
  },
  cta: {
    label: "Next Step",
    heading: "Follow the First Pool from Escrow to Month Six.",
    text: "The guide explains each stage with worked figures and names the party responsible for every step.",
    button: { label: "Read the Guide", href: GUIDE },
  },
  /** The papers, served from site/public/papers (copied there by scripts/export-paper.mjs). */
  papers: [
    { title: "White paper", meta: "v0.5 · PDF", href: "papers/webwing-white-paper-v0.5.pdf" },
    { title: "Litepaper", meta: "v0.5 · PDF", href: "papers/webwing-litepaper-v0.5.pdf" },
  ],
  footer: {
    note: "Demo only. WebWing is not accepting investments. This is not an offer or solicitation. All balances, dates and returns are illustrative. Real investments can lose all their value.",
    date: "WebWing · 2026",
  },
};
