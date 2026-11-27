// The sticky scroll story: six stages of the first pool, from published terms to redemption at month six.
// The scroll position gives a stage value `s` from 0 to 6 (stage n runs from n - 1 to n). The wing, the
// caption, the ledger lines and the cards all read `s`, so scrolling back plays everything backwards.
import { copy, HIDDEN_STATUSES, STATUS_LABEL, type Card, type Stage, type Status } from "./copy";
import { clamp01, easeInOut, prefersReducedMotion, smoother, span, watchVisibility } from "./common";
import { night } from "./theme";
import { PoolScene, type PoolAnchor } from "./pool/scene";
import { EMPTY_STATE, mixState, mixView, type SceneState, type View } from "./scene-state";

const STAGE_COUNT = copy.stages.length;
const PHONE_DISTANCE = 1.55; // camera distance factor on narrow screens

/** The wing at the end of each stage. Index 0 is the start of stage 01. */
const KEY_STATES: SceneState[] = [
  { ...EMPTY_STATE },
  { ...EMPTY_STATE, draw: 1 },
  { ...EMPTY_STATE, draw: 1, fill: 0.62 },
  { ...EMPTY_STATE, draw: 1, fill: 1, closed: 1 },
  { ...EMPTY_STATE, draw: 1, fill: 1, closed: 1, bond: 1, settled: 1 },
  { ...EMPTY_STATE, draw: 1, fill: 1, closed: 1, bond: 1, settled: 1, units: 1 },
  { ...EMPTY_STATE, draw: 1, fill: 1, closed: 1, bond: 1, settled: 1, units: 1, pulses: 1, split: 1 },
];

/**
 * The camera for each stage, in scene units. The vessel stands on the origin, 3.5 high; the bond sits at
 * x = -3.7, the holdings on a ring of radius 3.1 on the floor, and redemption up and to the right at (4.6, 4.6).
 */
const VIEWS: View[] = [
  { target: [-0.8, 1.6, 0], distance: 16, yaw: 18, pitch: 16, roll: 0, fov: 30 },
  { target: [-0.8, 1.6, 0], distance: 15, yaw: 16, pitch: 16, roll: 0, fov: 30 },
  { target: [0, 1.6, 0], distance: 12.5, yaw: 14, pitch: 22, roll: 0, fov: 30 },
  { target: [0, 1.8, 0], distance: 13, yaw: 10, pitch: 16, roll: 0, fov: 30 },
  { target: [-2.1, 1.4, 0], distance: 15, yaw: 8, pitch: 12, roll: 0, fov: 30 },
  { target: [0, 1.0, 0], distance: 16, yaw: 22, pitch: 32, roll: 0, fov: 30 },
  { target: [0.9, 2.2, 0], distance: 18.5, yaw: -8, pitch: 18, roll: 0, fov: 30 },
];

/** Within a stage, the change happens between 10 % and 70 % of its scroll; the rest is a pause to read. */
function stageAmount(s: number) {
  const index = Math.min(STAGE_COUNT - 1, Math.floor(s));
  return { index, amount: smoother(span(s - index, 0.1, 0.7)) };
}

// ------------------------------------------------------------------------------------------------ markup

function statusTag(status: Status, label: string) {
  return HIDDEN_STATUSES.has(status) ? "" : `<span class="status status-${status}">${label}</span>`;
}

function ledgerMarkup(stage: Stage) {
  return stage.ledger
    .map(
      (line) => `<li data-text="${line.text}" aria-label="${line.text}${HIDDEN_STATUSES.has(line.status) ? "" : `, ${STATUS_LABEL[line.status]}`}">
        <i class="ledger-dot" aria-hidden="true"></i>
        <span class="ledger-text" aria-hidden="true"><span class="typed"></span><span class="rest">${line.text}</span></span>
        ${statusTag(line.status, STATUS_LABEL[line.status])}
      </li>`,
    )
    .join("");
}

function cardMarkup(card: Card) {
  return `<article class="data-card" data-anchor="${card.anchor}">
    <header><span class="data-card-title">${card.title}</span>${statusTag(card.status, STATUS_LABEL[card.status])}</header>
    <p class="data-card-main"><span>${card.main.label}</span><strong>${card.main.value}</strong></p>
    <dl>${card.rows.map((row) => `<div><dt>${row.label}</dt><dd>${row.value}</dd></div>`).join("")}</dl>
  </article>`;
}

