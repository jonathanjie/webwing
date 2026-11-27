// Small helpers shared by the hero and the scroll story.

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/** 0 before `start`, 1 after `end`, linear between. */
export const span = (value: number, start: number, end: number) => clamp01((value - start) / (end - start));
export const easeInOut = (value: number) => (value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2);
export const easeOut = (value: number) => 1 - Math.pow(1 - value, 3);
/** An ease with no sudden start or stop of speed: for camera moves. */
export const smoother = (value: number) => value * value * value * (value * (value * 6 - 15) + 10);

export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Calls `onChange(true)` while the element is on screen, so a scene can stop drawing when it is not. */
export function watchVisibility(element: Element, onChange: (visible: boolean) => void) {
  // The window is taken two pixels smaller at top and bottom, so that the hero and the story never draw at the same time.
  new IntersectionObserver((entries) => onChange(entries[entries.length - 1].isIntersecting), { rootMargin: "-2px 0px -2px 0px" }).observe(element);
  // A hidden tab stops drawing; when it comes back, the observer state is re-read.
  document.addEventListener("visibilitychange", () => {
    const rect = element.getBoundingClientRect();
    onChange(!document.hidden && rect.bottom > 2 && rect.top < window.innerHeight - 2);
  });
}
