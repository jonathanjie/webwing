import "../../styles/app-pool.css";
// The pool page: the first pool's funding, tiers, terms and documents, with a card in the aside that
// changes with the stage (subscribe, refund, tokens, payment).
//
// Focal point: how far the pool is to its target (the raised figure and the funding ruler).
// Signature: the redemption payment is worked out from the amount typed in the Subscribe card.
import { documents, facts, hasTokens, indicativePrice, openTerms, parties, paymentPerToken, pool, redemption, redemptionDate, stageInfo, tierByName, tierRange, tiers } from "../data";
import { cents, date, percent, price, shortHex, escapeHtml, tag, usdt } from "../format";
import { claim, claimRefund, connect, inEscrow, isBusy, mintedClass, onChange, paymentDue, poolRaised, setBusy, state as store, subscribe, tokens, walletUsdt } from "../store";

import { isLive } from "../store";
import { mountLivePool } from "./live";
import { actionButton, figure, stageCard, type Row } from "./parts";

const ROOT = "../";
const QUICK_AMOUNTS = tiers.map((tier) => tier.from); // one button for the start of each tier
const DAY_MS = 86_400_000;

/** What only this view tracks: the form draft. Money and the stage live in the store. */
const draft = {
  amount: 10_000,
  accepted: false,
};

// ------------------------------------------------------------------------------------------------ markup

function rulerTicks() {
  const ticks: string[] = [];
  const step = 25_000;
  for (let value = 0; value <= pool.target; value += step) {
    const major = value % 50_000 === 0;
    const left = (value / pool.target) * 100;
    ticks.push(`<span class="tick${major ? " is-major" : ""}" style="left:${left}%">${major ? `<i>${value === 0 ? "0" : `${value / 1000}k`}</i>` : ""}</span>`);
  }
  return ticks.join("");
}

function moneyPath() {
  const [issuer, vehicle, investors] = parties;
  const node = (x: number, name: string, role: string, capital = false) => `
    <circle cx="${x}" cy="56" r="22" class="path-node"/>${capital ? `<circle cx="${x}" cy="56" r="7" class="path-capital"/>` : ""}
    <text x="${x}" y="104" class="path-name">${name}</text>
    <text x="${x}" y="124" class="path-role">${role}</text>`;
  return `<svg class="money-path" viewBox="0 0 720 190" role="img" aria-label="The ${vehicle.name} holds EGX Bonds issued by ${issuer.name}. The ${vehicle.name} pays ${investors.name.toLowerCase()} at month six. WebWing runs the platform and owes investors nothing.">
    <defs><marker id="arrowhead" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" class="path-arrow"/></marker></defs>
    <path d="M122 56H330" class="path-asset"/><text x="226" y="40" class="path-label">EGX Bonds</text>
    <path d="M390 56H598" class="path-cash" marker-end="url(#arrowhead)"/><text x="494" y="40" class="path-label">One payment at month six</text>
    ${node(90, issuer.name, "Issues the bonds")}${node(360, vehicle.name, "Holds the bonds", true)}${node(630, investors.name, "Hold pool tokens")}
    <path d="M90 160H630M90 152V168M630 152V168" class="path-operator"/>
    <text x="360" y="184" class="path-role">WebWing · subscriptions, escrow, records · owes investors nothing</text>
  </svg>`;
}

