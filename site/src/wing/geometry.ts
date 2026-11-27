// The WebWing flyer: an early biplane drawn as an engineering plate. One pool is one flyer.
//
//   Fabric panels between the ribs  = capital. They fill from the centre outward as subscriptions arrive.
//   Struts and bracing wires        = the documented claims that join the parties. The wires are the "web":
//                                     take one away and the structure is no longer safe.
//   The launch rail below            = the asset (the bond). The pool flies only once it is bought.
//   Holdings at the strut tops       = investor positions. Cash runs to them along the wires.
//   Month six                        = landing. Lower-wing holdings leave; upper-wing holdings fly on.
//
// Scene units, y up, z forward (towards the viewer at yaw 0), x along the span. Wright-style proportions:
// span 12, chord 2, gap 1.8 between the wings.

export type Point3 = [number, number, number];

export type Cell = {
  polygon: Point3[];
  center: Point3;
  /** Rank from the centre outward, 0..1. Panels fill with capital in this order. */
  order: number;
  /** True for the lower wing: the holdings redeemed at month six in the story. */
  exits: boolean;
};

export type Holding = { point: Point3; exits: boolean; cashPath: Point3[] };

export type FlyerGeometry = {
  /** Closed outlines of the wings, the elevator and the rudders. */
  outlines: Point3[][];
  /** The four wing spars (leading and trailing edge of each wing), drawn heaviest. */
  spars: Point3[][];
  cells: Cell[];
  /** Ribs, struts and booms, each segment once. */
  frame: [Point3, Point3][];
  /** The bracing wires between the wings. */
  wires: [Point3, Point3][];
  /** Fine ribs: drawn faintly, for texture only. */
  fineRibs: [Point3, Point3][];
  /** Where struts meet spars: drawn as ring nodes. */
  joints: Point3[];
  holdings: Holding[];
  /** The centre of the flyer, between the wings: where capital enters. */
  center: Point3;
  /** The launch rail: where the asset sits. */
  rail: Point3;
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
  const cells: Cell[] = [];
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

    // Fabric panels: one per rib bay, split at mid-chord so the fill reads as a lattice of panels.
    for (let k = 0; k < 2 * BAYS; k++) {
      const x0 = ribStations[k];
      const x1 = ribStations[k + 1];
      for (const [f0, f1] of [
        [0, 0.5],
        [0.5, 1],
      ]) {
        const polygon: Point3[] = [];
        for (let s = 0; s <= 4; s++) polygon.push(wingPoint(upper, x0, f0 + ((f1 - f0) * s) / 4));
        for (let s = 4; s >= 0; s--) polygon.push(wingPoint(upper, x1, f0 + ((f1 - f0) * s) / 4));
        const center = wingPoint(upper, (x0 + x1) / 2, (f0 + f1) / 2);
        cells.push({ polygon, center, order: Math.abs(center[0]) / HALF_SPAN + (upper ? 0 : 0.01) + f0 * 0.02, exits: !upper });
      }
    }
  }
  // Rank the fill order, so that a target that is half reached fills exactly half of the panels.
  [...cells].sort((a, b) => a.order - b.order).forEach((cell, rank, all) => (cell.order = rank / (all.length - 1)));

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
    outlines.push(closedLoop([[-1.4, y, elevatorZ[1]], [1.4, y, elevatorZ[1]], [1.5, y, elevatorZ[0]], [-1.5, y, elevatorZ[0]]]));
  }
  for (const x of [-0.45, 0.45]) {
    outlines.push(closedLoop([[x, -0.75, -3.0], [x, 0.75, -3.0], [x, 0.75, -3.6], [x, -0.75, -3.6]]));
  }
  for (const x of [-0.5, 0.5]) {
    for (const upper of [true, false]) {
      frame.push([wingPoint(upper, x, 0.06), [x * 1.5, upper ? 0.32 : -0.32, elevatorZ[0]]]);
      frame.push([wingPoint(upper, x, 0.9), [x * 0.9, upper ? 0.75 : -0.75, -3.0]]);
    }
  }

  // Holdings sit at the outer strut tops (upper wing) and strut feet (lower wing), on the leading edge.
  const center: Point3 = [0, 0, 0.6];
  const holdings: Holding[] = [];
  for (const x of stations.filter((station) => Math.abs(station) > 1)) {
    for (const upper of [true, false]) {
      const end = wingPoint(upper, x, 0.06);
      const cashPath: Point3[] = [center];
      // Along the nearest strut to its wing, then out along the spar.
      cashPath.push(wingPoint(upper, Math.sign(x) * 0.6, 0.06));
      for (let k = 1; k <= 16; k++) cashPath.push(wingPoint(upper, Math.sign(x) * 0.6 + ((x - Math.sign(x) * 0.6) * k) / 16, 0.06));
      holdings.push({ point: end, exits: !upper, cashPath });
    }
  }

  return { outlines, spars, cells, frame, wires, fineRibs, joints, holdings, center, rail: [0, -2.6, 1.6] };
}