export function storyMarkup() {
  const { story, phases, stages } = copy;
  return `<section class="story" id="how-it-works" aria-labelledby="story-heading" style="--stages:${STAGE_COUNT}">
    <div class="story-stick">
      <canvas class="story-canvas" aria-hidden="true"></canvas>
      <svg class="leaders" aria-hidden="true"></svg>
      <div class="scene-tags">${story.tags.map((tag) => `<span class="scene-tag" data-anchor="${tag.anchor}" data-from="${tag.from}" data-to="${tag.to}">${tag.text}</span>`).join("")}</div>
      <div class="cards">${stages.map((stage, index) => (stage.card ? `<div class="card-slot" data-stage="${index}">${cardMarkup(stage.card)}</div>` : "")).join("")}</div>
      <div class="story-column">
        <p class="label">${story.label}</p>
        <h2 id="story-heading" class="story-heading">${story.heading}</h2>
        <p class="story-pool">${story.pool}</p>
        <nav class="phase-rail" aria-label="${story.phasesLabel}">
          ${phases.map((phase, index) => `<button type="button" data-phase="${index}">${phase.name}</button>`).join("")}
        </nav>
        <div class="captions">
          ${stages
            .map(
              (stage, index) => `<div class="caption" data-stage="${index}">
                <p class="stage-no">${stage.no} / ${String(STAGE_COUNT).padStart(2, "0")}</p>
                <h3>${stage.title}</h3>
                <p class="stage-text">${stage.text}</p>
                <ul class="ledger">${ledgerMarkup(stage)}</ul>
              </div>`,
            )
            .join("")}
        </div>
        <nav class="stage-rail" aria-label="${story.stagesLabel}">
          ${stages.map((stage, index) => `<button type="button" data-stage="${index}" aria-label="${stage.no} ${stage.title}"><span></span></button>`).join("")}
        </nav>
      </div>
    </div>
  </section>`;
}

// ------------------------------------------------------------------------------------------------ behaviour