function page() {
  return `
    <nav class="crumbs" aria-label="Breadcrumb"><a href="./">Pools</a><span aria-hidden="true">/</span><span aria-current="page">${pool.name}</span></nav>

    <section class="pool-head">
      <div class="pool-title">
        <p class="label">${pool.manager} · ${pool.series}</p>
        <h1>${pool.name} <span class="cohort">${pool.cohort}</span></h1>
        <p class="pool-state"><i class="state-dot" aria-hidden="true"></i><strong data-status></strong><span data-closes></span></p>
      </div>
      <figure class="pool-cover"><img src="${ROOT}pools/skyweb-cohort-1.jpg" alt="Presentation model of the pool: a frosted vessel of balsa units on a plinth" width="1440" height="880"></figure>
    </section>

    <div class="app-columns">
      <div class="app-content">
        <section class="funding" aria-labelledby="funding-heading">
          <h2 id="funding-heading" class="visually-hidden">Funding</h2>
          <div class="funding-figure">
            <p class="hero-figure"><span data-raised></span><small data-funding-label></small></p>
            <p class="funding-of">of <strong>${usdt.format(pool.target)}</strong> target · <span data-share></span></p>
          </div>
          <div class="ruler" role="meter" aria-valuemin="0" aria-valuemax="${pool.target}" aria-label="Raised so far" data-ruler>
            <div class="ruler-track"><span class="ruler-fill" data-fill></span><span class="ruler-yours" data-yours></span></div>
            <div class="ruler-ticks" aria-hidden="true">${rulerTicks()}</div>
          </div>
          <dl class="fact-strip">
            <div><dt>Subscribers</dt><dd data-subscribers></dd></div>
            <div><dt data-deadline-label></dt><dd data-deadline></dd></div>
            <div><dt>Target return</dt><dd class="fact-wrap"><span class="nowrap">${percent(tiers[0].apy)}–${percent(tiers[tiers.length - 1].apy)} APY</span> ${tag("illustrative")}</dd></div>
            <div><dt>Term</dt><dd>6 months, fixed</dd></div>
          </dl>
        </section>

        <section class="panel" aria-labelledby="tiers-heading">
          <header class="panel-head"><h2 id="tiers-heading">Return tiers</h2><p>Set by your total in the pool · targets ${tag("illustrative")}</p></header>
          <table class="schedule tiers">
            <thead><tr><th scope="col">Tier</th><th scope="col">Your total, USDT</th><th scope="col" class="num">APY</th></tr></thead>
            <tbody>${tiers
              .map((tier) => {
                const [low, high] = tierRange(tier);
                return `<tr data-tier="${tier.name}"><td><strong>${tier.name}</strong></td><td class="range">${usdt.format(low)}–${usdt.format(high)}</td><td class="num">${percent(tier.apy)}</td></tr>`;
              })
              .join("")}</tbody>
          </table>
        </section>

        <section class="panel" aria-labelledby="schedule-heading">
          <header class="panel-head"><h2 id="schedule-heading">Your redemption</h2><p>On <strong data-schedule-amount></strong> · <span data-schedule-tier></span> · paid ${date(redemptionDate)} · targets ${tag("illustrative")}</p></header>
          <table class="schedule">
            <thead><tr><th scope="col">At month six</th><th scope="col" class="num">APY</th><th scope="col" class="num">USDT</th></tr></thead>
            <tbody data-schedule></tbody>
          </table>
        </section>

        <section class="panel" aria-labelledby="terms-heading">
          <header class="panel-head"><h2 id="terms-heading">Terms</h2><p>${pool.series}</p></header>
          <dl class="terms-grid">${facts.map((fact) => `<div><dt>${fact.label}</dt><dd>${fact.label === "Asset" ? `${fact.value}, held by the Cayman Islands fund` : fact.value}</dd></div>`).join("")}</dl>
        </section>

        <section class="panel" aria-labelledby="path-heading">
          <header class="panel-head"><h2 id="path-heading">Who owes what</h2></header>
          <div class="path-scroll">${moneyPath()}</div>
        </section>

        <section class="panel panel-split" aria-labelledby="documents-heading">
          <div>
            <header class="panel-head"><h2 id="documents-heading">Documents</h2></header>
            <ul class="doc-list">${documents
              .map((doc) => `<li>${"href" in doc ? `<a href="${doc.href}">` : "<div>"}<strong>${doc.title}</strong><small>${doc.meta}</small>${"href" in doc ? "</a>" : "</div>"}${"status" in doc && doc.status ? tag(doc.status) : `<span aria-hidden="true">→</span>`}</li>`)
              .join("")}</ul>
          </div>
          <div>
            <header class="panel-head"><h2>Open terms</h2></header>
            <ul class="open-mini">${openTerms.map((term) => `<li>${term}${tag("open")}</li>`).join("")}</ul>
          </div>
        </section>
      </div>

      <aside class="app-aside" aria-label="Your pool position">
        <form class="subscribe" data-subscribe novalidate>
          <h2>Subscribe</h2>
          <label class="amount-field"><span>Amount</span>
            <span class="amount-input"><input type="text" inputmode="numeric" autocomplete="off" data-amount aria-describedby="amount-help"><em>USDT</em></span>
          </label>
          <div class="quick">${QUICK_AMOUNTS.map((value) => `<button type="button" data-quick="${value}">${usdt.format(value)}</button>`).join("")}<button type="button" data-quick="max">Max</button></div>
          <p class="field-help" id="amount-help" data-help></p>
          <p class="tier-next" data-tier-next></p>
          <dl class="preview">
            <div><dt>Pool tokens</dt><dd data-units></dd></div>
            <div><dt>Held in escrow until</dt><dd>Target or ${date(pool.closes)}</dd></div>
            <div><dt>Return tier</dt><dd data-tier-now></dd></div>
            <div><dt>Your total at month six</dt><dd data-first></dd></div>
            <div><dt>Wallet balance</dt><dd data-balance>—</dd></div>
          </dl>
          <label class="accept"><input type="checkbox" data-accept><span>I have read terms series SW-1 and the risks.</span></label>
          <button class="button button-primary submit" type="submit" data-submit></button>
          <p class="result" role="status" aria-live="polite" data-result></p>
        </form>
        <section class="position" data-position hidden aria-labelledby="position-heading">
          <h2 id="position-heading">Your position</h2>
          <p class="position-figure"><span data-position-amount></span><small>USDT</small></p>
          <p class="position-state">${tag("pending")} In escrow until the pool reaches its target.</p>
        </section>
        <div data-stage-card aria-live="polite"></div>
      </aside>
    </div>`;
}


