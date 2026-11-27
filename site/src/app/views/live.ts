import { parseUnits } from "viem";
import { pool as terms, tiers, type ClassName } from "../data";
import { date, escapeHtml } from "../format";
import { liveSnapshot, onChange, connect, claim, claimRefund, claimTokens } from "../store";
import { chainSource } from "../chain/source";

const UNIT = 1_000_000n;
const WAD = 10n ** 18n;
import { stageCard, rows, figure, actionButton } from "./parts";
export function money(value: bigint, decimals = 6) {
  const scale = 10n ** BigInt(6 - decimals);
  const rounded = (value + scale / 2n) / scale;
  const divisor = 10n ** BigInt(decimals);
  const fraction = (rounded % divisor).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${(rounded / divisor).toLocaleString("en-US")}${fraction ? `.${fraction}` : ""}`;
}
const day = (seconds: bigint) => seconds ? date(new Date(Number(seconds) * 1000)) : "Not set";
const button = actionButton;
function status() {
  const { pending, hash, error, holder, choosingWallet, wallets } = liveSnapshot();
  return `<div role="status" class="live-status">${holder?.frozen ? "<p>This wallet is frozen during a wallet recovery.</p>" : ""}${choosingWallet ? wallets.map((name,i) => button(`wallet-${i}`, escapeHtml(name))).join("") : ""}${pending ? `<p>${escapeHtml(pending)}: awaiting confirmation</p>` : ""}${hash ? `<p>Transaction <code>${hash}</code></p>` : ""}${error ? `<p role="alert">${escapeHtml(error)}</p>` : ""}</div>`;
}
function fundedCard() {
  const { pool, holder, pending } = liveSnapshot();
  if (!pool) return "";
  const full = pool.owed.every((owed,i) => pool.funded[i] >= owed);
  const awaiting = pool.stage === 5 && pool.funded.every(value => value === 0n);
  const title = pool.stage === 3 ? "Settlement failed" : awaiting ? "Awaiting payment" : full ? "Full payment funded" : "Payment shortfall";
  return stageCard({ label: title, figure: figure(money(holder?.claimable ?? 0n), "USDT available to claim"), rows: ["Recovery costs", "Principal", "Floor return", "Return above floor"].map((name,i) => ({ label: `${name} funded`, value: `${money(pool.funded[i])} of ${money(pool.owed[i])} USDT` })), action: holder && (holder.claimable > 0n || pool.stage === 6 && holder.balances.some(x => x > 0n)) ? button("claim", "Claim payment", !!pending || holder.frozen) : undefined, next: pool.stage === 3 ? "Settlement failed. Only principal is owed. Claim available recoveries." : undefined });
}
function bind(root: HTMLElement, render: () => void) {
  const click = (event: Event) => {
    const action = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-action]")?.dataset.action;
    if (action?.startsWith("wallet-")) void chainSource.connect(Number(action.slice(7)));
    if (action === "connect") void connect();
    if (action === "refund") void claimRefund();
    if (action === "mint") void claimTokens();
    if (action === "claim") void claim();
  };
  root.addEventListener("click", click);
  const stop = onChange(render);
  render();
  return () => { stop(); root.removeEventListener("click", click); };
}
export function mountLivePool(root: HTMLElement) {
  let amount = "10000", accepted = false, partial = false, problem = "";
  root.innerHTML = `<nav class="crumbs" aria-label="Breadcrumb"><a href="./">Pools</a><span>/</span><span>${terms.name}</span></nav>
    <section class="pool-head"><div class="pool-title"><p class="label">${terms.manager} · ${terms.series}</p><h1>${terms.name} <span class="cohort">${terms.cohort}</span></h1><p class="pool-state"><i class="state-dot" aria-hidden="true"></i><strong data-live-stage></strong></p></div><figure class="pool-cover"><img src="../pools/skyweb-cohort-1.jpg" alt="Presentation model of the pool" width="1440" height="880"></figure></section>
    <div class="app-columns"><div class="app-content"><section class="funding" data-live-funding></section><section class="panel"><header class="panel-head"><h2>Return tiers</h2><p>Set by your total in the pool · targets</p></header><table class="schedule tiers"><thead><tr><th>Tier</th><th>Your total, USDT</th><th class="num">APY</th></tr></thead><tbody data-live-tiers></tbody></table></section><section class="panel"><header class="panel-head"><h2>Terms</h2></header><p>In the event of a black swan, the fund will pay out a 7 % APY payout.</p></section></div>
    <aside class="app-aside" aria-label="Your pool position"><form class="subscribe" data-live-subscribe hidden><h2>Subscribe</h2><label class="amount-field" for="live-amount">Amount in USDT</label><span class="amount-input"><input id="live-amount" name="amount" inputmode="decimal" value="10000" required autocomplete="off"><em>USDT</em></span><div data-live-balances></div><label class="accept" for="live-partial"><input id="live-partial" type="checkbox" name="partial"><span>Accept a partial subscription if the room changes</span></label><label class="accept" for="live-accepted"><input id="live-accepted" type="checkbox" name="accepted"><span>I accept the pool terms and risks.</span></label><button class="button button-primary submit" type="submit">Subscribe</button><p role="alert" data-live-problem></p></form><div data-live-position></div><div data-live-status></div></aside></div>`;
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const form = $<HTMLFormElement>("[data-live-subscribe]");
  const render = () => {
    const { pool, holder, address, balance, pending, error, timestamp } = liveSnapshot();
    const label = pool ? ["Subscribing", "Target missed", "Locked in", "Settlement failed", timestamp < pool.valueDate ? "Waiting for value date" : "In term", pool.funded.every(x => x === 0n) ? "Awaiting payment" : "Payment due", "Resolved"][pool.stage] : "Pool unavailable";
    $("[data-live-stage]").textContent = label;
    const room = pool ? pool.cap - pool.totalAccepted : 0n;
    const share = pool?.cap ? pool.totalAccepted * 10000n / pool.cap : 0n;
    $("[data-live-funding]").innerHTML = pool ? `<div class="funding-figure"><p class="hero-figure"><span>${money(pool.totalAccepted)}</span><small>USDT</small></p><p class="funding-of">of <strong>${money(pool.cap)}</strong> target · ${share / 100n}%</p></div><div class="ruler" role="meter" aria-label="Raised so far" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${share / 100n}"><div class="ruler-track"><span class="ruler-fill" style="width:${share / 100n}.${(share % 100n).toString().padStart(2,"0")}%"></span></div><div class="ruler-ticks" aria-hidden="true">${Array.from({length:15},(_,i)=>`<span class="tick${i%2===0?' is-major':''}" style="left:${i*100/14}%">${i%2===0?`<i>${money(pool.cap*BigInt(i)/14n/1000n,0)}k</i>`:''}</span>`).join('')}</div></div><dl class="fact-strip"><div><dt>Deadline</dt><dd>${day(pool.deadline)}</dd></div><div><dt>Value date</dt><dd>${day(pool.valueDate)}</dd></div><div><dt>Payment date</dt><dd>${day(pool.maturity)}</dd></div><div><dt>Minimum</dt><dd>${money(pool.minimum)} USDT</dd></div></dl>` : error ? "" : "<p>Loading pool…</p>";
    $("[data-live-tiers]").innerHTML = tiers.map((tier,i)=>`<tr class="${holder?.accepted && holder.cls===i?'is-current':''}"><td>${tier.name}</td><td class="range">${pool?money(pool.tierFloors[i]):'—'}+</td><td class="num">${Math.round(tier.apy*100)} %</td></tr>`).join('');
    form.hidden = !(pool?.stage === 0 && address && holder?.eligible && !holder.frozen);
    $("[data-live-balances]").innerHTML = `<p>Wallet balance: ${money(balance)} USDT</p>${rows([{label:"Room left",value:`${money(room)} USDT`}])}`;
    form.querySelector<HTMLButtonElement>("button")!.disabled = !!pending;
    $("[data-live-problem]").textContent = problem;
    const action = !pool ? "" : !address ? button("connect","Connect wallet",!!pending) : pool.stage === 0 && holder && !holder.eligible ? "<p>Not eligible</p>" : pool.stage === 1 && holder?.accepted ? button("refund","Claim refund",!!pending) : pool.stage >= 2 && holder?.accepted && !holder.minted ? button("mint","Claim pool tokens",!!pending) : "";
    $("[data-live-position]").innerHTML = pool ? stageCard({label:"Your position",figure:figure(money(holder?.accepted??0n),"USDT"),next:`Accepted: ${money(holder?.accepted??0n)} USDT`,action}) + (pool.stage===3 || pool.stage>=5 ? fundedCard():"") : "";
    $("[data-live-status]").innerHTML = status();
  };
  const input = (event: Event) => { const field = event.target as HTMLInputElement; if (field.name === "amount") amount = field.value; if (field.name === "accepted") accepted = field.checked; if (field.name === "partial") partial = field.checked; };
  const submit = (event: Event) => { event.preventDefault(); const { pool, holder, balance } = liveSnapshot(); if (!pool || !holder?.eligible || holder.frozen) return; try { if (!/^\d+(\.\d{1,6})?$/.test(amount)) throw Error("Enter an amount with up to six decimals."); const units = parseUnits(amount,6); if (!accepted || units <= 0n || units > balance || (!holder.accepted && units < pool.minimum)) throw Error("Check the amount, wallet balance and pool terms."); problem = ""; void chainSource.subscribe(units,partial); } catch (e) { problem = (e as Error).message; render(); } };
  root.addEventListener("input",input); root.addEventListener("submit",submit);
  const stop = bind(root,render);
  return () => { stop(); root.removeEventListener("input",input); root.removeEventListener("submit",submit); };
}
// Calculate the indicative factor with integer arithmetic. APY is a target, not a market price.
function indicativeFactor(factor: bigint, elapsed: bigint, duration: bigint) {
  if (elapsed <= 0n || duration <= 0n) return WAD;
  if (elapsed >= duration) return factor;
  // Generalized binomial series: (1 + x)^t, with t and x in WAD.
  const t = elapsed * WAD / duration;
  const x = factor - WAD;
  let sum = WAD, term = WAD;
  for (let i = 1n; i <= 24n; i++) {
    term = term * (t - (i - 1n) * WAD) * x / (i * WAD * WAD);
    sum += term;
  }
  return sum;
}
export function mountLivePortfolio(root: HTMLElement) {
  let draft: { cls: ClassName; to: string; amount: string } | undefined;
  let problem = "";
  const render = () => {
    const { pool, holder, address, balance, pending, timestamp } = liveSnapshot();
    const elapsed = pool?.valueDate && timestamp > pool.valueDate ? timestamp - pool.valueDate : 0n;
    const duration = pool?.valueDate && pool.maturity > pool.valueDate ? pool.maturity - pool.valueDate : 0n;
    const cards = tiers.map((tier,i) => {
      const count = holder?.balances[i] ?? 0n; if (!count || !pool) return "";
      const factor = indicativeFactor(pool.factors[i], elapsed, duration);
      return `<section class="stage-card position"><h2 class="card-label">${tier.name}</h2>${figure(money(count * factor / WAD), "USD indicative value")}${rows([{ label: "Tokens", value: money(count) }, { label: "Indicative price", value: `${money(factor * UNIT / WAD,4)} USD` }])}<p>Tokens: ${money(count)}</p><p>The market sets its own price.</p>${(pool.stage === 2 || pool.stage === 4) && !holder?.frozen ? `<form class="ledger-transfer" data-class="${tier.name}"><label>Recipient address<input name="to" value="${escapeHtml(draft?.cls === tier.name ? draft.to : "")}" required></label><label>Tokens<input name="amount" value="${escapeHtml(draft?.cls === tier.name ? draft.amount : "")}" required></label><button class="button button-primary" ${pending ? "disabled" : ""}>Transfer</button></form>` : ""}</section>`;
    }).join("");
    const acceptedPosition = holder && holder.accepted > 0n && !holder.minted
      ? `${stageCard({ label: `Accepted position · ${tiers[holder.cls].name}`, figure: figure(money(holder.accepted), "USDT"), next: pool?.stage === 1 ? "Target missed. Claim your refund." : "Pool tokens are minted at lock-in." })}`
      : "";
    const markup = `<div class="app-ledger"><header class="ledger-head"><p class="label">Portfolio</p><h1>Your pool tokens</h1>${address ? `<p>Wallet balance: ${money(balance)} USDT</p>` : button("connect","Connect wallet",!!pending)}</header>${holder?.accepted && !holder.minted && pool && pool.stage >= 2 ? button("mint","Claim pool tokens",!!pending) : ""}${pool?.stage === 1 && holder?.accepted ? button("refund","Claim refund",!!pending) : ""}${acceptedPosition}${cards || (acceptedPosition ? "" : "<p>No pool tokens held.</p>")}${pool && (pool.stage === 3 || pool.stage >= 5) ? fundedCard() : ""}${holder ? `<p>Payment claimed: ${money(holder.claimed)} USDT</p>` : ""}${status()}<p role="alert">${escapeHtml(problem)}</p></div>`;
    const template = document.createElement("template");
    template.innerHTML = markup;
    const incoming = template.content.firstElementChild!;
    const current = root.firstElementChild;
    if (!current) { root.append(incoming); return; }
    // Keep matching sections and transfer forms in place; update their non-form content.
    const oldChildren = Array.from(current.children);
    const nextChildren = Array.from(incoming.children);
    const cardKey = (element: Element) => element.querySelector<HTMLFormElement>("form[data-class]")?.dataset.class;
    const used = new Set<Element>();
    for (let i = 0; i < nextChildren.length; i++) {
      const next = nextChildren[i];
      const key = cardKey(next);
      const old = key ? oldChildren.find(child => cardKey(child) === key) : undefined;
      if (old) {
        used.add(old);
        const oldForm = old.querySelector<HTMLFormElement>("form")!;
        const newForm = next.querySelector<HTMLFormElement>("form")!;
        oldForm.querySelector<HTMLButtonElement>("button")!.disabled = newForm.querySelector<HTMLButtonElement>("button")!.disabled;
        for (const child of Array.from(old.children)) if (child !== oldForm) child.remove();
        for (const child of Array.from(next.children)) if (child !== newForm) old.insertBefore(child, oldForm);
      } else {
        const anchor = oldChildren.slice(i).find(child => child.parentElement === current && !used.has(child));
        current.insertBefore(next, anchor ?? null);
      }
    }
    for (const old of oldChildren) if (!used.has(old)) old.remove();

  };
  const input = (event: Event) => { const field = event.target as HTMLInputElement; const form = field.closest<HTMLFormElement>("form[data-class]"); if (form) { const values = new FormData(form); draft = { cls: form.dataset.class as ClassName, to: String(values.get("to")), amount: String(values.get("amount")) }; } };
  const submit = async (event: Event) => { event.preventDefault(); if (!draft) return; try { if (!/^\d+(\.\d{1,6})?$/.test(draft.amount)) throw Error("Enter a valid token amount."); const units = parseUnits(draft.amount,6); if (units <= 0n) throw Error("Enter an amount above zero."); problem = await chainSource.transfer(draft.cls,units,draft.to) ?? ""; if (!problem) { draft = undefined; for (const field of (event.target as HTMLFormElement).querySelectorAll<HTMLInputElement>("input")) field.value = ""; } } catch (e) { problem = (e as Error).message; } render(); };
  root.addEventListener("input",input); root.addEventListener("submit",submit); const stop = bind(root,render);
  return () => { stop(); root.removeEventListener("input",input); root.removeEventListener("submit",submit); };
}
