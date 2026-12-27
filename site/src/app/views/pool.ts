import "../../styles/app-pool.css";
// The pool page: the first pool's funding, tiers, terms and documents, with a card in the aside that
// changes with the stage (subscribe, refund, tokens, payment).
//
// Focal point: how far the pool is to its target (the raised figure and the funding ruler).
// Signature: the redemption payment is worked out from the amount typed in the Subscribe card.
import { documents, facts, hasTokens, indicativePrice, openTerms, parties, paymentPerToken, pool, redemption, redemptionDate, stageInfo, tierByName, tierRange, tiers } from "../data";
import { cents, date, percent, price, escapeHtml, tag, usdt } from "../format";
import { claim, claimRefund, connect, inEscrow, isBusy, isLive, mintedClass, onChange, paymentDue, poolRaised, setBusy, state as store, subscribe, tokens, walletUsdt } from "../store";
import { mountLivePool } from "../chain/runtime";
import { actionButton, figure, stageCard, type Row } from "./parts";

const ROOT = "../";
const QUICK_AMOUNTS = tiers.map((tier) => tier.from); // one button for the start of each tier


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
  return `<svg class="money-path" viewBox="0 0 720 190" role="img" aria-label="In this model the fund holds bonds. At maturity holders can claim available funds.">
    <defs><marker id="arrowhead" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" class="path-arrow"/></marker></defs>
    <path d="M122 56H330" class="path-asset"/><text x="226" y="40" class="path-label">Bonds</text>
    <path d="M390 56H598" class="path-cash" marker-end="url(#arrowhead)"/><text x="494" y="40" class="path-label">Claims if funded</text>
    ${node(90, issuer.name, "Issues the bonds")}${node(360, vehicle.name, "Holds the bonds", true)}${node(630, investors.name, "Hold pool tokens")}
    <path d="M90 160H630M90 152V168M630 152V168" class="path-operator"/>
    <text x="360" y="184" class="path-role">WebWing · software and records</text>
  </svg>`;
}

