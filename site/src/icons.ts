// The WebWing mark. The line icons of earlier drafts were replaced by the presentation models (maquette/).

/**
 * The WebWing mark: one bay of a biplane seen from the front. Two tapered wings and the bracing wires
 * between them, which form a W: the web that holds the wing together. The amber node is where capital
 * enters. Drawn on a 48 x 28 grid; the favicon (public/favicon.svg) uses the same paths.
 */
export const MARK_WIDTH = 48;
export const MARK_HEIGHT = 28;
export const markPaths = `
  <path class="mark-wing" d="M1.5 5.2C3.6 3.7 5.5 3.6 7.5 3.6H40.5C42.5 3.6 44.4 3.7 46.5 5.2C44.4 6.7 42.5 6.8 40.5 6.8H7.5C5.5 6.8 3.6 6.7 1.5 5.2Z"/>
  <path class="mark-wing" d="M1.5 22.8C3.6 21.3 5.5 21.2 7.5 21.2H40.5C42.5 21.2 44.4 21.3 46.5 22.8C44.4 24.3 42.5 24.4 40.5 24.4H7.5C5.5 24.4 3.6 24.3 1.5 22.8Z"/>
  <path class="mark-wire" d="M8 6.6L16 21.4L24 6.6L32 21.4L40 6.6"/>
  <circle class="mark-capital" cx="24" cy="6.8" r="2.3"/>
`;

/** The mark at a given height. `muted` draws it in the pending grey without the amber node: a pool that holds no capital. */
export function mark(height = 18, muted = false) {
  const width = Math.round((height * MARK_WIDTH) / MARK_HEIGHT);
  return `<svg class="mark${muted ? " mark-muted" : ""}" width="${width}" height="${height}" viewBox="0 0 ${MARK_WIDTH} ${MARK_HEIGHT}" aria-hidden="true">${markPaths}</svg>`;
}
