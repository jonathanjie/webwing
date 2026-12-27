// Public demo copy. Financial numbers come from app/data.ts.
export type Status = "proposed" | "illustrative" | "pending" | "open" | "evidenced";
export const HIDDEN_STATUSES = new Set<Status>(["proposed"]);
export const STATUS_LABEL: Record<Status, string> = {
  proposed: "Proposed",
  illustrative: "Illustrative",
  pending: "Pending",
  open: "Open term",
  evidenced: "Evidenced",
};

export const copy = {
  hero: {
    label: "Project finance demo",
    headline: ["Where projects", "take flight."],
    lede: "Explore a six-month bond pool with simulated funds. Follow the cash from escrow to maturity and see how a shortfall affects repayment.",
  },
  about: {
    label: "Inside the pool",
    title: "How the money moves",
    text: "SkyWeb manages the example fund. WebWing provides the software. The two share a development team.",
    steps: [
      { title: "Subscription", text: "Subscriptions stay in escrow until the target is met. If the pool falls short at the deadline, each subscriber can claim a refund." },
      { title: "Bond purchase", text: "At the target, the pool closes to new subscriptions. The fund uses the released cash to buy bonds. Settlement can fail." },
      { title: "Repayment", text: "At maturity, holders can claim only the cash available. Payments can be partial, delayed or zero." },
    ],
  },
  reading: {
    intro: "Review the assumptions, the calculation behind each example and the terms still open for approval.",
    items: [
      { title: "Product guide", meta: "Online", href: "guide/" },
      { title: "Litepaper", meta: "PDF · v0.5", href: "papers/webwing-litepaper-v0.5.pdf" },
      { title: "White paper", meta: "PDF · v0.5", href: "papers/webwing-white-paper-v0.5.pdf" },
    ],
  },
};
