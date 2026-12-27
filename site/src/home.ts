// The WebWing home page: the promise, the marketplace and its pools, a short view of how a pool works.
// The full mechanism lives on the How It Works page (how.ts). All text comes from copy.ts.
import { copy } from "./copy";
import { prefersReducedMotion } from "./common";
import { stillFlyer } from "./wing/plate";
import { mark } from "./icons";
import { closingMarkup, headline, mountPage, pageLink } from "./layout";

const ROOT = "./";

function heroMarkup() {
  const { hero } = copy;
  return `<section class="hero" aria-labelledby="hero-heading">
    <div class="hero-grid" aria-hidden="true"></div>
    <canvas class="hero-canvas" aria-hidden="true"></canvas>
    <div class="hero-dimensions" aria-hidden="true"></div>
    <dl class="title-block" aria-hidden="true">
      ${hero.titleBlock.map((row) => `<div><dt>${row.label}</dt><dd>${row.value}</dd></div>`).join("")}
    </dl>
    <div class="hero-copy">
      <p class="label">${hero.label}</p>
      <h1 id="hero-heading">${headline(hero.headline)}</h1>
      <p class="lede">${hero.lede}</p>
      <p class="demo-caption">No real wallet or deposits. Investments are closed.</p>
      <div class="actions">
        <a class="button button-primary" href="${pageLink(hero.primary.href, ROOT)}">${hero.primary.label}<span aria-hidden="true">→</span></a>
        <a class="button button-quiet" href="${pageLink(hero.secondary.href, ROOT)}">${hero.secondary.label}</a>
      </div>
    </div>
  </section>`;
}

function marketplaceMarkup() {
  const { marketplace } = copy;
  return `<section class="marketplace wrap" id="marketplace" aria-labelledby="marketplace-heading">
    <div class="marketplace-intro">
      <div class="section-intro">
        <p class="label">${marketplace.label}</p>
        <h2 id="marketplace-heading">${headline(marketplace.heading)}</h2>
        <p>${marketplace.text}</p>
      </div>
      <ol class="steps">
        ${marketplace.steps.map((step, index) => `<li><span class="row-no">0${index + 1}</span><div><strong>${step.title}</strong><p>${step.text}</p></div></li>`).join("")}
      </ol>
    </div>
    <p class="label pools-label">${marketplace.poolsLabel}</p>
    <div class="pools">
      ${marketplace.pools
        .map(
          (pool) => `<article class="pool-card${pool.first ? " is-first" : ""}">
            <header>
              ${mark(22, !pool.first)}
              <span class="status status-${pool.first ? "first" : pool.status}">${pool.statusText}</span>
            </header>
            <h3>${pool.name}</h3>
            <p class="pool-manager">${pool.manager}</p>
            <dl>${pool.rows.map((row) => `<div><dt>${row.label}</dt><dd>${row.value}</dd></div>`).join("")}</dl>
            ${"href" in pool && pool.href ? `<a class="pool-link" href="${pageLink(pool.href, ROOT)}">${pool.link}</a>` : ""}
          </article>`,
        )
        .join("")}
    </div>
  </section>`;
}

function howTeaserMarkup() {
  const { howTeaser } = copy;
  return `<section class="how-teaser" aria-labelledby="how-teaser-heading"><div class="wrap">
    <div class="how-teaser-head">
      <div><p class="label">${howTeaser.label}</p><h2 id="how-teaser-heading">${headline(howTeaser.heading)}</h2></div>
      <a class="button button-on-dark" href="${pageLink(howTeaser.link.href, ROOT)}">${howTeaser.link.label}</a>
    </div>
    <ol class="phases">
      ${howTeaser.phases.map((phase, index) => `<li><span class="phase-no">0${index + 1}</span><strong>${phase.name}</strong><p>${phase.text}</p></li>`).join("")}
    </ol>
  </div></section>`;
}

function researchMarkup() {
  const { research } = copy;
  return `<section class="research wrap" id="research" aria-labelledby="research-heading">
    <div class="section-intro">
      <p class="label">${research.label}</p>
      <h2 id="research-heading">${headline(research.heading)}</h2>
    </div>
    <div class="resources">
      ${research.items.map((item) => `<a class="resource" href="${pageLink(item.href, ROOT)}"><span><strong>${item.title}</strong><small>${item.meta}</small></span></a>`).join("")}
    </div>
  </section>
`;
}

const app = mountPage({
  title: copy.meta.title,
  root: ROOT,
  current: "",
  main: `${heroMarkup()}${marketplaceMarkup()}${howTeaserMarkup()}${researchMarkup()}${closingMarkup(ROOT)}`,
});
const hero = app.querySelector<HTMLElement>(".hero")!;
const canvas = hero.querySelector<HTMLCanvasElement>("canvas")!;
if (prefersReducedMotion() && !new URLSearchParams(location.search).has("t")) {
  stillFlyer(canvas);
} else {
  import("./hero").then(({ startHero }) => startHero(hero)).catch(() => stillFlyer(canvas));
}
