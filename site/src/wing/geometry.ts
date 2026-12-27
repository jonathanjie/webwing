// The WebWing biplane. Distances are in metres. X follows the span, Y is vertical,
// and Z points to the front. The same geometry serves every camera position.

export type Point3 = [number, number, number];

export type FlyerGeometry = {
  /** Closed outlines of the wings, the elevator and the rudders. */
  outlines: Point3[][];
  /** The four wing spars (leading and trailing edge of each wing), drawn heaviest. */
  spars: Point3[][];
  /** The fabric over the central bays, one panel per wing. */
  fabric: Point3[][];
  /** Ribs, struts and booms, each segment once. */
  frame: [Point3, Point3][];
  /** The bracing wires between the wings. */
  wires: [Point3, Point3][];
  /** Fine ribs: drawn faintly, for texture only. */
  fineRibs: [Point3, Point3][];
  /** Where struts meet spars: drawn as ring nodes. */
  joints: Point3[];
};

export const HALF_SPAN = 6;
export const CHORD = 2;
export const GAP = 1.8;
/** How far each rounded wing tip bows out past the last rib. */
export const TIP_BOW = 0.18;
const CAMBER = 0.09; // the rise of the fabric at mid-chord
const BAYS = 10; // panels along each half-span
const STRUTS = [0.6, 1.8, 3.0, 4.2, 5.4]; // strut stations on each side, from the centre

/** A point on a wing: x along the span, chord fraction f (0 = leading edge, 1 = trailing edge). */
function wingPoint(upper: boolean, x: number, fraction: number): Point3 {
  const y = (upper ? GAP / 2 : -GAP / 2) + CAMBER * Math.sin(Math.PI * fraction) - 0.004 * x * x;
  const z = CHORD / 2 - CHORD * fraction;
  return [x, y, z];
}

function closedLoop(points: Point3[]): Point3[] {
  return [...points, points[0]];
}

export function buildFlyer(): FlyerGeometry {
  const outlines: Point3[][] = [];
  const spars: Point3[][] = [];
  const fabric: Point3[][] = [];
  const frame: [Point3, Point3][] = [];
  const wires: [Point3, Point3][] = [];
  const fineRibs: [Point3, Point3][] = [];
  const joints: Point3[] = [];

  const chordSamples = 8;
  const ribStations: number[] = [];
  for (let k = 0; k <= 2 * BAYS; k++) ribStations.push(-HALF_SPAN + (k * 2 * HALF_SPAN) / (2 * BAYS));

  for (const upper of [true, false]) {
    // Outline: leading edge out to the right tip, round the tip, trailing edge back, round the left tip.
    const loop: Point3[] = [];
    for (let k = 0; k <= 24; k++) loop.push(wingPoint(upper, -HALF_SPAN + (k / 24) * 2 * HALF_SPAN, 0));
    for (let k = 1; k < chordSamples; k++) {
      const p = wingPoint(upper, HALF_SPAN, k / chordSamples);
      // Rounded tips: the wing end bows outward a little.
      p[0] += TIP_BOW * Math.sin((Math.PI * k) / chordSamples);
      loop.push(p);
    }
    for (let k = 24; k >= 0; k--) loop.push(wingPoint(upper, -HALF_SPAN + (k / 24) * 2 * HALF_SPAN, 1));
    for (let k = chordSamples - 1; k > 0; k--) {
      const p = wingPoint(upper, -HALF_SPAN, k / chordSamples);
      p[0] -= TIP_BOW * Math.sin((Math.PI * k) / chordSamples);
      loop.push(p);
    }
    outlines.push(closedLoop(loop));

    // Spars, a little inside each edge.
    for (const fraction of [0.06, 0.9]) {
      const spar: Point3[] = [];
      for (let k = 0; k <= 24; k++) spar.push(wingPoint(upper, -HALF_SPAN + (k / 24) * 2 * HALF_SPAN, fraction));
      spars.push(spar);
    }

    // Ribs: each a cambered line across the chord.
    for (const x of ribStations) {
      for (let k = 0; k < chordSamples; k++) frame.push([wingPoint(upper, x, k / chordSamples), wingPoint(upper, x, (k + 1) / chordSamples)]);
    }
    // Fine ribs between the main ribs, for the look of fabric over a light frame.
    for (let k = 0; k < 2 * BAYS; k++) {
      const x = (ribStations[k] + ribStations[k + 1]) / 2;
      for (let s = 0; s < chordSamples; s++) fineRibs.push([wingPoint(upper, x, s / chordSamples), wingPoint(upper, x, (s + 1) / chordSamples)]);
    }

    const panel: Point3[] = [];
    for (let s = 0; s <= chordSamples; s++) panel.push(wingPoint(upper, -STRUTS[1], s / chordSamples));
    for (let s = chordSamples; s >= 0; s--) panel.push(wingPoint(upper, STRUTS[1], s / chordSamples));
    fabric.push(closedLoop(panel));
  }

  // Struts and the bracing web: at each strut station, front and rear struts join the wings; in each bay
  // between neighbouring struts, two wires cross in the front plane and two in the rear plane.
  const stations = [...STRUTS.map((x) => -x).reverse(), ...STRUTS];
  for (const fraction of [0.06, 0.9]) {
    for (const x of stations) {
      const top = wingPoint(true, x, fraction);
      const bottom = wingPoint(false, x, fraction);
      frame.push([top, bottom]);
      joints.push(top, bottom);
    }
    for (let k = 0; k < stations.length - 1; k++) {
      const a = stations[k];
      const b = stations[k + 1];
      wires.push([wingPoint(true, a, fraction), wingPoint(false, b, fraction)]);
      wires.push([wingPoint(false, a, fraction), wingPoint(true, b, fraction)]);
    }
  }

  // Forward elevator: two small surfaces on booms ahead of the wings. Twin rudders behind.
  const elevatorZ = [3.6, 4.5];
  for (const y of [0.32, -0.32]) {
    for (let k = -3; k <= 3; k++) {
      fineRibs.push([[k * .35, y, elevatorZ[1]], [k * .375, y, elevatorZ[0]]]);
    }
    outlines.push(closedLoop([[-1.4, y, elevatorZ[1]], [1.4, y, elevatorZ[1]], [1.5, y, elevatorZ[0]], [-1.5, y, elevatorZ[0]]]));
  }
  for (const x of [-0.375, 0.375]) {
    frame.push([[x * 3, -.32, elevatorZ[0]], [x * 3, .32, elevatorZ[0]]]);
    frame.push([[x * 2.8, -.32, elevatorZ[1]], [x * 2.8, .32, elevatorZ[1]]]);
  }
  for (const x of [-0.45, 0.45]) {
    for (let y = -.5; y <= .5; y += .25) fineRibs.push([[x, y, -3], [x, y, -3.6]]);
    outlines.push(closedLoop([[x, -0.75, -3.0], [x, 0.75, -3.0], [x, 0.75, -3.6], [x, -0.75, -3.6]]));
  }
  for (const x of [-0.5, 0.5]) {
    for (const upper of [true, false]) {
      frame.push([wingPoint(upper, x, 0.06), [x * 1.5, upper ? 0.32 : -0.32, elevatorZ[0]]]);
      frame.push([wingPoint(upper, x, 0.9), [x * 0.9, upper ? 0.75 : -0.75, -3.0]]);
    }
  }

  return { outlines, spars, fabric, frame, wires, fineRibs, joints };
}
