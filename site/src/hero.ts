// The hero: the flyer on silk paper, drawn in real time. The frame draws itself from the centre, then a third
// of the fabric fills with capital. The outline stays dashed: the pool is proposed, not open.
import { easeOut, prefersReducedMotion, span, watchVisibility } from "./common";
import { silk } from "./theme";
import { EMPTY_STATE, WingScene } from "./wing/scene";

const DRAW_SECONDS = 2.4;
const FILL_SECONDS = 1.6;
const HERO_FILL = 0.34; // share of the fabric panels shown holding capital: an illustration of a pool part-way to target

export function startHero(section: HTMLElement) {
  const canvas = section.querySelector<HTMLCanvasElement>(".hero-canvas")!;
  const reduced = prefersReducedMotion();
  const scene = new WingScene(canvas, silk, { transparent: true, drafting: true });
  // Dimension labels: DOM text that follows the dimension lines drawn in the scene.
  const labelLayer = section.querySelector<HTMLElement>(".hero-dimensions")!;
  labelLayer.innerHTML = WingScene.DIMENSION_LABELS.map((label) => `<span>${label.text}</span>`).join("");
  const labels = [...labelLayer.children] as HTMLElement[];
  // ?t=6 holds the hero clock, for screenshots.
  const heldClock = new URLSearchParams(location.search).get("t");
  const start = performance.now();
  let visible = false;

  new ResizeObserver(() => scene.resize(canvas.clientWidth, canvas.clientHeight)).observe(canvas);

  function frame(time: number) {
    const seconds = heldClock !== null ? Number(heldClock) : reduced ? 60 : (time - start) / 1000;
    const draw = easeOut(span(seconds, 0.2, 0.2 + DRAW_SECONDS));
    const fill = HERO_FILL * easeOut(span(seconds, DRAW_SECONDS * 0.8, DRAW_SECONDS * 0.8 + FILL_SECONDS));
    scene.setState({ ...EMPTY_STATE, draw, fill, settled: 1 });

    const narrow = window.innerWidth <= 820;
    // Scale from the available drawing width, including tall tablets and landscape phones.
    const aspect = canvas.clientHeight / Math.max(1, canvas.clientWidth);
    const distance = narrow ? Math.max(17, 27.4 * aspect) : Math.max(25, 50 * aspect);
    // A slow drift, so the flyer reads as an object in space and not as a flat picture.
    const drift = reduced ? 0 : Math.sin(seconds * 0.12);
    scene.setView(
      { target: [0, 0, 0], distance, yaw: 30 + 5 * drift, pitch: 30 + 2 * Math.cos(seconds * 0.09), roll: 0, fov: 30 },
      narrow ? 0.48 : 0.71,
    );
    scene.render(seconds);
    WingScene.DIMENSION_LABELS.forEach((label, index) => {
      const point = scene.project(label.point);
      const x = Math.min(point.x, canvas.clientWidth - 52);
      labels[index].style.transform = `translate(${x}px, ${point.y}px) translate(-50%, -50%)`;
      labels[index].style.opacity = String(draw);
    });
    canvas.classList.add("is-ready");
    if (visible && !(reduced && seconds > DRAW_SECONDS + FILL_SECONDS)) requestAnimationFrame(frame);
  }

  watchVisibility(section, (isVisible) => {
    const wasVisible = visible;
    visible = isVisible;
    if (visible && !wasVisible) requestAnimationFrame(frame);
  });
}
