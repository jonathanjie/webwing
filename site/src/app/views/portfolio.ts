import "../../styles/app-ledger.css";
import { type ClassName, indicativePrice, paymentPerToken, redemptionDate, stageInfo, tierByName, tiers } from "../data";
import { cents, date, escapeHtml, percent, price, shortHex, usdt } from "../format";
import { claim, claimRefund, connect, inEscrow, isBusy, onChange, setBusy, state, tokens, transfer, walletUsdt } from "../store";
import { actionButton, emptyState, figure, rows } from "./parts";

import { isLive } from "../store";
import { mountLivePortfolio } from "./live";

type Draft = { cls: ClassName; to: string; amount: string; confirm: boolean; problem: string };

export function mountPortfolio(root: HTMLElement): () => void {
  if (isLive) return mountLivePortfolio(root);
  let draft: Draft | null = null;
  root.innerHTML = `<div class="app-ledger">
    <header class="ledger-head"><p class="label">Portfolio</p><h1>Your pool tokens</h1><div data-wallet></div></header>
    <div class="ledger-positions" data-positions></div>
    <p class="card-next">No early redemption. You can sell or transfer pool tokens at any time. The market sets its own price.</p>
  </div>`;
  const wallet = root.querySelector<HTMLElement>("[data-wallet]")!;
  const positions = root.querySelector<HTMLElement>("[data-positions]")!;

  function transferForm(current: Draft) {
    const disabled = isBusy() ? " disabled" : "";
    const controls = current.confirm
      ? `<p>Send <strong>${usdt.format(Number(current.amount))} ${current.cls} tokens</strong> to <strong>${escapeHtml(shortHex(current.to))}</strong>?</p>
         <button class="button button-primary" type="submit"${disabled}>${isBusy() ? "Confirming…" : "Confirm transfer"}</button>
         <button class="button button-quiet" type="button" data-action="back"${disabled}>Back</button>`
      : `<label>Recipient address<input name="to" type="text" placeholder="0x…" value="${escapeHtml(current.to)}" required autocomplete="off" spellcheck="false"${disabled}></label>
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
    const label = blackSwan ? "Floor payout due" : due ? "Payment due" : "Indicative value";
    const value = count * (due ? paymentPerToken(apy, blackSwan) : unitPrice);
    return `<section class="position">
      <h2>${cls} · ${label}</h2>
      ${figure(cents.format(value), due ? "USDT" : "USD")}
      ${rows([
        { label: "Tokens", value: usdt.format(count) },
        { label: "Class APY", value: percent(apy) },
        { label: "Indicative price", value: `${price.format(unitPrice)} USD` },
        ...(!blackSwan ? [{ label: "Target payment at month six", value: `${cents.format(count * paymentPerToken(apy, false))} USDT` }] : []),
        { label: "Floor", value: `${cents.format(count * paymentPerToken(apy, true))} USDT` },
        { label: "Payment date", value: date(redemptionDate) },
      ])}
      ${blackSwan ? `<p class="card-next">In the event of a black swan, the fund will pay out a 7 % APY payout.</p>` : ""}
      ${due ? actionButton("claim", "Claim payment", isBusy()) : draft?.cls === cls ? transferForm(draft) : `<button class="button button-quiet" type="button" data-action="transfer" data-class="${cls}"${isBusy() ? " disabled" : ""}>Transfer</button>`}
    </section>`;
  }

  function render(preserveForm = false) {
    const { connected, stage, claimedUsdt } = state();
    const held = tokens();
    const canTransfer = stage === "locked" || stage === "term";
    if (draft && (!canTransfer || !held[draft.cls])) draft = null;
    wallet.innerHTML = connected
      ? `<p>Wallet balance: <strong>${cents.format(walletUsdt())} USDT</strong></p>`
      : `<button class="button button-quiet" type="button" data-action="connect">Connect wallet</button>`;

    // Keep the active form node in place on store updates, including its focused input.
    const activeForm = positions.querySelector<HTMLFormElement>(".ledger-transfer");
    const savedFocus = activeForm?.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
    const cards = tiers.filter(({ name }) => held[name] > 0).map(({ name }) => position(name, held[name]));
    positions.innerHTML = claimedUsdt > 0
      ? `<section class="position"><h2>Paid</h2>${figure(cents.format(claimedUsdt), "USDT")}</section>`
      : inEscrow() > 0
        ? `<section class="position"><h2>In escrow</h2>${figure(cents.format(inEscrow()), "USDT")}<p class="card-next">Pool tokens are minted at lock-in.</p>${stage === "missed" ? actionButton("refund", "Claim refund", isBusy()) : ""}</section>`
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
    if (input.name === "to") draft.to = input.value;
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
        draft = { cls: button.dataset.class as ClassName, to: "", amount: "", confirm: false, problem: "" };
        render();
        positions.querySelector<HTMLInputElement>("[name=to]")?.focus();
        break;
      case "back": if (draft) { draft.confirm = false; render(); } break;
      case "cancel": draft = null; render(); break;
    }
  }

  function submit(event: Event) {
    event.preventDefault();
    if (!draft || isBusy()) return;
    const current = draft;
    const amount = Number(current.amount);
    if (!current.confirm) {
      current.to = current.to.trim();
      current.problem = !/^0x[0-9a-fA-F]{40}$/.test(current.to) ? "Enter a wallet address: 0x and 40 hex characters."
        : !/^\d+$/.test(current.amount) || !Number.isSafeInteger(amount) || amount <= 0 ? "Enter a whole number of tokens."
          : amount > tokens()[current.cls] ? `You hold ${tokens()[current.cls]} ${current.cls} tokens.` : "";
      current.confirm = !current.problem;
      render();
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
