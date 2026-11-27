// What every marketing page shares: fonts, styles, navigation, the closing band and the footer.
// Pages live at the root (home) or one folder down (how-it-works/). Links in copy.ts are written from the
// root; `pageLink` adds the way back to the root for pages in a folder.
import "@fontsource/newsreader/400.css";
import "@fontsource/newsreader/500.css";
import "@fontsource/newsreader/600.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/home.css";
import { copy } from "./copy";
import { mark } from "./icons";

/** "./" on the home page, "../" on a page one folder down. */
export type Root = "./" | "../";

export const headline = (lines: string[]) => lines.join("<br>");

/** A root-relative link as seen from this page. An in-page anchor of the home page stays an anchor there. */
export function pageLink(href: string, root: Root) {
  if (/^(https?:|mailto:)/.test(href)) return href;
  if (href.startsWith("#")) return root === "./" ? href : `${root}${href}`;
  return `${root}${href}`;
}

function navMarkup(root: Root, current: string) {
  const { nav } = copy;
  return `<header class="nav" data-nav>
    <a class="brand" href="${root}" aria-label="${nav.brand} home">${mark(24)}<span class="wordmark">${nav.brand}</span><span class="by">${nav.by}</span></a>
    <nav class="links" aria-label="Main">${nav.links
      .map((link) => `<a href="${pageLink(link.href, root)}"${link.href === current ? ' aria-current="page"' : ""}>${link.label}</a>`)
      .join("")}</nav>
    <a class="button button-primary" href="${pageLink(nav.cta.href, root)}">${nav.cta.label}</a>
  </header>`;
}

export function closingMarkup(root: Root) {
  const { cta } = copy;
  return `<section class="closing" aria-labelledby="closing-heading"><div class="wrap closing-inner">
    <div><p class="label">${cta.label}</p><h2 id="closing-heading">${cta.heading}</h2><p>${cta.text}</p></div>
    <div class="closing-actions">
      <a class="button button-primary button-on-dark" href="${pageLink(cta.button.href, root)}">${cta.button.label}</a>
      <p class="closing-papers">Read the ${copy.papers.map((paper) => `<a href="${pageLink(paper.href, root)}">${paper.title.toLowerCase()}</a>`).join(" or the ")}.</p>
    </div>
  </div></section>`;
}

function footerMarkup(root: Root) {
  return `<footer class="footer"><div class="wrap footer-inner">
    <a class="brand" href="${root}">${mark(22)}<span class="wordmark">WebWing</span></a>
    <p>${copy.footer.note}</p>
    <nav class="footer-papers" aria-label="Papers">${copy.papers.map((paper) => `<a href="${pageLink(paper.href, root)}">${paper.title}<span>${paper.meta}</span></a>`).join("")}<span class="mono">${copy.footer.date}</span></nav>
  </div></footer>`;
}

/** Renders a page into #app and returns its root element, so the page can start its scenes. */
export function mountPage(options: { title: string; root: Root; current: string; main: string }) {
  document.title = options.title;
  const app = document.querySelector<HTMLElement>("#app")!;
  app.innerHTML = `<a class="skip" href="#main">Skip to content</a>${navMarkup(options.root, options.current)}<main id="main">${options.main}</main>${footerMarkup(options.root)}`;

  // The navigation turns dark while a dark section is under it.
  const nav = app.querySelector<HTMLElement>("[data-nav]")!;
  const darkSections = [...app.querySelectorAll<HTMLElement>(".story, .closing, .how-teaser")];
  const updateNav = () => {
    const probe = nav.offsetHeight / 2;
    nav.classList.toggle(
      "on-dark",
      darkSections.some((section) => {
        const rect = section.getBoundingClientRect();
        return rect.top <= probe && rect.bottom >= probe;
      }),
    );
  };
  window.addEventListener("scroll", updateNav, { passive: true });
  updateNav();
  return app;
}
