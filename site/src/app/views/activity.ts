import "../../styles/app-ledger.css";
import { cents, date, escapeHtml, shortHex, usdt } from "../format";
import { onChange, state, isLive, liveSnapshot } from "../store";
import { money } from "../chain/runtime";
import { emptyState } from "./parts";

export function mountActivity(root: HTMLElement): () => void {
  const render = () => {
    const liveItems = isLive ? liveSnapshot().activity : [];
    const items = [...state().activity].sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id - a.id);
    const body = isLive ? liveItems.map(item => `<tr><td>${date(new Date(Number(item.at) * 1000))}</td><td>${escapeHtml(item.text)}</td><td class="num">${item.debit ? "−" : "+"}${money(item.amount)} ${escapeHtml(item.unit)}</td><td class="ledger-hash">${escapeHtml(shortHex(item.tx))}</td></tr>`).join("") : items.map((item) => {
      const sign = item.kind === "subscribe" || item.kind === "transfer" ? "−" : "+";
      const amount = (item.kind === "claim" ? cents : usdt).format(item.amount);
      const hash = escapeHtml(item.tx);
      return `<tr><td>${date(new Date(item.at))}</td>
        <td>${escapeHtml(item.text)}<small class="ledger-mobile-hash">${hash}</small></td>
        <td class="num">${sign}${amount}<span class="ledger-unit"> ${escapeHtml(item.unit)}</span></td>
        <td class="ledger-hash">${hash}</td></tr>`;
    }).join("");
    root.innerHTML = `<div class="app-ledger">
      <header class="ledger-head"><p class="label overline">${isLive ? "Activity" : "SkyWeb Bond Pool · Cohort 1"}</p><h1>${isLive ? "Your transactions" : "Demo activity"}</h1></header>
      ${(isLive ? liveItems.length : items.length) ? `<div class="ledger-records"><table class="schedule ledger-table"><thead><tr><th scope="col">Date</th><th scope="col">Action</th><th scope="col" class="num">Amount</th><th scope="col" class="ledger-hash">${isLive ? "Hash" : "Demo ID"}</th></tr></thead><tbody>${body}</tbody></table></div>` : emptyState("You have no activity yet.", "#/", "View pool")}
    </div>`;
  };
  render();
  return onChange(render);
}
