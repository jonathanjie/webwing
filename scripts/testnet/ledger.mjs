/** Read-only accounting for WebWing's Base Sepolia pool and isolated replicas. All amounts use base units. */
export const stages = ["Subscriptions open", "Refunds open", "Locked in", "Settlement failed", "Active", "Redemption", "Resolved"];
export const classes = ["Kite", "Glider", "Flyer"];
export const actions = ["Subscriptions", "Releases", "Transfers", "Claims", "Refunds"];
export const sum = values => values.reduce((total, value) => total + value, 0n);
const day = 86400n;
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

// Count receipts by direction, counterparties and exact base units. A batch can contain
// more than one identical transfer. Separate transactions cannot offset one another.
export function cashMatches(events, transfers, pool) {
  const expected = new Map();
  const key = (hash, from, to, amount) => [hash, from, to, amount].join("/").toLowerCase();
  for (const { name, hash, args: a } of events) {
    let from = pool, to = pool, amount = a.amount;
    switch (name) {
      case "Subscribed": from = a.holder; break;
      case "RedemptionDeposited": from = a.from; amount = a.credited; break;
      case "Claimed":
      case "Refunded": to = a.holder; break;
      case "ReleaseExecuted":
      case "RecoveryCostsWithdrawn": to = a.recipient; break;
      case "SurplusSwept": to = a.to; break;
      default: continue;
    }
    if (amount === 0n) continue;
    const id = key(hash, from, to, amount);
    expected.set(id, (expected.get(id) ?? 0) + 1);
  }
  for (const { hash, args: { from, to, value } } of transfers) {
    if (value === 0n || same(from, to)) continue;
    const id = key(hash, from, to, value);
    const count = expected.get(id);
    if (!count) return false;
    if (count === 1) expected.delete(id);
    else expected.set(id, count - 1);
  }
  return expected.size === 0;
}

export function aggregate(events, terms) {
  const book = {
    subscribed: 0n, refunded: 0n, released: 0n, deposited: 0n, costs: 0n, paid: 0n, swept: 0n,
    minted: [0n, 0n, 0n], burned: 0n, funded: [0n, 0n, 0n, 0n], approvedCosts: 0n,
    destinationMatches: true, failureRecorded: false, counts: {}, pendingReleases: [],
  };
  const releases = new Map();
  const scheduled = new Set();
  for (const { name, args: a } of events) {
    book.counts[name] = (book.counts[name] ?? 0) + 1;
    switch (name) {
      case "Subscribed": book.subscribed += a.amount; break;
      case "Refunded": book.refunded += a.amount; break;
      case "TokensMinted": book.minted[a.cls] += a.amount; break;
      case "ReleaseProposed": releases.set(a.id, { id: a.id, amount: a.amount, approved: false }); break;
      case "ReleaseApproved": {
        const proposal = releases.get(a.id);
        if (proposal) proposal.approved = true;
        break;
      }
      case "ReleaseExecuted": {
        const proposal = releases.get(a.id);
        book.destinationMatches &&= !!proposal?.approved && proposal.amount === a.amount && same(a.recipient, terms.settlementRecipient);
        releases.delete(a.id);
        book.released += a.amount;
        break;
      }
      case "SettlementFailedAt":
        book.funded[1] = a.unreleased;
        book.failureRecorded = true;
        break;
      case "RedemptionDeposited":
        book.deposited += a.credited;
        book.funded = [...a.funded];
        break;
      case "RecoveryCostsApproved": book.approvedCosts += a.amount; break;
      case "RecoveryCostsWithdrawn": book.costs += a.amount; break;
      case "Claimed":
        book.paid += a.amount;
        book.burned += a.tokensBurned;
        break;
      case "SurplusSwept":
        book.destinationMatches &&= same(a.to, terms.reconciliationAddress);
        book.swept += a.amount;
        break;
      case "CallScheduled": scheduled.add(a.id); break;
      case "CallExecuted":
      case "Cancelled": scheduled.delete(a.id); break;
    }
  }
  book.pendingReleases = [...releases.values()];
  book.scheduled = scheduled.size;
  return book;
}

