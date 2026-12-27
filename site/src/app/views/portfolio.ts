import "../../styles/app-ledger.css";
import { glyph } from "../../icons";
import { type ClassName, demoRecipient, indicativePrice, paymentPerToken, redemptionDate, stageInfo, tierByName, tiers } from "../data";
import { cents, date, escapeHtml, percent, price, usdt } from "../format";
import { claim, claimRefund, connect, inEscrow, isBusy, isLive, onChange, setBusy, state, tokens, transfer, walletUsdt } from "../store";
import { actionButton, emptyState, figure, rows } from "./parts";
import { mountLivePortfolio } from "../chain/runtime";

type Draft = { cls: ClassName; to: string; amount: string; confirm: boolean; problem: string };

export function mountPortfolio(root: HTMLElement): () => void {
  if (isLive) return mountLivePortfolio(root);
  let draft: Draft | null = null;
  root.innerHTML = `<div class="app-ledger">
    <header class="ledger-head"><p class="label overline">SkyWeb Bond Pool · Cohort 1</p><h1>Demo portfolio</h1><div data-demo-balance></div></header>
    <div class="ledger-positions" data-positions></div>
    <div class="ledger-explainer">${glyph("info")}<p><strong>No early redemption.</strong> During the term, you can transfer tokens to a sample recipient. Real transfers would require an eligible recipient, and a buyer may be unavailable.</p></div>
  </div>`;
  const wallet = root.querySelector<HTMLElement>("[data-demo-balance]")!;
  const positions = root.querySelector<HTMLElement>("[data-positions]")!;

  function transferForm(current: Draft) {
    const disabled = isBusy() ? " disabled" : "";
    const controls = current.confirm
      ? `<p>Simulate sending <strong>${usdt.format(Number(current.amount))} ${current.cls} tokens</strong> to <strong>${escapeHtml(current.to)}</strong>?</p>
         <button class="button button-primary" type="submit"${disabled}>${isBusy() ? "Confirming…" : "Confirm transfer"}</button>
         <button class="button button-quiet" type="button" data-action="back"${disabled}>Back</button>`
      : `<p>Demo recipient · <strong>${demoRecipient}</strong></p>
         <label>Tokens<input name="amount" type="text" inputmode="numeric" value="${escapeHtml(current.amount)}" required${disabled}></label>
         <button class="button button-primary" type="submit"${disabled}>Continue</button>
         <button class="button button-quiet" type="button" data-action="cancel"${disabled}>Cancel</button>`;
    return `<form class="ledger-transfer">${controls}<p class="field-help" role="alert">${escapeHtml(current.problem)}</p></form>`;
  }

  function position(cls: ClassName, count: number) {
    const apy = tierByName(cls).apy;
    const unitPrice = indicativePrice(apy, stageInfo(state().stage).now);
    const blackSwan = state().stage === "blackswan";
    const due = state().stage === "matured" || blackSwan;
    const label = blackSwan ? "Lower funding example" : due ? "Fully funded example" : "Indicative value";
    const value = count * (due ? paymentPerToken(apy, blackSwan) : unitPrice);
    return `<section class="position holding">
      <div class="holding-value dark">
        <h2 class="label">${glyph(cls, 22)} ${cls} · ${label}</h2>
        ${figure(cents.format(value), "USDT")}
        <p>${due ? "Payment assumes the amount shown is available to claim." : "This model value is based on time elapsed since the value date. A buyer may offer less."} You could receive nothing.</p>
      </div>
      <div class="holding-details">
      ${rows([
        { label: "Tokens", value: usdt.format(count) },
        { label: "Class APY", value: percent(apy) },
        { label: "Indicative price", value: `${price.format(unitPrice)} USDT` },
        ...(!blackSwan ? [{ label: "Target payment at month six", value: `${cents.format(count * paymentPerToken(apy, false))} USDT` }] : []),
        { label: "Lower example · 7% APY", value: `${cents.format(count * paymentPerToken(apy, true))} USDT` },
        { label: "Model maturity", value: date(redemptionDate) },
      ])}
      ${due ? actionButton("claim", "Simulate claim", isBusy()) : draft?.cls === cls ? transferForm(draft) : `<button class="button button-quiet" type="button" data-action="transfer" data-class="${cls}"${isBusy() ? " disabled" : ""}>Simulate transfer</button>`}
      </div>
    </section>`;
  }

  function render(preserveForm = false) {
    const { connected, stage, claimedUsdt } = state();
    const held = tokens();
    const canTransfer = stage === "locked" || stage === "term";
    if (draft && (!canTransfer || !held[draft.cls])) draft = null;
    wallet.innerHTML = connected
      ? `<p>Demo wallet balance<strong>${cents.format(walletUsdt())} USDT</strong></p>`
      : `<button class="button button-quiet" type="button" data-action="connect">Try demo wallet</button>`;

    // Keep the active form node in place on store updates, including its focused input.
    const activeForm = positions.querySelector<HTMLFormElement>(".ledger-transfer");
    const savedFocus = activeForm?.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
    const cards = tiers.filter(({ name }) => held[name] > 0).map(({ name }) => position(name, held[name]));
    positions.innerHTML = state().refunded
      ? `<section class="position"><h2>Demo refund claimed</h2>${figure(cents.format(state().subscribed), "USDT")}</section>`
      : claimedUsdt > 0
      ? `<section class="position"><h2>Demo payment</h2>${figure(cents.format(claimedUsdt), "USDT")}</section>`
      : inEscrow() > 0
        ? `<section class="position"><h2>In escrow</h2>${figure(cents.format(inEscrow()), "USDT")}<p class="card-next">Pool tokens are issued after lock-in.</p>${stage === "missed" ? actionButton("refund", "Simulate refund", isBusy()) : ""}</section>`
        : cards.length ? cards.join("") : emptyState("You have no pool tokens.", "#/", "View pool");
    const replacement = positions.querySelector<HTMLFormElement>(".ledger-transfer");
    if (preserveForm && activeForm && replacement && savedFocus && !isBusy() && !draft?.confirm) {
      replacement.replaceWith(activeForm);
      savedFocus.focus({ preventScroll: true });
    }
  }

  function updateDraft(event: Event) {
    const input = event.target;
    if (!draft || !(input instanceof HTMLInputElement)) return;

    if (input.name === "amount") draft.amount = input.value;
  }

  function click(event: Event) {
    if (!(event.target instanceof Element) || isBusy()) return;
    const button = event.target.closest<HTMLButtonElement>("button[data-action]");
    if (!button) return;
    switch (button.dataset.action) {
      case "connect": connect(); break;
      case "claim": claim(); break;
      case "refund": claimRefund(); break;
      case "transfer":
        draft = { cls: button.dataset.class as ClassName, to: demoRecipient, amount: "", confirm: false, problem: "" };
        render();
        positions.querySelector<HTMLInputElement>("[name=amount]")?.focus();
        break;
      case "back":
        if (draft) {
          draft.confirm = false;
          render();
          positions.querySelector<HTMLInputElement>("[name=amount]")?.focus();
        }
        break;
      case "cancel":
        draft = null;
        render();
        positions.querySelector<HTMLButtonElement>("[data-action=transfer]")?.focus();
        break;
    }
  }

  function submit(event: Event) {
    event.preventDefault();
    if (!draft || isBusy()) return;
    const current = draft;
    const amount = Number(current.amount);
    if (!current.confirm) {
      current.problem = !/^\d+$/.test(current.amount) || !Number.isSafeInteger(amount) || amount <= 0 ? "Enter a whole number of tokens."
          : amount > tokens()[current.cls] ? `You hold ${usdt.format(tokens()[current.cls])} ${current.cls} tokens.` : "";
      current.confirm = !current.problem;
      render();
      positions.querySelector<HTMLElement>(current.confirm ? ".ledger-transfer [type=submit]" : "[name=amount]")?.focus();
      return;
    }
    setBusy(true);
    window.setTimeout(async () => {
      const problem = await transfer(current.cls, amount, current.to);
      if (problem) { current.problem = problem; current.confirm = false; }
      else draft = null;
      setBusy(false);
    }, 1200);
  }

  root.addEventListener("input", updateDraft);
  root.addEventListener("click", click);
  root.addEventListener("submit", submit);
  render();
  const unsubscribe = onChange(() => render(true));
  return () => {
    unsubscribe();
    root.removeEventListener("input", updateDraft);
    root.removeEventListener("click", click);
    root.removeEventListener("submit", submit);
  };
}
