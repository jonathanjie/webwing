import { drawWing } from "./wing/render";

/** The hero draws immediately, pauses offscreen and rests after a single camera movement. */
export function startHero(section: HTMLElement) {
  const svg = section.querySelector<SVGSVGElement>(".wing-drawing")!;
  const draw = drawWing(svg);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const duration = 4100;
  const heldClock = new URLSearchParams(location.search).get("t");
  let elapsed = heldClock === null ? 0 : Math.min(duration, Math.max(0, Number(heldClock) || 0) * 1000);
  let last: number | undefined;
  let id = 0;
  let visible = false;

  function paint() {
    draw(motion.matches ? 1 : elapsed / duration);
    svg.classList.toggle("is-still", motion.matches || elapsed >= duration);
  }

  function frame(now: number) {
    if (last === undefined || now - last >= 1000 / 30) {
      if (last !== undefined) elapsed = Math.min(duration, elapsed + now - last);
      last = now;
      paint();
    }
    if (elapsed < duration) id = requestAnimationFrame(frame);
  }

  function sync() {
    cancelAnimationFrame(id);
    last = undefined;
    if (motion.matches) elapsed = duration;
    paint();
    if (visible && !document.hidden && heldClock === null && elapsed < duration) id = requestAnimationFrame(frame);
  }
  sync();
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(section);
  motion.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
}
