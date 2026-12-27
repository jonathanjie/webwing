// Line artwork and interface icons shared by the four public surfaces.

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

export const menuGlyph = `<button class="menu-toggle" aria-label="Open navigation" aria-controls="primary-nav" aria-expanded="false" type="button"><span></span><span></span></button>`;

const glyphs = {
  info: '<circle cx="12" cy="12" r="9.2"/><path d="M12 16v-5M12 7.5v.2"/>',
  wallet: '<path d="M20 7H5a2 2 0 0 1 0-4h12v4M3 5v13a2 2 0 0 0 2 2h15V7M20 11h-4a2.5 2.5 0 1 0 0 5h4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
  file: '<path d="M5 3h9l5 5v13H5zM14 3v5h5M9 12h6m-6 4h4"/>',
  Kite: '<path d="m13 2 8 6-5 13L4 11zM13 2l3 19M4 11l17-3M16 21q-4 3-7-1t-6-1"/>',
  Glider: '<path d="m3 4 18 7-9 3-3 6-6-16ZM3 4l9 10M9 20l1-7 11-2"/>',
  Flyer: '<path d="m3 16 6.5-6-6-5 2-1.5 9 3 4.8-4.1q1.5-1.3 2.6-.2t-.2 2.6l-4.1 4.8 3 9-1.5 2-5-6-6 6-1.2-3Z"/>',
  book: '<path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14"/>',
};
export function glyph(name: keyof typeof glyphs, size = 18) {
  return `<svg class="glyph" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${glyphs[name]}</svg>`;
}

/** An unobtrusive compass scale around the original wing drawing. */
export function instrument() {
  const scale = Array.from({ length: 120 }, (_, i) =>
    `<path d="M0 -235v${i % 10 === 0 ? 14 : i % 5 === 0 ? 9 : 4}" transform="rotate(${i * 3})"/>`).join("");
  return `<svg class="compass" viewBox="-260 -260 520 520" aria-hidden="true" fill="none" stroke="currentColor">
    <g opacity=".22" stroke-width=".85"><circle r="236"/><circle r="190" stroke-dasharray="3 7"/><path d="M-254 0H254M0-254V254" stroke-dasharray="6 6"/></g>
    <g opacity=".54">${scale}</g>
    <path d="m-4-247 4 10 4-10Z" fill="var(--capital-night)" stroke="none"/>
  </svg>`;
}

/** Front elevation for the guide masthead. It has no financial meaning. */
export function wingElevation() {
  const half = `
    <path d="M234 43 17 31Q8 31 4 35Q9 38 20 38L234 49M227 92 41 78Q31 78 28 81Q31 85 44 85L230 99"/>
    <g opacity=".68" stroke-width=".8">
      <path d="M27 35 226 46M50 82 225 96"/>
      <path d="m58 40 13 41m-9-41 13 41m81-36 7 42m-3-42 7 43m41-40 20 23m-12-23 15 18"/>
      <path d="m62 40 101 47m-88-6 81-36m11 43 41-40m-48-3 69 48" stroke-width=".7"/>
      <path d="m227 70-61-4-6 2 66 5"/>
    </g>
    <path d="m237 97-16 27m7-26-7 26 27-18m-27 18h29M218 119v11q0 3 3 3t3-3v-11q0-3-3-3t-3 3Z"/>
  `;
  return `<svg class="elevation" viewBox="0 0 500 148" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round">
    <g opacity=".42" stroke-width=".8">
      <path d="M1 74H499M250 0v148M24 18H476M24 132H476" stroke-dasharray="4 6"/>
      <path d="M20 18h8m-4-4v8m448-4h8m-4-4v8M20 132h8m-4-4v8m448-4h8m-4-4v8"/>
      <circle cx="250" cy="74" r="70"/><circle cx="250" cy="74" r="62" stroke-dasharray="2 6"/>
    </g>
    ${half}<g transform="translate(500) scale(-1 1)">${half}</g>
    <path d="M234 43h32m-32 6h32m-21-6V27q5-15 10 0v16m-19 16 5-10h18l5 10M227 75l4 21q2 10 19 10t19-10l4-21"/>
    <circle cx="250" cy="74" r="23"/><circle cx="250" cy="74" r="18" stroke-width=".9"/>
    <g transform="translate(250 74) rotate(56)" stroke="var(--capital-night)">
      <path d="M-3-4Q-8-43 0-56Q6-49 3-4M3 4Q8 43 0 56Q-6 49-3 4" fill="#16384d"/>
      <circle r="6" fill="#16384d"/><circle r="2" fill="var(--capital-night)"/>
    </g>
  </svg>`;
}
