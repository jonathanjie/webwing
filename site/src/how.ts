// The How It Works page: the scroll story of the first pool, who owes what, the five records, and the terms
// still open. The heavy scenes live here, so the home page stays light.
import { copy, STATUS_LABEL } from "./copy";
import { prefersReducedMotion } from "./common";
import { closingMarkup, headline, mountPage } from "./layout";
import { claimsMarkup } from "./plates/claims";
import { recordsMarkup, startRecords } from "./maquette/records";
import { startStory, storyMarkup } from "./story";

const ROOT = "../";

function pageHeadMarkup() {
  const { howPage } = copy;
  return `<section class="page-head"><div class="sheet-grid" aria-hidden="true"></div><div class="wrap page-head-inner">
    <div><p class="label">${howPage.label}</p>
      <h1>${headline(howPage.heading)}</h1>
      <p class="lede">${howPage.lede}</p>
    </div>
    <img class="page-model" src="../pools/skyweb-cohort-1.jpg" width="1440" height="880" alt="Model showing bonds, a vessel of pooled capital and a ring of token holders.">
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
  title: "How the demo works | WebWing",
  root: ROOT,
  current: "how-it-works/",
  main: `${pageHeadMarkup()}${storyMarkup()}${claimsMarkup()}${recordsMarkup()}${openTermsMarkup()}${closingMarkup(ROOT)}`,
});
// The linear version keeps all six explanations readable without a tall sticky canvas.
const story = app.querySelector<HTMLElement>(".story")!;
const records = app.querySelector<HTMLElement>(".records")!;
const useList = prefersReducedMotion() || matchMedia("(max-width: 820px), (max-height: 690px)").matches;
function readAsList() {
  story.classList.add("reading");
  story.querySelectorAll(".caption").forEach(caption => caption.classList.add("is-current"));
}
if (useList) {
  readAsList();
  records.classList.add("reading");
} else {
  try { startStory(story); } catch { readAsList(); }
  try { startRecords(records); } catch { records.classList.add("reading"); }
}
