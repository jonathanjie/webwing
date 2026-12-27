// The app frame: the app bar (with a tab row on phones) and the demo stage bar.
// The demo bar is a control for viewers of the demo, not part of the product: it is the only night-ground
// element in the app, and it is absent on a development network.
import { mark } from "../../icons";
import { stages, stageInfo, type Stage } from "../data";
import { network, deployment } from "../chain/runtime";
import { date, shortHex, escapeHtml } from "../format";
import { connect, isBusy, reset, setStage, state, isLive, liveSnapshot } from "../store";


const ROOT = "../";
export type Route = "pool" | "portfolio" | "activity";
export const ROUTES: { id: Route; hash: string; label: string }[] = [
  { id: "pool", hash: "#/", label: "Pool" },
  { id: "portfolio", hash: "#/portfolio", label: "Portfolio" },
  { id: "activity", hash: "#/activity", label: "Activity" },
];

const tabs = (cls: string, label: string) =>
  `<nav class="${cls}" aria-label="${label}">${ROUTES.map((route) => `<a href="${route.hash}" data-route="${route.id}">${route.label}</a>`).join("")}</nav>`;

/** The demo bar groups the stages as a tree: after subscribing, the pool either misses its target or locks in. */
function demoBar() {
  const button = (id: Stage) => `<button type="button" data-stage="${id}">${stageInfo(id).label}</button>`;
  const arrow = `<span class="demo-arrow" aria-hidden="true">→</span>`;
  return `<div class="demo-bar" role="region" aria-label="Demo controls">
    <span class="demo-bar-label"><span class="stage-indicator" aria-hidden="true"></span>Stage</span>
    <div class="demo-stages">
      ${button("subscribing")}${arrow}
      <span class="demo-branch">${button("missed")}</span>
      <span class="demo-or" aria-hidden="true">or</span>
      <span class="demo-branch">${button("locked")}${arrow}${button("term")}${arrow}${button("matured")}<span class="demo-or" aria-hidden="true">or</span>${button("blackswan")}</span>
    </div>
    <label class="demo-select"><span class="visually-hidden">Demo stage</span>
      <select data-stage-select>${stages.map((stage, index) => `<option value="${stage.id}">${index + 1}/${stages.length} · ${stage.label}</option>`).join("")}</select>
    </label>
    <span class="demo-date" data-demo-date></span>
    <button type="button" class="demo-reset" data-demo-reset aria-label="Reset demo">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M3 8a7.1 7.1 0 1 1 .3 5M3 3v5h5"/></svg>Reset
    </button>
  </div>`;
}

export function shellMarkup() {
  return `<a class="skip" href="#main">Skip to content</a>
  <header class="app-bar">
    <a class="brand" href="${ROOT}" aria-label="WebWing home">${mark(22)}<span class="wordmark">WebWing</span></a>
    ${tabs("app-nav", "App")}
    ${!isLive ? `<span class="demo-chip" title="Figures and the wallet are simulated">Demo</span>` : `<span class="network-chip">${escapeHtml(deployment?.network ?? network)}</span>`}
    <button class="button button-primary wallet-button" type="button" data-wallet>${isLive ? "Connect wallet" : "Try demo wallet"}</button>
  </header>
  ${tabs("app-tabs", "App sections")}
  ${isLive ? "" : `<aside class="demo-notice" aria-label="Demo only">
    <strong>Simulation only</strong><span>No real funds or wallet. Investments are closed.</span>
    <a href="../guide/">Read the guide <span aria-hidden="true">→</span></a>
  </aside>`}
  <main id="main" class="app-main${!isLive ? " has-demo-bar" : ""}" data-view tabindex="-1"></main>
  ${!isLive ? demoBar() : ""}`;
}

/** Bind the shell's controls. Call once after shellMarkup() is in the page. */
export function bindShell(app: HTMLElement) {
  app.querySelector("[data-wallet]")!.addEventListener("click", () => {
    if (isLive || !state().connected) connect();
    else window.location.hash = "#/portfolio";
  });
  if (isLive) return;
  app.querySelectorAll<HTMLButtonElement>("[data-stage]").forEach((button) => button.addEventListener("click", () => setStage(button.dataset.stage as Stage)));
  app.querySelector<HTMLSelectElement>("[data-stage-select]")!.addEventListener("change", (event) => setStage((event.target as HTMLSelectElement).value as Stage));
  app.querySelector("[data-demo-reset]")!.addEventListener("click", reset);
}

/** Bring the shell up to date with the store and the route. */
export function renderShell(app: HTMLElement, route: Route) {
  const facts = state();
  const connected = isLive ? !!liveSnapshot().address : facts.connected;
  app.querySelectorAll<HTMLAnchorElement>("[data-route]").forEach((link) => {
    if (link.dataset.route === route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  const wallet = app.querySelector<HTMLButtonElement>("[data-wallet]")!;
  wallet.textContent = isLive
    ? connected ? shortHex(liveSnapshot().address ?? "") : "Connect wallet"
    : connected ? "Demo wallet" : "Try demo wallet";
  wallet.title = !isLive && connected ? "View demo portfolio" : "";
  wallet.classList.toggle("is-connected", connected);
  if (isLive) return;
  app.querySelectorAll<HTMLButtonElement>("[data-stage]").forEach((button) => {
    const current = button.dataset.stage === facts.stage;
    button.setAttribute("aria-pressed", String(current));
    button.disabled = isBusy();
  });
  const select = app.querySelector<HTMLSelectElement>("[data-stage-select]")!;
  select.value = facts.stage;
  select.disabled = isBusy();
  app.querySelector<HTMLButtonElement>("[data-demo-reset]")!.disabled = isBusy();
  app.querySelector("[data-demo-date]")!.textContent = date(stageInfo(facts.stage).now);
}
