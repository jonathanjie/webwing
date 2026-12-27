import { copy } from "./copy";
import { startHero } from "./hero";
import { instrument, glyph } from "./icons";
import { mountPage } from "./layout";
import { pool, tiers } from "./app/data";
import { fundingShare, usdt } from "./app/format";

const annualPercent = (r: number) => Math.round(100 * r);
const share = fundingShare(pool.raised, pool.target);

function heroMarkup() {
  const { hero } = copy;
  return `<section class="hero dark" aria-labelledby="hero-heading">
    <div class="wrap hero-inner">
      <div class="hero-copy">
        <p class="label overline">${hero.label}</p>
        <h1 id="hero-heading">${hero.headline[0]}<br><em>${hero.headline[1]}</em></h1>
        <p class="lede">${hero.lede}</p>
        <div class="actions">
          <a class="button button-primary button-gold" href="./app/">Explore the pool</a>
          <a class="button button-ghost" href="./how-it-works/">How it works</a>
        </div>
        <p class="demo-caption">${glyph("info")} No real wallet or deposits. Investments are closed.</p>
      </div>
      <div class="airframe" aria-hidden="true">
        <div class="hero-grid"></div>
        ${instrument()}
        <svg class="wing-drawing" viewBox="0 0 800 590" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"></svg>
      </div>
    </div>
  </section>`;
}

function summaryMarkup() {
  return `<section class="marketplace" id="marketplace" aria-labelledby="pool-heading">
    <div class="wrap">
      <div class="summary-heading">
        <div><p class="label">Simulated pool</p><h2 id="pool-heading">${pool.name}</h2></div>
        <div class="summary-sub"><span>Fixed income</span><span>${pool.cohort}</span></div>
      </div>
      <div class="summary-data">
        <div class="summary-progress">
          <div>Sample escrow <span>${share} of target</span></div>
          <div class="progress-line" role="meter" aria-label="Simulated subscription progress" aria-valuemin="0" aria-valuenow="${pool.raised}" aria-valuemax="${pool.target}"><i style="width:${100 * pool.raised / pool.target}%"></i></div>
          <p>${usdt.format(pool.raised)} <span>of ${usdt.format(pool.target)} USDT</span></p>
        </div>
        <dl>
          <div><dt>Pool target</dt><dd>${usdt.format(pool.target)} <small>USDT</small></dd></div>
          <div><dt>Fixed term</dt><dd>${pool.termMonths} <small>months</small></dd></div>
          <div><dt>Illustrative APY</dt><dd>${annualPercent(tiers[0].apy)}–${annualPercent(tiers[tiers.length - 1].apy)}<small>%</small></dd></div>
        </dl>
      </div>
      <div class="summary-note"><p>Returns depend on available cash. You could lose your entire principal.</p><a class="text-link" href="./app/">View pool details</a></div>
    </div>
  </section>`;
}

function informationMarkup() {
  const { about, reading } = copy;
  return `<section class="insight wrap spread" aria-labelledby="insight-title">
      <div class="intro"><p class="label overline">${about.label}</p><h2 id="insight-title">${about.title}</h2>
        <p>${about.text}</p><a class="text-link" href="./how-it-works/">Compare the outcomes</a>
      </div>
      <dl class="roles">
        ${about.steps.map(item => `<div><dt>${item.title}</dt><dd>${item.text}</dd></div>`).join("")}
      </dl>
    </section>
    <section class="library" aria-labelledby="library-heading"><div class="wrap spread">
      <div class="intro"><p class="label overline">Research</p><h2 id="library-heading">Pool documents</h2><p>${reading.intro}</p></div>
      <div class="resource-list">${reading.items.map(item => `<a class="resource" href="./${item.href}">
        ${glyph("file")}<span>${item.title}</span><small>${item.meta}</small>
      </a>`).join("")}</div>
    </div></section>`;
}

const app = mountPage({ root: "./", current: "", main: heroMarkup() + summaryMarkup() + informationMarkup() });
const hero = app.querySelector<HTMLElement>(".hero")!;
startHero(hero);
