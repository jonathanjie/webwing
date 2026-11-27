// Hairlines that appear in order, shared by the flyer and the pool vessel.
import * as THREE from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";

export type Point3 = [number, number, number];
export type Segment = [Point3, Point3];

/**
 * Line segments that appear in order. Each segment has an order from 0 to 1; the shader hides segments
 * whose order is at or above `reveal.value`. Built on the fat-line material, so widths are in screen pixels.
 * Dashed lines mean "proposed" or "pending" (see DESIGN-LANGUAGE.md, "Status grammar").
 */
export function revealLines(segments: Segment[], orders: number[], color: string, width: number, opacity: number, dashed = false) {
  const positions: number[] = [];
  for (const [a, b] of segments) positions.push(...a, ...b);
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(positions);
  geometry.setAttribute("instanceOrder", new THREE.InstancedBufferAttribute(new Float32Array(orders), 1));

  const material = new LineMaterial({ color, linewidth: width, transparent: true, opacity, dashed, dashSize: 0.14, gapSize: 0.1, depthWrite: false });
  const reveal = { value: 1 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.reveal = reveal;
    shader.vertexShader = shader.vertexShader.replace("void main() {", "attribute float instanceOrder;\nvarying float vOrder;\nvoid main() {\n  vOrder = instanceOrder;");
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", "uniform float reveal;\nvarying float vOrder;\nvoid main() {\n  if (vOrder >= reveal) discard;");
  };
  material.customProgramCacheKey = () => `reveal-${dashed}`;
  const lines = new LineSegments2(geometry, material);
  if (dashed) lines.computeLineDistances();
  lines.renderOrder = 2;
  return { lines, material, reveal };
}

export const polylineSegments = (polyline: Point3[]): Segment[] => polyline.slice(0, -1).map((p, k) => [p, polyline[k + 1]] as Segment);

/** A horizontal circle at height y, as a closed polyline. */
export function circle(radius: number, y: number, steps = 72, center: [number, number] = [0, 0]): Point3[] {
  const points: Point3[] = [];
  for (let k = 0; k <= steps; k++) {
    const angle = (k / steps) * Math.PI * 2;
    points.push([center[0] + radius * Math.cos(angle), y, center[1] + radius * Math.sin(angle)]);
  }
  return points;
}

/** A point along a polyline, `amount` from 0 to 1 by index. Paths are sampled evenly enough for this. */
export function pointAlong(path: THREE.Vector3[], amount: number): THREE.Vector3 {
  const scaled = amount * (path.length - 1);
  const index = Math.min(path.length - 2, Math.floor(scaled));
  return path[index].clone().lerp(path[index + 1], scaled - index);
}

/** Places a camera on a sphere around the view target and shifts the projection so the target sits at focusX. */
export function placeCamera(
  camera: THREE.PerspectiveCamera,
  view: { target: [number, number, number]; distance: number; yaw: number; pitch: number; roll: number; fov: number },
  width: number,
  height: number,
  focusX: number,
) {
  const { target, distance, yaw, pitch, roll, fov } = view;
  const yawRad = THREE.MathUtils.degToRad(yaw);
  const pitchRad = THREE.MathUtils.degToRad(pitch);
  const rollRad = THREE.MathUtils.degToRad(roll);
  camera.fov = fov;
  camera.aspect = width / height;
  camera.position.set(
    target[0] + distance * Math.sin(yawRad) * Math.cos(pitchRad),
    target[1] + distance * Math.sin(pitchRad),
    target[2] + distance * Math.cos(yawRad) * Math.cos(pitchRad),
  );
  camera.up.set(Math.sin(rollRad), Math.cos(rollRad), 0);
  camera.lookAt(target[0], target[1], target[2]);
  camera.setViewOffset(width, height, (0.5 - focusX) * width, 0, width, height);
  camera.updateProjectionMatrix();
}

/** Pixel ratio for a canvas: at most 1.5 device pixels per CSS pixel and at most 4 million drawn pixels. */
export function canvasPixelRatio(width: number, height: number) {
  return Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(4_000_000 / (width * height)));
}
