// The state and camera types shared by every scene on the page: the flyer in the hero and the pool vessel
// in the story. A scene draws a SceneState; the page decides which state to show.

export type SceneState = {
  /** 0..1: the drawing appears. */
  draw: number;
  /** 0..1: share of the target that holds capital. */
  fill: number;
  /** 0 = capital held in escrow (hatched), 1 = capital invested (solid). */
  settled: number;
  /** 0 = proposed (dashed), 1 = target reached and closed (solid). */
  closed: number;
  /** 0..1: the link to the asset (the bond). */
  bond: number;
  /** 0..1: investor holdings shown. */
  units: number;
  /** 0..1: cash pulses running to the holdings. */
  pulses: number;
  /** 0..1: units redeemed at month six. */
  split: number;
};

export const EMPTY_STATE: SceneState = { draw: 0, fill: 0, settled: 0, closed: 0, bond: 0, units: 0, pulses: 0, split: 0 };

export function mixState(from: SceneState, to: SceneState, amount: number): SceneState {
  const result = { ...from };
  for (const key of Object.keys(from) as (keyof SceneState)[]) result[key] = from[key] + (to[key] - from[key]) * amount;
  return result;
}

/** Where the camera stands: around a target, in degrees. Yaw 0 looks from the front (+z). */
export type View = { target: [number, number, number]; distance: number; yaw: number; pitch: number; roll: number; fov: number };

export function mixView(from: View, to: View, amount: number): View {
  const mix = (a: number, b: number) => a + (b - a) * amount;
  return {
    target: [mix(from.target[0], to.target[0]), mix(from.target[1], to.target[1]), mix(from.target[2], to.target[2])],
    distance: mix(from.distance, to.distance),
    yaw: mix(from.yaw, to.yaw),
    pitch: mix(from.pitch, to.pitch),
    roll: mix(from.roll, to.roll),
    fov: mix(from.fov, to.fov),
  };
}