/** Cutoffs follow the actual stage clock. Subscription ends at deadline. Settlement fails strictly after the cutoff. */
export function deadlines(info, timestamp, grace, lead = day) {
  const alerts = [];
  const add = (id, severity, message) => alerts.push({ id, severity, message });
  const cutoff = info.latestSettlementTime + grace;
  const fullyReleased = info.released === info.cap;
  const { stage, deadline, latestSettlementTime: last, maturity } = info;
  let next = null;
  if (stage === 0) {
    next = { name: "Subscription close", at: deadline };
    if (timestamp + lead >= deadline)
      add("subscription-due", "warning", "Check accepted funds before the deadline. Unfilled pools move to refunds.");
  } else if (stage === 1 && info.totalAccepted > 0n) {
    add("refunds-open", "warning", "Reconcile each outstanding refund against the original accepted amount.");
  } else if (stage === 2) {
    if (info.totalMinted < info.totalAccepted)
      add("issuance", "warning", "Complete issuance in estimated batches of up to 64 holders. Recheck individual claims first.");
    if (!fullyReleased) {
      next = { name: "Release deadline", at: last };
      if (timestamp + lead >= last)
        add("release-due", "urgent", "Full release is outstanding. Escalate to the administrator before the settlement cutoff.");
    } else {
      next = timestamp < last ? { name: "Settlement deadline", at: last } : { name: "Confirmation cutoff", at: cutoff };
      if (timestamp >= last)
        add("confirmation-late", "urgent", "All cash has been released. Settlement confirmation remains outstanding after the scheduled window.");
      else if (timestamp + lead >= last)
        add("confirmation-due", "warning", "The administrator still needs to confirm settlement against the custody record.");
      if (timestamp + lead >= cutoff)
        add("grace-ending", "urgent", "The confirmation window is ending. After the cutoff only principal is owed.");
    }
  } else if (stage === 3 && info.funded[1] < info.owed[1]) {
    add("settlement-failed", "urgent", "Settlement failed. Check unreleased funds and recoveries. Only principal is owed.");
  } else if (stage === 4) {
    next = { name: "Maturity", at: maturity };
    if (timestamp + lead >= maturity)
      add("maturity-due", "warning", "Confirm the administrator’s payment schedule and prepare the redemption ledger.");
  } else if (stage === 5 && sum(info.owed) > sum(info.funded)) {
    add("payment-due", "warning", "Redemption remains partly or wholly unfunded. Reconcile the outstanding tranches.");
  }
  return { next, alerts, cutoff };
}

export function reconcile({ info, book, usdc, supply, timestamp, grace, pauses, controls = [] }) {
  const { alerts, next, cutoff } = deadlines(info, timestamp, grace);
  if (book.scheduled)
    alerts.push({ id: "governance-queued", severity: "warning", message: "The timelock has pending operations. Confirm the scheduled calls with the independent canceller." });
  for (const name of pauses)
    alerts.push({ id: "paused-" + name.toLowerCase(), severity: "urgent", message: name + " paused. Confirm the ratification or expiry time with the guardian." });
  const checks = [];
  function check(label, ok) {
    checks.push({ label, ok });
    if (!ok) alerts.push({ id: "check-" + checks.length, severity: "urgent", message: label + " needs review. Suspend operational sign-off until reconciled." });
  }
  for (const { label, ok } of controls) check(label, ok);
  const accepted = book.subscribed - book.refunded;
  const minted = sum(book.minted);
  const expected = accepted - book.released + book.deposited - book.paid - book.costs - book.swept;
  const difference = usdc - expected;
  const escrow = info.stage <= 2 ? accepted - book.released : 0n;
  const unpaidCosts = info.funded[0] - book.costs;
  // Only internally accounted cash can fund claims. An unsolicited transfer is outside the pool ledger.
  const reserve = expected - escrow - unpaidCosts - info.surplus;
  const allocated = [...book.funded];
  // The view transitions at timeout even before the first transaction records the failure.
  if (info.stage === 3 && !book.failureRecorded) allocated[1] = accepted - book.released;
  check("Subscriptions and refunds", accepted === info.totalAccepted && accepted >= 0n && accepted <= info.cap);
  check("Issuance and burns", minted === info.totalMinted && minted <= accepted && minted - book.burned === sum(supply));
  check("Class token supplies", supply.every((v, i) => v === info.supply[i] && v <= book.minted[i]));
  check("Release approvals and destinations", book.destinationMatches && book.released === info.released && book.released <= accepted);
  check("Payment allocations", allocated.every((v, i) => v === info.funded[i] && v <= info.owed[i]) && book.approvedCosts === info.owed[0]);
  check("Accounted reserves", escrow >= 0n && reserve >= 0n && unpaidCosts >= 0n && reserve + book.paid <= sum(info.funded.slice(1)));
  check("USDC balance and event ledger", difference === 0n);
  const ceiling = info.stage === 2 && info.released === info.totalAccepted ? cutoff : null;
  return {
    stage: stages[info.stage], next, confirmationCutoff: ceiling, alerts, checks,
    status: alerts.some(a => a.severity === "urgent") ? "Review now" : alerts.length ? "Attention" : "Checks passed",
    cash: { usdc, expected, difference, escrow, unpaidCosts, reserve, surplus: info.surplus },
    remaining: info.cap - info.totalAccepted, unissued: info.totalAccepted - info.totalMinted,
    outstanding: info.owed.map((v, i) => v - info.funded[i]),
  };
}
