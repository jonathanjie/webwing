// The How It Works page: the scroll story of the first pool, who owes what, the five records, and the terms
// still open. The heavy scenes live here, so the home page stays light.
import { copy, STATUS_LABEL } from "./copy";
import { closingMarkup, headline, mountPage } from "./layout";
import { claimsMarkup } from "./plates/claims";
import { recordsMarkup, startRecords } from "./maquette/records";
import { startStory, storyMarkup } from "./story";

const ROOT = "../";

function pageHeadMarkup() {
  const { howPage } = copy;
  return `<section class="page-head"><div class="sheet-grid" aria-hidden="true"></div><div class="wrap page-head-inner">
    <p class="label">${howPage.label}</p>
    <h1>${headline(howPage.heading)}</h1>
    <p class="lede">${howPage.lede}</p>
  </div></section>`;
}

function openTermsMarkup() {
  const { open } = copy;
  return `<section class="open-terms wrap" aria-labelledby="open-heading">
    <div class="section-intro">
      <p class="label">${open.label}</p>
      <h2 id="open-heading">${headline(open.heading)}</h2>
      <p>${open.text}</p>
    </div>
    <ol class="open-list">
      ${open.items
        .map(
          (item) => `<li><div><strong>${item.term}</strong><span>${item.detail}</span></div><span class="status status-open">${STATUS_LABEL.open}</span></li>`,
        )
        .join("")}
    </ol>
  </section>`;
}

const app = mountPage({
  title: `${copy.howPage.label} | WebWing`,
  root: ROOT,
  current: "how-it-works/",
  main: `${pageHeadMarkup()}${storyMarkup()}${claimsMarkup()}${recordsMarkup()}${openTermsMarkup()}${closingMarkup(ROOT)}`,
});
startStory(app.querySelector(".story")!);
startRecords(app.querySelector(".records")!);