function page() {
  return `
    <div class="app-columns demo-pool">
      <section class="pool-head">
        <div class="pool-title">
          <p class="label">${pool.cohort} <span aria-hidden="true"> / </span> ${pool.series}</p>
          <h1>${pool.name}</h1>
          <p class="pool-state"><i class="state-dot" aria-hidden="true"></i><strong data-status></strong><span data-closes></span></p>
        </div>
        <figure class="pool-cover"><img src="${ROOT}pools/skyweb-cohort-1.jpg" alt="Presentation model of the pool: a frosted vessel of balsa units on a plinth" width="1440" height="880"></figure>
      </section>


      <section class="funding" aria-labelledby="funding-heading">
        <h2 id="funding-heading" class="visually-hidden">Funding</h2>
        <div class="funding-figure">
          <p class="hero-figure"><span data-raised></span><small data-funding-label></small></p>
          <p class="funding-of">Target <strong>${usdt.format(pool.target)} USDT</strong> · <span data-share></span></p>
        </div>
        <div class="ruler" role="meter" aria-valuemin="0" aria-valuemax="${pool.target}" aria-label="Raised so far" data-ruler>
          <div class="ruler-track"><span class="ruler-fill" data-fill></span><span class="ruler-yours" data-yours></span></div>
          <div class="ruler-ticks" aria-hidden="true">${rulerTicks()}</div>
        </div>
        <dl class="fact-strip">
          <div><dt>Demo wallets</dt><dd data-subscribers></dd></div>
          <div><dt data-deadline-label></dt><dd data-deadline></dd></div>
          <div><dt>Sample APY</dt><dd class="fact-wrap"><span class="nowrap">${percent(tiers[0].apy)}–${percent(tiers[tiers.length - 1].apy)}</span></dd></div>
          <div><dt>Term</dt><dd>6 months, fixed</dd></div>
        </dl>
        <p class="fund-risk"><strong>Risk</strong> Payments depend on available cash. You could lose all your principal.</p>
      </section>

      <div class="app-content">
        <section class="panel" aria-labelledby="tiers-heading">
          <header class="panel-head"><h2 id="tiers-heading">Illustrative tiers</h2><p>Based on your total at lock-in</p></header>
          <table class="schedule tiers">
            <thead><tr><th scope="col">Tier</th><th scope="col">Total in USDT</th><th scope="col" class="num">APY</th></tr></thead>
            <tbody>${tiers
              .map((tier) => {
                const [low, high] = tierRange(tier);
                return `<tr data-tier="${tier.name}"><td><strong>${tier.name}</strong></td><td class="range">${usdt.format(low)}–${usdt.format(high)}</td><td class="num">${percent(tier.apy)}</td></tr>`;
              })
              .join("")}</tbody>
          </table>
        </section>

        <section class="panel" aria-labelledby="schedule-heading">
          <header class="panel-head"><h2 id="schedule-heading">Possible outcomes</h2><p>On <strong data-schedule-amount></strong> · <span data-schedule-tier></span> · model date ${date(redemptionDate)} ${tag("illustrative")}</p></header>
          <table class="schedule">
            <thead><tr><th scope="col">At month six</th><th scope="col" class="num">APY</th><th scope="col" class="num">USDT</th></tr></thead>
            <tbody data-schedule></tbody>
          </table>
          <section class="loss-example" aria-labelledby="loss-title">
            <h3 id="loss-title">What if the pool falls short?</h3>
            <p>Try a partial recovery at maturity. This comparison leaves your demo balance unchanged.</p>
            <label for="recovery">Principal recovered <strong data-share-recovered></strong></label>
            <input id="recovery" data-recovery type="range" min="0" max="100" step="1" value="60">
            <output for="recovery" data-loss-output></output>
          </section>
        </section>

        <section class="panel" aria-labelledby="terms-heading">
          <header class="panel-head"><h2 id="terms-heading">Demo assumptions</h2><p>${pool.series}</p></header>
          <dl class="terms-grid">${facts.map((fact) => `<div><dt>${fact.label}</dt><dd>${fact.value}</dd></div>`).join("")}</dl>
        </section>

        <section class="panel" aria-labelledby="path-heading">
          <header class="panel-head"><h2 id="path-heading">Who owes what</h2></header>
          <div class="path-scroll">${moneyPath()}</div>
        </section>

        <section class="panel panel-split" aria-labelledby="documents-heading">
          <div>
            <header class="panel-head"><h2 id="documents-heading">Documents</h2></header>
            <ul class="doc-list">${documents
              .map((doc) => `<li><a href="${doc.href}"><strong>${doc.title}</strong><small>${doc.meta}</small></a></li>`)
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
          <h2>Try a subscription</h2>
          <p class="form-intro">Use sample USDT. Skipping ahead starts a 25,000 USDT example if you haven’t subscribed.</p>
          <label class="amount-field"><span>Amount</span>
            <span class="amount-input"><input type="text" inputmode="numeric" maxlength="9" autocomplete="off" data-amount aria-describedby="amount-help"><em>USDT</em></span>
          </label>
          <div class="quick">${QUICK_AMOUNTS.map((value) => `<button type="button" data-quick="${value}">${usdt.format(value)}</button>`).join("")}<button type="button" data-quick="max">Max</button></div>
          <p class="field-help" id="amount-help" role="status" data-help></p>
          <p class="tier-next" data-tier-next></p>
          <dl class="preview">
            <div><dt>New tokens at lock-in</dt><dd data-units></dd></div>
            <div><dt>Held in escrow until</dt><dd>Target or ${date(pool.closes)}</dd></div>
            <div><dt>Return tier</dt><dd data-tier-now></dd></div>
            <div><dt>Funded target</dt><dd data-first></dd></div>
            <div><dt>Demo balance</dt><dd data-balance>—</dd></div>
          </dl>
          <label class="accept"><input type="checkbox" data-accept><span>I understand that this is a simulation and no money will move.</span></label>
          <button class="button button-primary submit" type="submit" data-submit></button>
          <p class="result" role="status" aria-live="polite" data-result></p>
        </form>
        <section class="position" data-position hidden aria-labelledby="position-heading">
          <h2 id="position-heading">Demo position</h2>
          <p class="position-figure"><span data-position-amount></span><small>USDT</small></p>
          <p class="position-state">In simulated escrow. Try “Target missed” or “Locked in” below.</p>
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
  const transferLink = '<a href="#/portfolio">Try a transfer in Portfolio</a>';
  if (stage === "locked") return stageCard({
    label: "Pool locked in", figure: figure(usdt.format(count), "tokens"),
    rows: [{ label: "Class", value: cls }, { label: "Class APY", value: percent(apy) }, { label: "Value date", value: date(pool.valueDate) }],
    next: `Example term starts ${date(pool.valueDate)}. ${transferLink}.`,
  });
  if (stage === "term") {
    const unitPrice = indicativePrice(apy, stageInfo(stage).now);
    return stageCard({
      label: "Your pool tokens · indicative value", figure: figure(cents.format(count * unitPrice), "USDT"),
      rows: [{ label: `${cls} tokens`, value: `${usdt.format(count)} · ${percent(apy)} APY` },
        { label: "Indicative price", value: `${price.format(unitPrice)} USDT` }, { label: "Model maturity", value: date(redemptionDate) },
        { label: "Source", value: "Sample data only" }],
      next: `${transferLink}.`,
    });
  }
  const refund = stage === "missed";
  const settled = refund ? refunded : claimedUsdt > 0;
  const amount = refund ? (settled ? store().subscribed : inEscrow()) : (settled ? claimedUsdt : paymentDue());
  const blackSwan = stage === "blackswan";
  const kind = refund ? "refund" : "claim";
  const receipt = settled ? activity.filter((entry) => entry.kind === kind).at(-1) : undefined;
  const receiptLabel = refund ? "Demo refund" : "Demo payment";
  const rows: Row[] = [];
  if (!refund) {
    const rate = paymentPerToken(apy, blackSwan);
    // Claiming clears the wallet's tokens. Recover the whole-token count from the payment.
    const paidTokens = settled ? Math.round(amount / rate) : count;
    rows.push({ label: `${cls} tokens`, value: usdt.format(paidTokens) }, { label: "Per token", value: price.format(rate) });
  }
  if (settled) rows.push({ label: "Scenario date", value: date(stageInfo(stage).now) });
  if (receipt) rows.push({ label: "Demo receipt", value: `<span title="${escapeHtml(receipt.tx)}">${escapeHtml(receipt.tx)}</span>` });
  const floorText = "This example assumes funding equal to 7% APY. Less could be available, including no payment.";
  const floorNote = blackSwan ? `<p class="pool-floor-note">${floorText}</p>` : "";
  const button = actionButton(kind, isBusy() ? "Confirming…" : refund ? "Simulate refund" : "Simulate claim", isBusy() || amount <= 0);
  return stageCard({
    label: settled ? receiptLabel : refund ? "Target missed · in escrow" : blackSwan ? "Lower funding example" : "Fully funded example",
    status: "illustrative",
    figure: figure((refund ? usdt : cents).format(amount), "USDT"), rows,
    action: settled ? undefined : floorNote + button,
    next: !refund && !settled && amount === 0 ? "All your demo tokens were transferred. There is nothing to claim."
      : settled && blackSwan ? floorText : undefined,
  });
}

// ------------------------------------------------------------------------------------------------ behaviour

export function mountPool(root: HTMLElement) {
  if (isLive) return mountLivePool(root);
  const draft = { amount: 10_000, accepted: false };
  root.innerHTML = page();
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const amountInput = $<HTMLInputElement>("[data-amount]");
  const acceptBox = $<HTMLInputElement>("[data-accept]");
  const submit = $<HTMLButtonElement>("[data-submit]");
  const recovery = $<HTMLInputElement>("[data-recovery]");

  const subscribed = () => store().subscribed;
  const room = () => pool.target - poolRaised();

  function amountProblem(): string | null {
    if (!Number.isSafeInteger(draft.amount) || draft.amount <= 0) return "Enter a whole amount in demo USDT.";
    if (!subscribed() && draft.amount < pool.minimum) return `The minimum in this demo is ${usdt.format(pool.minimum)} USDT.`;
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
    $("[data-funding-label]").textContent = locked ? "USDT · locked in" : stage === "missed" ? "USDT still in escrow" : "demo USDT in escrow";
    $("[data-deadline-label]").textContent = locked ? "Model lock-in" : "Model close";
    $("[data-deadline]").textContent = date(locked ? stageInfo("locked").now : pool.closes);
    $("[data-raised]").textContent = usdt.format(raised);
    const percentRaised = Math.round((raised / pool.target) * 100);
    $("[data-share]").textContent = raised < pool.target && percentRaised === 100 ? "< 100 %" : `${percentRaised} %`;
    $("[data-fill]").style.width = `${(raised / pool.target) * 100}%`;
    $("[data-yours]").style.width = `${(yours / pool.target) * 100}%`;
    $("[data-yours]").hidden = yours === 0;
    $("[data-ruler]").setAttribute("aria-valuetext", `${usdt.format(raised)} USDT${locked ? `; your tokens: ${usdt.format(yours)}` : ""}`);
    $("[data-ruler]").setAttribute("aria-valuenow", String(raised));
    $("[data-subscribers]").textContent = String(pool.subscribers + (subscribed() > 0 ? 1 : 0));
  }

  function renderHead() {
    const { stage, claimedUsdt, refunded } = store();
    const { status, now } = stageInfo(stage);
    $(".pool-head").dataset.phase = stage;
    $("[data-closes]").textContent = `Scenario date · ${date(now)}`;
    $("[data-status]").textContent = refunded ? "Demo refunded" : claimedUsdt > 0 ? "Demo claimed" : status;
    $(".pool-state").dataset.tone = claimedUsdt > 0 ? "paid" : stage === "missed" || stage === "blackswan" ? "open" : "capital";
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

  function renderRecovery() {
    const fraction = recovery.valueAsNumber / 100;
    const recovered = holding() * fraction;
    recovery.setAttribute("aria-valuetext", `${recovery.value}% of principal`);
    $("[data-share-recovered]").textContent = `${recovery.value}%`;
    $("[data-loss-output]").innerHTML = `<span>Payment <strong>${cents.format(recovered)} USDT</strong></span>
      <span>Principal lost <strong>${cents.format(holding() - recovered)} USDT</strong></span>`;
  }

  function renderSchedule() {
    const invalid = Boolean(amountProblem());
    $("[aria-labelledby='schedule-heading']").hidden = invalid;
    if (invalid) { markTier(null); return; }
    const payment = redemption(holding());
    $("[data-schedule-amount]").textContent = `${usdt.format(holding())} USDT`;
    $("[data-schedule-tier]").textContent = `${payment.tier.name} tier`;
    markTier(payment.tier.name);
    renderRecovery();
    $("[data-schedule]").innerHTML = `
      <tr><td>Principal</td><td class="num"></td><td class="num">${cents.format(payment.principal)}</td></tr>
      <tr><td>Return for six months</td><td class="num">${percent(payment.tier.apy)}</td><td class="num">${cents.format(payment.earned)}</td></tr>
      <tr class="is-total"><td>If fully funded</td><td class="num"></td><td class="num"><strong>${cents.format(payment.total)}</strong></td></tr>
      <tr class="is-floor"><td>Lower funding <span class="row-note">7% APY example. No minimum is assured.</span></td><td class="num">7 %</td><td class="num">${cents.format(payment.floor)}</td></tr>`;
  }

  function renderCard() {
    const problem = amountProblem();
    const connected = store().connected;
    $("[data-help]").textContent = problem ?? "";
    amountInput.disabled = isBusy();
    acceptBox.disabled = isBusy();
    root.querySelectorAll<HTMLButtonElement>("[data-quick]").forEach((b) => b.disabled = isBusy());
    amountInput.setAttribute("aria-invalid", String(Boolean(problem)));
    $("[data-units]").textContent = problem ? "—" : usdt.format(draft.amount);
    const payment = redemption(holding());
    $("[data-tier-now]").textContent = problem ? "—" : `${payment.tier.name} · ${percent(payment.tier.apy)} APY`;
    $("[data-first]").textContent = problem ? "—" : `${cents.format(payment.total)} USDT`;
    const next = tiers[tiers.indexOf(payment.tier) + 1];
    const toNext = next ? next.from - holding() : 0;
    $("[data-tier-next]").textContent = problem || !next || toNext > room() - draft.amount ? "" : `Next tier · ${next.name} starts at ${usdt.format(next.from)} USDT.`;
    $("[data-balance]").textContent = connected ? `${usdt.format(walletUsdt())} USDT` : "Not connected";

    if (!connected) {
      submit.textContent = "Try demo wallet";
      submit.disabled = false;
    } else if (isBusy()) {
      submit.textContent = "Simulating…";
      submit.disabled = true;
    } else {
      submit.textContent = problem ? "Simulate subscription" : `Simulate ${usdt.format(draft.amount)} USDT`;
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
    const paidChanged = current.claimedUsdt !== previous?.claimedUsdt || current.refunded !== previous?.refunded;
    const transfersChanged = current.transfers !== previous?.transfers;
    const subscribing = current.stage === "subscribing";
    if (previous && !current.connected && previous !== current) {
      recovery.value = recovery.defaultValue;
      draft.amount = 10_000;
      amountInput.value = usdt.format(draft.amount);
      $("[data-result]").textContent = "";
    }
    if (stageChanged || balanceChanged || (previous && !current.connected && previous !== current)) {
      draft.accepted = false;
      acceptBox.checked = false;
    }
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
      if (stageChanged || balanceChanged || !current.connected) renderSchedule();
      if (stageChanged || balanceChanged || previousBusy !== isBusy() || previous?.connected !== current.connected || !current.connected) renderCard();
    } else {
      if (stageChanged || balanceChanged) markTier(hasTokens(current.stage) ? mintedClass() : null);
      if (stageChanged || balanceChanged || paidChanged || transfersChanged || previous?.refunded !== current.refunded || previousBusy !== isBusy()) {
        const markup = positionCard();
        if (markup !== lastCard) card.innerHTML = markup;
        lastCard = markup;
      }
    }
    if (stageChanged && previous) {
      const target = subscribing ? $(".pool-head") : card;
      if (target.getBoundingClientRect().bottom > window.innerHeight - 70 || target.getBoundingClientRect().top < 100) {
        target.scrollIntoView({ block: "start", behavior: "instant" });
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
  recovery.addEventListener("input", renderRecovery);
  amountInput.addEventListener("input", () => {
    const raw = amountInput.value.trim();
    const valid = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw);
    draft.amount = valid ? Number(raw.replaceAll(",", "")) : 0;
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
      if (alive) $("[data-result]").textContent = `${usdt.format(amount)} demo USDT added to escrow. Use the stage bar to see what happens next.`;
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