function positionCard() {
  const { stage, activity, refunded, claimedUsdt } = store();
  const cls = mintedClass();
  const count = tokens()[cls];
  const { apy } = tierByName(cls);
  const transferLink = '<a href="#/portfolio">Transfer tokens in Portfolio</a>';
  if (stage === "locked") return stageCard({
    label: "Pool locked in", figure: figure(usdt.format(count), "tokens"),
    rows: [{ label: "Class", value: cls }, { label: "Class APY", value: percent(apy) }, { label: "Value date", value: date(pool.valueDate) }],
    next: `Return starts ${date(pool.valueDate)}. ${transferLink}.`,
  });
  if (stage === "term") {
    const unitPrice = indicativePrice(apy, stageInfo(stage).now);
    return stageCard({
      label: "Your pool tokens · indicative value", figure: figure(cents.format(count * unitPrice), "USD"),
      rows: [{ label: `${cls} tokens`, value: `${usdt.format(count)} · ${percent(apy)} APY` },
        { label: "Indicative price", value: `${price.format(unitPrice)} USD` }, { label: "Payment date", value: date(redemptionDate) },
        { label: "Fund report", value: "No late or missed payment reported" }],
      next: `${transferLink}.`,
    });
  }
  const refund = stage === "missed";
  const settled = refund ? refunded : claimedUsdt > 0;
  const amount = refund ? (settled ? store().subscribed : inEscrow()) : (settled ? claimedUsdt : paymentDue());
  const blackSwan = stage === "blackswan";
  const kind = refund ? "refund" : "claim";
  const receipt = settled ? activity.filter((entry) => entry.kind === kind).at(-1) : undefined;
  const receiptLabel = refund ? "Refunded" : "Paid";
  const rows: Row[] = [];
  if (!refund) {
    const rate = paymentPerToken(apy, blackSwan);
    // Claiming clears the wallet's tokens. Recover the whole-token count from the payment.
    const paidTokens = settled ? Math.round(amount / rate) : count;
    rows.push({ label: `${cls} tokens`, value: usdt.format(paidTokens) }, { label: "Per token", value: price.format(rate) });
  }
  if (settled) rows.push({ label: receiptLabel, value: date(stageInfo(stage).now) });
  if (receipt) rows.push({ label: "Transaction", value: `<span title="${escapeHtml(receipt.tx)}">${escapeHtml(shortHex(receipt.tx))}</span>` });
  const floorText = "In the event of a black swan, the fund will pay out a 7 % APY payout.";
  const floorNote = blackSwan ? `<p class="pool-floor-note">${floorText}</p>` : "";
  const button = actionButton(kind, isBusy() ? "Confirming…" : refund ? "Claim refund" : "Claim payment", isBusy() || amount <= 0);
  return stageCard({
    label: settled ? receiptLabel : refund ? "Target missed · in escrow" : blackSwan ? "Floor payout due" : "Payment due",
    status: settled ? "evidenced" : undefined,
    figure: figure((refund ? usdt : cents).format(amount), "USDT"), rows,
    action: settled ? undefined : floorNote + button,
    next: settled && blackSwan ? floorText : undefined,
  });
}

// ------------------------------------------------------------------------------------------------ behaviour

