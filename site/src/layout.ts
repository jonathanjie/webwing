import "./styles/type.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/home.css";
import { mark, menuGlyph } from "./icons";
import { bindMenu } from "./menu";

export type Root = "./" | "../";

export function mountPage(options: { root: Root; current: string; main: string }) {
  const { root, current, main } = options;
  const links = [["#marketplace", "The pool"], ["how-it-works/", "How it works"], ["guide/", "Guide"]];
  const app = document.querySelector<HTMLElement>("#app")!;
  app.innerHTML = `<a class="skip" href="#main">Skip to content</a>
    <header class="nav"><div class="wrap nav-inner">
      <a class="brand" href="${root}" aria-label="WebWing home">${mark(26)}<span class="wordmark">WebWing</span></a>
      <nav class="links" id="primary-nav" aria-label="Main">
        ${links.map(([href, label]) => `<a href="${href.startsWith("#") && root === "./" ? href : root + href}"${current === href ? ' aria-current="page"' : ""}>${label}</a>`).join("")}
      </nav>
      <a class="button button-gold" href="${root}app/">Open demo</a>
      ${menuGlyph}
    </div></header>
    <main id="main">${main}</main>
    <footer class="footer"><div class="wrap footer-inner">
      <a class="brand" href="${root}">${mark(23)}<span class="wordmark">WebWing</span></a>
      <p>Demonstration only. WebWing accepts no investments. Figures, dates and returns are illustrative. You could lose all your principal in a real investment.</p>
      <div class="footer-papers"><a href="${root}guide/">Product guide</a><span class="mono">WebWing · 2026</span></div>
    </div></footer>`;
  bindMenu(app);
  return app;
}
