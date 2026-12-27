// The demo store: everything the demo wallet has done in the first pool, and the stage the demo clock is at.
//
// The store keeps only base facts (how much the wallet subscribed, what it refunded, transferred and claimed).
// Balances are worked out from those facts, so a jump between stages on the demo bar can never leave the
// figures out of step. A live app replaces this module with reads from the chain.
import { type ClassName, type Stage, demoRecipient, demoWallet, hasTokens, paymentPerToken, pool, stageInfo, tierByName, tierFor } from "../data";

export type ActivityKind = "subscribe" | "refund" | "mint" | "transfer" | "claim";
export type Activity = { id: number; at: string; kind: ActivityKind; text: string; amount: number; unit: "USDT" | ClassName; tx: string };
export type Transfer = { cls: ClassName; amount: number; to: string };

type Facts = {
  stage: Stage;
  connected: boolean;
  subscribed: number; // USDT this wallet put into escrow
  refunded: boolean; // the wallet took its USDT back after a missed target
  transfers: Transfer[]; // pool tokens sent to other wallets
  claimedUsdt: number; // USDT paid to the wallet at month six; 0 until claimed
  activity: Activity[]; // oldest first
};

const STORAGE_KEY = "webwing-demo-v2"; // change the version when the shape of Facts changes
/** When a viewer jumps past subscribing with no position, the demo subscribes this much for them (Glider). */
const SEED_SUBSCRIPTION = 25_000;

const initialFacts = (): Facts => ({ stage: "subscribing", connected: false, subscribed: 0, refunded: false, transfers: [], claimedUsdt: 0, activity: [] });

let facts: Facts = load();
const listeners = new Set<() => void>();

// ------------------------------------------------------------------------------------------------ persistence

function load(): Facts {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    const parsed = saved ? (JSON.parse(saved) as Partial<Facts>) : null;
    if (parsed && typeof parsed.subscribed === "number" && Array.isArray(parsed.activity)) return { ...initialFacts(), ...parsed };
  } catch {
    // Storage can be blocked (private windows, previews). The demo then starts fresh on each load.
  }
  return initialFacts();
}

function save() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(facts));
  } catch {
    // See load(): the demo still works without storage.
  }
}

function commit() {
  save();
  listeners.forEach((listener) => listener());
}

