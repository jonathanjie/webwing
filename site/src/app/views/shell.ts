// The app frame: the app bar (with a tab row on phones) and the demo stage bar.
// The demo controls are only available in the browser simulation.
import { glyph, mark } from "../../icons";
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

/** A single set of scenarios, with a native picker on compact screens. */
function demoBar() {
  return `<div class="demo-bar" role="region" aria-label="Demo controls"><div class="wrap demo-controls">
    <span class="demo-bar-label">Demo stage</span>
    <div class="demo-stages">
      ${stages.map(({ id, label }) => `<button type="button" data-stage="${id}">${label}</button>`).join("")}
    </div>
    <label class="demo-select"><span class="visually-hidden">Demo stage</span>
      <select data-stage-select>${stages.map((stage) => `<option value="${stage.id}">${stage.label}</option>`).join("")}</select>
    </label>
    <span class="demo-date">${glyph("calendar", 16)}<span data-demo-date></span></span>
    <button type="button" class="demo-reset" data-demo-reset aria-label="Reset demo">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M3 8a7.1 7.1 0 1 1 .3 5M3 3v5h5"/></svg><span>Reset</span>
    </button>
  </div></div>`;
}

export function shellMarkup() {
  return `<a class="skip" href="#main">Skip to content</a>
  <header class="app-bar"><div class="wrap app-top">
    <a class="brand" href="${ROOT}" aria-label="WebWing home">${mark(26)}<span class="wordmark">WebWing</span></a>
    ${tabs("app-nav", "App")}
    ${!isLive ? `<span class="demo-chip" title="Figures and the wallet are simulated">Demo</span>` : `<span class="network-chip">${escapeHtml(deployment?.network ?? network)}</span>`}
    <button class="button button-gold wallet-button" type="button" data-wallet>${glyph("wallet")}<span data-wallet-label>${isLive ? "Connect wallet" : "Try demo wallet"}</span></button>
    </div>
    ${tabs("app-tabs", "App sections")}
  </header>
  ${isLive ? "" : `<aside class="demo-notice" aria-label="Demo only">
    <div class="wrap notice-inner">
      ${glyph("info", 17)}<p><strong>Simulation only.</strong> No real funds or wallet. Investments are closed.</p>
      <a href="../guide/">${glyph("book", 16)} Read the guide</a>
    </div>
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
  wallet.querySelector("[data-wallet-label]")!.textContent = isLive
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
