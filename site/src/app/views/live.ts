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
  const render = () => {
    const { pool, holder, address, balance, pending, error, timestamp } = liveSnapshot();
    const label = pool ? ["Subscribing", "Target missed", "Locked in", "Settlement failed", timestamp < pool.valueDate ? "Waiting for value date" : "In term", pool.funded.every(x => x === 0n) ? "Awaiting payment" : "Payment due", "Resolved"][pool.stage] : "Pool unavailable";
    const room = pool ? pool.cap - pool.totalAccepted : 0n;
    const form = !pool ? "" : !address ? button("connect", "Connect wallet", !!pending) : pool.stage === 0 ? !holder ? "<p>Checking eligibility…</p>" : holder.frozen ? "<p>This wallet is frozen during a wallet recovery.</p>" : !holder.eligible ? "<p>Not eligible</p>" : `<form data-live-subscribe><label>Amount in USDT<input name="amount" inputmode="decimal" value="${escapeHtml(amount)}" required></label><p>Wallet balance: ${money(balance)} USDT</p><p>Room left: ${money(room)} USDT</p><label><input type="checkbox" name="partial" ${partial ? "checked" : ""}> Accept a partial subscription if the room changes</label><label><input type="checkbox" name="accepted" ${accepted ? "checked" : ""}> I accept the pool terms and risks.</label><button class="button button-primary" ${pending ? "disabled" : ""}>Subscribe</button><p role="alert">${escapeHtml(problem)}</p></form>` : pool.stage === 1 && holder?.accepted ? button("refund", "Claim refund", !!pending) : pool.stage >= 2 && holder?.accepted && !holder.minted ? button("mint", "Claim pool tokens", !!pending) : "";
    root.innerHTML = `<div class="app-ledger"><header class="ledger-head"><p class="label">${terms.series}</p><h1>${terms.name} · ${terms.cohort}</h1><p>${label}</p></header>${pool ? `<section class="stage-card position"><h2 class="card-label">Funding</h2>${figure(money(pool.totalAccepted), "USDT")}<p>of ${money(pool.cap)} USDT target</p><p>Deadline: ${day(pool.deadline)} · Value date: ${day(pool.valueDate)} · Payment date: ${day(pool.maturity)}</p><p>Minimum: ${money(pool.minimum)} USDT</p><p>Accepted: ${money(holder?.accepted ?? 0n)} USDT</p></section>` : error ? "" : "<p>Loading pool…</p>"}<section class="stage-card subscribe">${form}${status()}</section>${pool && (pool.stage === 3 || pool.stage >= 5) ? fundedCard() : ""}<section class="position"><h2>Return tiers</h2>${tiers.map((tier,i) => `<p>${tier.name} · ${pool ? money(pool.tierFloors[i]) : "—"} USDT minimum · ${Math.round(tier.apy * 100)} % APY target</p>`).join("")}<p>In the event of a black swan, the fund will pay out a 7 % APY payout.</p></section></div>`;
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
      return `<section class="stage-card position"><h2 class="card-label">${tier.name}</h2>${figure(money(count * factor / WAD), "USD indicative value")}${rows([{ label: "Tokens", value: money(count) }, { label: "Indicative price", value: `${money(factor * UNIT / WAD,4)} USD` }])}<p>Tokens: ${money(count)}</p><p>The market sets its own price.</p>${(pool.stage === 2 || pool.stage === 4) && !holder?.frozen ? `<form data-class="${tier.name}"><label>Recipient address<input name="to" value="${escapeHtml(draft?.cls === tier.name ? draft.to : "")}" required></label><label>Tokens<input name="amount" value="${escapeHtml(draft?.cls === tier.name ? draft.amount : "")}" required></label><button class="button button-primary" ${pending ? "disabled" : ""}>Transfer</button></form>` : ""}</section>`;
    }).join("");
    const acceptedPosition = holder && holder.accepted > 0n && !holder.minted
      ? `${stageCard({ label: `Accepted position · ${tiers[holder.cls].name}`, figure: figure(money(holder.accepted), "USDT"), next: pool?.stage === 1 ? "Target missed. Claim your refund." : "Pool tokens are minted at lock-in." })}`
      : "";
    root.innerHTML = `<div class="app-ledger"><header class="ledger-head"><h1>Your pool tokens</h1>${address ? `<p>Wallet balance: ${money(balance)} USDT</p>` : button("connect","Connect wallet",!!pending)}</header>${holder?.accepted && !holder.minted && pool && pool.stage >= 2 ? button("mint","Claim pool tokens",!!pending) : ""}${pool?.stage === 1 && holder?.accepted ? button("refund","Claim refund",!!pending) : ""}${acceptedPosition}${cards || (acceptedPosition ? "" : "<p>No pool tokens held.</p>")}${pool && (pool.stage === 3 || pool.stage >= 5) ? fundedCard() : ""}${holder ? `<p>Payment claimed: ${money(holder.claimed)} USDT</p>` : ""}${status()}<p role="alert">${escapeHtml(problem)}</p></div>`;
  };
  const input = (event: Event) => { const field = event.target as HTMLInputElement; const form = field.closest<HTMLFormElement>("form[data-class]"); if (form) { const values = new FormData(form); draft = { cls: form.dataset.class as ClassName, to: String(values.get("to")), amount: String(values.get("amount")) }; } };
  const submit = async (event: Event) => { event.preventDefault(); if (!draft) return; try { if (!/^\d+(\.\d{1,6})?$/.test(draft.amount)) throw Error("Enter a valid token amount."); const units = parseUnits(draft.amount,6); if (units <= 0n) throw Error("Enter an amount above zero."); problem = await chainSource.transfer(draft.cls,units,draft.to) ?? ""; if (!problem) draft = undefined; } catch (e) { problem = (e as Error).message; } render(); };
  root.addEventListener("input",input); root.addEventListener("submit",submit); const stop = bind(root,render);
  return () => { stop(); root.removeEventListener("input",input); root.removeEventListener("submit",submit); };
}