export function mountPool(root: HTMLElement) {
  if (isLive) return mountLivePool(root);
  root.innerHTML = page();
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const amountInput = $<HTMLInputElement>("[data-amount]");
  const acceptBox = $<HTMLInputElement>("[data-accept]");
  const submit = $<HTMLButtonElement>("[data-submit]");

  const subscribed = () => store().subscribed;
  const room = () => pool.target - poolRaised();

  function amountProblem(): string | null {
    if (!Number.isFinite(draft.amount) || draft.amount <= 0) return "Enter an amount in USDT.";
    if (draft.amount < pool.minimum) return `The minimum in this demo is ${usdt.format(pool.minimum)} USDT.`;
    if (draft.amount > room()) return `Only ${usdt.format(room())} USDT of the target is left.`;
    if (store().connected && draft.amount > walletUsdt()) return "More than the wallet holds.";
    return null;
  }

  function renderFunding() {
    const raised = poolRaised();
    const stage = store().stage;
    const locked = hasTokens(stage);
    const yours = locked ? tokens()[mintedClass()] : 0;
    $(".funding").dataset.phase = locked ? "locked" : stage;
    $("[data-funding-label]").textContent = locked ? "USDT · locked in" : stage === "missed" ? "USDT · open for refund" : "USDT in escrow";
    $("[data-deadline-label]").textContent = locked ? "Locked in" : stage === "missed" ? "Closed" : "Closes";
    $("[data-deadline]").textContent = date(locked ? stageInfo("locked").now : pool.closes);
    $("[data-raised]").textContent = usdt.format(raised);
    $("[data-share]").textContent = `${Math.round((raised / pool.target) * 100)} %`;
    $("[data-fill]").style.width = `${(raised / pool.target) * 100}%`;
    $("[data-yours]").style.width = `${(yours / pool.target) * 100}%`;
    $("[data-yours]").hidden = yours === 0;
    $("[data-ruler]").setAttribute("aria-valuetext", `${usdt.format(raised)} USDT${locked ? `; your tokens: ${usdt.format(yours)}` : ""}`);
    $("[data-ruler]").setAttribute("aria-valuenow", String(raised));
    $("[data-subscribers]").textContent = String(pool.subscribers + (subscribed() > 0 ? 1 : 0));
  }

  function renderHead() {
    const { stage, claimedUsdt } = store();
    const { status, now } = stageInfo(stage);
    $(".pool-head").dataset.phase = stage;
    $("[data-status]").textContent = status;
    $(".pool-state").dataset.tone = claimedUsdt > 0 ? "paid" : stage === "missed" || stage === "blackswan" ? "open" : "capital";
    const days = Math.max(0, Math.ceil((pool.closes.getTime() - now.getTime()) / DAY_MS));
    $("[data-closes]").textContent = ` · ${stage === "subscribing" ? `closes in ${days} days` : date(now)}`;
  }

  /** What the wallet would hold in the pool after this subscription: the tier is set on this total. */
  const holding = () => subscribed() + Math.max(0, draft.amount);

  function markTier(name: string | null) {
    root.querySelectorAll<HTMLElement>("[data-tier]").forEach((row) => {
      row.classList.toggle("is-current", row.dataset.tier === name);
      if (row.dataset.tier === name) row.setAttribute("aria-current", "true");
      else row.removeAttribute("aria-current");
    });
  }

  function renderSchedule() {
    const payment = redemption(holding());
    $("[data-schedule-amount]").textContent = `${usdt.format(holding())} USDT`;
    $("[data-schedule-tier]").textContent = `${payment.tier.name} tier`;
    markTier(payment.tier.name);
    $("[data-schedule]").innerHTML = `
      <tr><td>Principal</td><td class="num"></td><td class="num">${cents.format(payment.principal)}</td></tr>
      <tr><td>Return for six months</td><td class="num">${percent(payment.tier.apy)}</td><td class="num">${cents.format(payment.earned)}</td></tr>
      <tr class="is-total"><td>Total at redemption</td><td class="num"></td><td class="num"><strong>${cents.format(payment.total)}</strong></td></tr>
      <tr class="is-floor"><td>Floor <span class="row-note">In the event of a black swan</span></td><td class="num">7 %</td><td class="num">${cents.format(payment.floor)}</td></tr>`;
  }

  function renderCard() {
    const problem = amountProblem();
    const connected = store().connected;
    $("[data-help]").textContent = problem ?? "";
    amountInput.setAttribute("aria-invalid", String(Boolean(problem)));
    $("[data-units]").textContent = problem ? "—" : `≈ ${usdt.format(draft.amount)}`;
    const payment = redemption(holding());
    $("[data-tier-now]").textContent = problem ? "—" : `${payment.tier.name} · ${percent(payment.tier.apy)} APY`;
    $("[data-first]").textContent = problem ? "—" : `${cents.format(payment.total)} USDT`;
    const next = tiers[tiers.indexOf(payment.tier) + 1];
    const toNext = next ? next.from - holding() : 0;
    $("[data-tier-next]").textContent = problem || !next || toNext > room() - draft.amount ? "" : `Add ${usdt.format(toNext)} USDT to reach ${next.name} at ${percent(next.apy)} APY.`;
    $("[data-balance]").textContent = connected ? `${usdt.format(walletUsdt())} USDT` : "Not connected";

    if (!connected) {
      submit.textContent = "Connect wallet";
      submit.disabled = false;
    } else if (isBusy()) {
      submit.textContent = "Confirming…";
      submit.disabled = true;
    } else {
      submit.textContent = problem ? "Subscribe" : `Subscribe ${usdt.format(draft.amount)} USDT`;
      submit.disabled = Boolean(problem) || !draft.accepted;
    }
    $("[data-position]").hidden = subscribed() === 0;
    $("[data-position-amount]").textContent = usdt.format(subscribed());
  }

  const card = $("[data-stage-card]");
  let previous: ReturnType<typeof store> | undefined;
  let previousBusy = false;
  function render() {
    const current = store();
    const stageChanged = current.stage !== previous?.stage;
    const balanceChanged = current.subscribed !== previous?.subscribed;
    const paidChanged = current.claimedUsdt !== previous?.claimedUsdt;
    const transfersChanged = current.transfers !== previous?.transfers;
    const subscribing = current.stage === "subscribing";
    if (stageChanged) {
      $("[data-subscribe]").hidden = !subscribing;
      $("[aria-labelledby='schedule-heading']").hidden = !subscribing;
      $("[data-position]").hidden = !subscribing || !current.subscribed;
      card.hidden = subscribing;
      $("[data-result]").textContent = "";
    }
    if (stageChanged || paidChanged) renderHead();
    if (stageChanged || balanceChanged || paidChanged || transfersChanged) renderFunding();
    if (subscribing) {
      if (stageChanged || balanceChanged) renderSchedule();
      if (stageChanged || balanceChanged || previousBusy !== isBusy() || previous?.connected !== current.connected) renderCard();
    } else {
      if (stageChanged || balanceChanged) markTier(hasTokens(current.stage) ? mintedClass() : null);
      if (stageChanged || balanceChanged || paidChanged || transfersChanged || previous?.refunded !== current.refunded || previousBusy !== isBusy()) {
        const markup = positionCard();
        if (markup !== lastCard) card.innerHTML = markup;
        lastCard = markup;
      }
    }
    previous = current;
    previousBusy = isBusy();
  }
  let lastCard = "";
  let alive = true;
  card.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button[data-action]") : null;
    if (!button || button.disabled || isBusy()) return;
    const settle = button.dataset.action === "refund" ? claimRefund : claim;
    setBusy(true);
    window.setTimeout(() => {
      // Finish the transaction after navigation; only mounted views receive store updates.
      try { settle(); } finally { setBusy(false); }
    }, 1200);
  });

  amountInput.value = usdt.format(draft.amount);
  amountInput.addEventListener("input", () => {
    const digits = amountInput.value.replace(/[^0-9]/g, "");
    draft.amount = digits ? Number(digits) : 0;
    renderSchedule();
    renderCard();
  });
  amountInput.addEventListener("blur", () => (amountInput.value = draft.amount ? usdt.format(draft.amount) : ""));
  root.querySelectorAll<HTMLButtonElement>("[data-quick]").forEach((button) =>
    button.addEventListener("click", () => {
      const wallet = store().connected ? walletUsdt() : room();
      draft.amount = button.dataset.quick === "max" ? Math.min(room(), wallet) : Number(button.dataset.quick);
      amountInput.value = usdt.format(draft.amount);
      renderSchedule();
      renderCard();
    }),
  );
  acceptBox.checked = draft.accepted;
  acceptBox.addEventListener("change", () => {
    draft.accepted = acceptBox.checked;
    renderCard();
  });
  $<HTMLFormElement>("[data-subscribe]").addEventListener("submit", (event) => {
    event.preventDefault();
    if (isBusy() || store().stage !== "subscribing") return;
    if (!store().connected) return connect();
    if (amountProblem() || !draft.accepted) return;
    const amount = draft.amount;
    setBusy(true);
    // The demo stands in for the wallet's signature and the escrow transaction.
    window.setTimeout(() => {
      if (alive) $("[data-result]").textContent = `${usdt.format(amount)} USDT is in escrow. Pool tokens are minted when the pool locks in.`;
      setBusy(false);
      subscribe(amount);
    }, 1200);
  });

  render();
  const stop = onChange(render);
  return () => {
    alive = false;
    stop();
  };
}
