// The WebWing app: the first pool, the investor's portfolio and their activity, on demo data.
// One page with hash routes (#/, #/portfolio, #/activity). The shell is drawn once; the active view is
// mounted into <main> and unmounted when the route changes. Hashes that do not start with "#/" (the skip
// link's #main) are not routes.
import "@fontsource/newsreader/400.css";
import "@fontsource/newsreader/500.css";
import "@fontsource/newsreader/600.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "../styles/tokens.css";
import "../styles/base.css";
import "../styles/app.css";
import { onChange, isLive } from "./store";
import { bindShell, renderShell, ROUTES, shellMarkup, type Route } from "./views/shell";
import { mountPool } from "./views/pool";
import { mountPortfolio } from "./views/portfolio";
import { mountActivity } from "./views/activity";

/** A view draws itself into `root`, keeps itself up to date, and returns a function that removes it. */
export type Mount = (root: HTMLElement) => () => void;

const VIEWS: Record<Route, Mount> = { pool: mountPool, portfolio: mountPortfolio, activity: mountActivity };
const TITLES: Record<Route, string> = { pool: "SkyWeb Bond Pool · Cohort 1", portfolio: "Portfolio", activity: "Activity" };

const app = document.querySelector<HTMLElement>("#app")!;
app.innerHTML = shellMarkup();
bindShell(app);
const viewRoot = app.querySelector<HTMLElement>("[data-view]")!;

let route: Route = "pool";
let unmount: (() => void) | null = null;

function routeFromHash(): Route | null {
  const hash = window.location.hash;
  if (hash === "" || hash === "#/") return "pool";
  if (!hash.startsWith("#/")) return null;
  return ROUTES.find((item) => item.hash === hash)?.id ?? "pool";
}

function show(next: Route) {
  const changed = next !== route || !unmount;
  route = next;
  renderShell(app, route);
  if (!changed) return;
  unmount?.();
  viewRoot.innerHTML = "";
  unmount = VIEWS[route](viewRoot);
  document.title = `${TITLES[route]} | WebWing${isLive ? "" : " demo"}`;
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", () => {
  const next = routeFromHash();
  if (next) show(next);
});
onChange(() => renderShell(app, route));
show(routeFromHash() ?? "pool");