/** Call `listener` after every change. Returns a function that stops the calls. */
export function onChange(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// ------------------------------------------------------------------------------------------------ derived figures

/** The class the wallet's tokens were minted in: set by its total accepted USDT at lock-in. */
export const mintedClass = (): ClassName => tierFor(facts.subscribed).name;

/** Pool tokens the wallet holds now, by class. One token for each accepted USDT, less transfers and claims. */
export function tokens(): Record<ClassName, number> {
  const held: Record<ClassName, number> = { Kite: 0, Glider: 0, Flyer: 0 };
  if (!hasTokens(facts.stage) || facts.subscribed === 0 || facts.claimedUsdt > 0) return held;
  held[mintedClass()] = facts.subscribed;
  for (const transfer of facts.transfers) held[transfer.cls] -= transfer.amount;
  return held;
}

/** What the wallet can claim at month six: every token it holds times its class payment (or the lower example). */
export function paymentDue(): number {
  if (facts.stage !== "matured" && facts.stage !== "blackswan") return 0;
  const blackSwan = facts.stage === "blackswan";
  return Object.entries(tokens()).reduce((sum, [cls, count]) => sum + count * paymentPerToken(tierByName(cls as ClassName).apy, blackSwan), 0);
}

/** USDT the wallet holds outside the pool. */
export function walletUsdt(): number {
  if (!facts.connected) return 0;
  const refund = facts.refunded ? facts.subscribed : 0;
  return demoWallet.balance - facts.subscribed + refund + facts.claimedUsdt;
}

/** USDT this wallet has in escrow now: before lock-in, or after a missed target until it is refunded. */
export function inEscrow(): number {
  if (facts.stage === "subscribing") return facts.subscribed;
  if (facts.stage === "missed" && !facts.refunded) return facts.subscribed;
  return 0;
}

/** USDT in escrow for the whole pool, or the cap once the pool has locked in. */
export function poolRaised(): number {
  if (hasTokens(facts.stage)) return pool.target;
  // A missed target is below the cap by definition: other subscribers shrink so the demo stays consistent.
  if (facts.stage === "missed") return Math.min(pool.raised, pool.target - facts.subscribed - pool.minimum) + inEscrow();
  return pool.raised + facts.subscribed;
}

/** True while a demo transaction is confirming: the demo bar does not change stage then. */
let busy = false;
export const isBusy = () => busy;
export function setBusy(value: boolean) {
  busy = value;
  commit();
}

/** A read-only view of the base facts, for views that need them. */
export const state = (): Readonly<Facts> => facts;

// ------------------------------------------------------------------------------------------------ actions

function record(kind: ActivityKind, text: string, amount: number, unit: Activity["unit"], at = stageInfo(facts.stage).now) {
  const id = (facts.activity.at(-1)?.id ?? 0) + 1;
  facts.activity = [...facts.activity, { id, at: at.toISOString(), kind, text, amount, unit, tx: `Demo #${id}` }];
}

export function connect() {
  facts = { ...facts, connected: true };
  commit();
}

/** Move `amount` USDT from the wallet into escrow. The caller has already checked the amount. */
export function subscribe(amount: number) {
  facts = { ...facts, subscribed: facts.subscribed + amount };
  record("subscribe", "Subscribed to escrow", amount, "USDT");
  commit();
  // The pool locks in the moment it reaches the cap.
  if (poolRaised() >= pool.target) setStage("locked");
}

export function claimRefund() {
  if (facts.stage !== "missed" || facts.refunded || facts.subscribed === 0) return;
  facts = { ...facts, refunded: true };
  record("refund", "Refund from escrow", facts.subscribed, "USDT");
  commit();
}

/** Send pool tokens to another wallet. The class goes with the tokens. Returns a problem, or null when sent. */
export function transfer(cls: ClassName, amount: number, to: string): string | null {
  if (to !== demoRecipient) return "Use the sample wallet.";
  if (!Number.isInteger(amount) || amount <= 0) return "Enter a whole number of tokens.";
  if (amount > tokens()[cls]) return `You hold ${tokens()[cls]} ${cls} tokens.`;
  if (facts.stage === "matured" || facts.stage === "blackswan") return "Claim the payment instead: the term has ended.";
  facts = { ...facts, transfers: [...facts.transfers, { cls, amount, to }] };
  record("transfer", `Sent to ${to}`, amount, cls);
  commit();
  return null;
}

export function claim() {
  const due = paymentDue();
  if (due <= 0 || facts.claimedUsdt > 0) return;
  facts = { ...facts, claimedUsdt: due };
  record("claim", facts.stage === "blackswan" ? "Lower funding example claimed" : "Payment claimed", due, "USDT");
  commit();
}

/**
 * Jump the demo clock to `next`. Actions that belong to other stages are undone, so each stage shows a clean
 * position: a refund exists only after a missed target, tokens only after lock-in, a claim only at month six.
 * A jump past subscribing with no position subscribes SEED_SUBSCRIPTION for the demo wallet.
 */
export function setStage(next: Stage) {
  if (busy || next === facts.stage) return;
  // Rewind the final contribution when replaying a subscription that filled the cap.
  if (next === "subscribing" && pool.raised + facts.subscribed >= pool.target) {
    const last = facts.activity.filter(item => item.kind === "subscribe").at(-1);
    if (last) facts = { ...facts, subscribed: facts.subscribed - last.amount, activity: facts.activity.filter(item => item !== last) };
  }
  // Rewinding to a pre-transfer stage also rewinds any later transfers.
  if (next === "locked" && facts.stage !== "subscribing") {
    facts = { ...facts, transfers: [], activity: facts.activity.filter((item) => item.kind !== "transfer") };
  }
  if (next !== "subscribing" && facts.subscribed === 0) {
    facts = { ...facts, connected: true, subscribed: SEED_SUBSCRIPTION };
    record("subscribe", "Subscribed to escrow", SEED_SUBSCRIPTION, "USDT", stageInfo("subscribing").now);
  }
  // Which recorded actions can exist at the new stage. A claim belongs to one ending, so any stage change drops it.
  const belongs: Record<ActivityKind, boolean> = {
    subscribe: true,
    refund: next === "missed",
    mint: hasTokens(next),
    transfer: hasTokens(next),
    claim: false,
  };
  facts = {
    ...facts,
    stage: next,
    refunded: belongs.refund && facts.refunded,
    transfers: belongs.transfer ? facts.transfers : [],
    claimedUsdt: 0,
    activity: facts.activity.filter((item) => belongs[item.kind]),
  };
  if (hasTokens(next) && !facts.activity.some((item) => item.kind === "mint")) {
    record("mint", `${mintedClass()} tokens issued after lock-in`, facts.subscribed, mintedClass(), stageInfo("locked").now);
  }
  commit();
}

export function reset() {
  if (busy) return;
  facts = initialFacts();
  commit();
}