export function startStory(section: HTMLElement) {
  const canvas = section.querySelector<HTMLCanvasElement>(".story-canvas")!;
  const leaders = section.querySelector<SVGSVGElement>(".leaders")!;
  const captions = [...section.querySelectorAll<HTMLElement>(".caption")];
  const phaseRail = section.querySelector<HTMLElement>(".phase-rail")!;
  const phaseButtons = [...phaseRail.querySelectorAll<HTMLButtonElement>("button")];
  const stageButtons = [...section.querySelectorAll<HTMLButtonElement>(".stage-rail button")];
  const cardSlots = [...section.querySelectorAll<HTMLElement>(".card-slot")];
  const reduced = prefersReducedMotion();
  const scene = new PoolScene(canvas, night);
  const tags = [...section.querySelectorAll<HTMLElement>(".scene-tag")];

  // A review hook, as on the MarinaFrame page: ?s=4.5 holds the story at the middle of stage 05.
  const held = new URLSearchParams(location.search).get("s");
  const heldStage = held === null ? null : Number(held);

  let shown = 0; // the stage value on screen, which follows the scroll with a short delay
  let visible = false;
  let lastTime = performance.now();
  let lastCaption = -1;

  const isNarrow = () => window.innerWidth < 820;

  function scrollStage(): number {
    if (heldStage !== null && !Number.isNaN(heldStage)) return Math.min(STAGE_COUNT - 0.001, Math.max(0, heldStage));
    const rect = section.getBoundingClientRect();
    const travel = rect.height - window.innerHeight;
    return clamp01(-rect.top / travel) * (STAGE_COUNT - 0.001);
  }

  function resize() {
    scene.resize(canvas.clientWidth, canvas.clientHeight);
  }
  new ResizeObserver(resize).observe(canvas);

  function updateCaption(index: number, local: number) {
    if (index !== lastCaption) {
      captions.forEach((caption, k) => caption.classList.toggle("is-current", k === index));
      stageButtons.forEach((button, k) => button.toggleAttribute("aria-current", k === index));
      const phaseIndex = copy.phases.findIndex((phase) => index < phase.until);
      phaseButtons.forEach((button, k) => button.toggleAttribute("aria-current", k === phaseIndex));
      lastCaption = index;
    }
    stageButtons.forEach((button, k) => button.style.setProperty("--progress", String(k < index ? 1 : k === index ? local : 0)));

    // Ledger lines type in with the scroll, one after another, between 15 % and 80 % of the stage.
    const lines = [...captions[index].querySelectorAll<HTMLElement>(".ledger li")];
    lines.forEach((line, k) => {
      const share = reduced ? 1 : span(local, 0.15 + (0.65 * k) / lines.length, 0.15 + (0.65 * (k + 1)) / lines.length);
      const text = line.dataset.text ?? "";
      const count = Math.round(share * text.length);
      line.querySelector(".typed")!.textContent = text.slice(0, count);
      line.querySelector(".rest")!.textContent = text.slice(count);
      line.classList.toggle("is-done", share >= 1);
    });
  }

  function updateCards(s: number) {
    const index = Math.floor(s);
    const local = s - index;
    let paths = "";
    const canvasRect = canvas.getBoundingClientRect();
    // On a phone, cards sit just under the phase rail.
    const phoneTop = phaseRail.getBoundingClientRect().bottom - canvasRect.top + 14;
    for (const slot of cardSlots) {
      const stage = Number(slot.dataset.stage);
      // A card shows for its own stage, after the camera has settled.
      const opacity = stage === index ? span(local, 0.45, 0.6) * (1 - span(local, 0.95, 1)) : 0;
      slot.style.opacity = String(opacity);
      slot.style.visibility = opacity > 0.01 ? "visible" : "hidden";
      if (opacity <= 0.01) continue;
      const card = slot.firstElementChild as HTMLElement;
      const anchor = scene.anchor(card.dataset.anchor as PoolAnchor);
      const narrow = isNarrow();
      const width = card.offsetWidth;
      const height = card.offsetHeight;
      // Place the card up and to the right of its point, inside the canvas and clear of the caption column.
      const minX = narrow ? 16 : Math.min(canvasRect.width * 0.4, 520);
      let x = narrow ? 16 : anchor.x + 70;
      let y = narrow ? phoneTop : anchor.y - height - 60;
      x = Math.max(minX, Math.min(canvasRect.width - width - 24, x));
      y = Math.max(narrow ? phoneTop : 90, Math.min(canvasRect.height - height - 24, y));
      slot.style.transform = `translate(${x}px, ${y}px)`;
      // Leader: from the anchor to the nearest corner of the card.
      const cornerX = anchor.x < x ? x : x + width;
      const cornerY = anchor.y < y ? y : y + height;
      paths += `<path d="M${anchor.x},${anchor.y} L${cornerX},${cornerY}" style="opacity:${opacity}"/><circle cx="${anchor.x}" cy="${anchor.y}" r="4" style="opacity:${opacity}"/>`;
    }
    // Labels on the drawing: a short leader out to the right, then the mono text. A phone has no room for them.
    for (const tag of tags) {
      const opacity = isNarrow() ? 0 : span(s, Number(tag.dataset.from), Number(tag.dataset.from) + 0.3) * (1 - span(s, Number(tag.dataset.to), Number(tag.dataset.to) + 0.3));
      tag.style.opacity = String(opacity);
      if (opacity <= 0.01) continue;
      const point = scene.anchor(tag.dataset.anchor as PoolAnchor);
      tag.style.transform = `translate(${point.x + 46}px, ${point.y - 9}px)`;
      paths += `<path class="tag-leader" d="M${point.x},${point.y} L${point.x + 40},${point.y}" style="opacity:${opacity}"/>`;
    }
    leaders.innerHTML = paths;
  }

  function frame(time: number) {
    const elapsed = Math.min(0.1, (time - lastTime) / 1000);
    lastTime = time;
    const target = scrollStage();
    // Follow the scroll with a time constant of 0.11 s: the same feel at 60 Hz and at 120 Hz.
    shown = reduced ? target : shown + (target - shown) * (1 - Math.exp(-elapsed / 0.11));
    if (Math.abs(target - shown) < 0.0005) shown = target;

    const { index, amount } = stageAmount(shown);
    const state = mixState(KEY_STATES[index], KEY_STATES[index + 1], amount);
    const view = mixView(VIEWS[index], VIEWS[index + 1], easeInOut(smoother(span(shown - index, 0, 0.75))));
    // Wide screens keep the flyer to the right of the caption column. A phone is tall and narrow, so the
    // camera stands further back to keep the whole span in the frame.
    const narrow = isNarrow();
    scene.setView(narrow ? { ...view, distance: view.distance * PHONE_DISTANCE } : view, narrow ? 0.5 : 0.67);
    scene.setState(state);
    scene.render(reduced ? 1.2 : time / 1000);
    updateCaption(index, shown - index);
    updateCards(shown);

    if (visible) requestAnimationFrame(frame);
  }

  watchVisibility(section, (isVisible) => {
    const wasVisible = visible;
    visible = isVisible && !document.hidden;
    if (visible && !wasVisible) {
      lastTime = performance.now();
      shown = scrollStage();
      requestAnimationFrame(frame);
    }
  });

  // Rails: a phase button goes to the first stage of its phase, a stage button to that stage.
  const goToStage = (stageIndex: number) => {
    const rect = section.getBoundingClientRect();
    const travel = rect.height - window.innerHeight;
    const top = window.scrollY + rect.top + ((stageIndex + 0.72) / STAGE_COUNT) * travel;
    window.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
  };
  phaseButtons.forEach((button, k) => button.addEventListener("click", () => goToStage(k === 0 ? 0 : copy.phases[k - 1].until)));
  stageButtons.forEach((button, k) => button.addEventListener("click", () => goToStage(k)));
}
