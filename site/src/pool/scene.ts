// The pool vessel: the scroll story's explanation of how one pool works.
//
//   The glass cylinder   = the pool (one cohort in its legal vehicle).
//   One cube             = one 10,000 USDT unit. Thirty-five cubes fill the 350,000 USDT target.
//   Hatched cube         = held in escrow. Solid cube = invested.
//   The target ring      = 350,000 USDT; dashed until the cap is reached.
//   The box on the left  = the bond. The pipe joins it to the pool when the bond is bought.
//   Ring nodes on floor  = investor holdings.
//   Month six            = the pool redeems: cash (principal and return) runs from the bond, through the pool,
//                          to every holding, and all of the units lift out to redemption. The pool is closed-ended.
//
// The flyer (wing/) is the brand image; this vessel is the diagram. Both use the same hairline plate style.
import * as THREE from "three";
import { canvasPixelRatio, circle, placeCamera, pointAlong, polylineSegments, revealLines, type Point3, type Segment } from "../lines";
import type { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { EMPTY_STATE, type SceneState, type View } from "../scene-state";
import type { SceneTheme } from "../theme";

export type PoolAnchor = "root" | "bond" | "holding" | "target" | "redemption";

// ------------------------------------------------------------------------------------------------ layout

export const UNIT_COUNT = 35; // 35 units of 10,000 USDT = the 350,000 USDT target
const UNIT_SIZE = 0.5;
const UNIT_PITCH = 0.62; // centre-to-centre spacing of the units, across and up
const RADIUS = 1.75; // inside radius of the vessel
const HEIGHT = 3.5;
const UNITS_PER_LAYER = 7; // a centre unit and a ring of six
const LAYERS = UNIT_COUNT / UNITS_PER_LAYER; // five full layers
const LAYER_RING = 0.95; // radius of the ring of six units
const TARGET_Y = LAYERS * UNIT_PITCH + 0.06; // the target ring sits just above the top layer
const BOND: Point3 = [-3.7, 1.1, -0.4];
const BOND_SIZE: Point3 = [1.2, 0.8, 0.8];
const HOLDER_RADIUS = 3.1;
const HOLDER_COUNT = 12;
const REDEMPTION: Point3 = [4.6, 4.6, 0];

/** Unit positions, filled from the bottom layer up: a centre unit and a ring of six in each layer. */
function unitPositions(): Point3[] {
  const positions: Point3[] = [];
  for (let layer = 0; layer < LAYERS; layer++) {
    const y = UNIT_PITCH / 2 + layer * UNIT_PITCH;
    const layerPositions: Point3[] = [[0, y, 0]];
    for (let k = 0; k < UNITS_PER_LAYER - 1; k++) {
      const angle = (k / (UNITS_PER_LAYER - 1)) * Math.PI * 2;
      layerPositions.push([LAYER_RING * Math.cos(angle), y, LAYER_RING * Math.sin(angle)]);
    }
    // Back to front, so a new unit never lands behind one that is already there.
    layerPositions.sort((a, b) => a[2] - b[2] || a[0] - b[0]);
    positions.push(...layerPositions);
  }
  return positions;
}

function holderPoints(): Point3[] {
  const points: Point3[] = [];
  for (let k = 0; k < HOLDER_COUNT; k++) {
    const angle = Math.PI / 2 + (k / HOLDER_COUNT) * Math.PI * 2 + Math.PI / HOLDER_COUNT;
    points.push([HOLDER_RADIUS * Math.cos(angle), 0, HOLDER_RADIUS * Math.sin(angle)]);
  }
  return points;
}

// ------------------------------------------------------------------------------------------------ shaders

// Each unit is a cube with hairline edges. Escrow shows as diagonal hatching; invested capital as an even
// wash. Units drop in from above as subscriptions arrive and lift out to redemption at month six.
const unitVertexShader = /* glsl */ `
  attribute vec3 aBase;
  attribute float aIndex;
  uniform float uFill;
  uniform float uSplit;
  uniform float uCount;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vArrived;
  varying vec3 vNormal;
  void main() {
    // Arrival: this unit lands as the fill passes its index, falling from above the vessel.
    float arrived = clamp(uFill * uCount - aIndex, 0.0, 1.0);
    float fall = 1.0 - arrived;
    vec3 offset = vec3(0.0, 3.2 * fall * fall, 0.0);

    // Redemption: every unit leaves, one after another, up out of the vessel and across to the right.
    float order = aIndex / uCount;
    float leave = clamp(uSplit * 1.7 - order * 0.7, 0.0, 1.0);
    offset += vec3(4.4 * leave * leave, 3.8 * leave, 0.0);

    vUv = uv;
    vNormal = normal;
    vArrived = arrived;
    vAlpha = smoothstep(0.0, 0.25, arrived) * (1.0 - smoothstep(0.55, 1.0, leave));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position + aBase + offset, 1.0);
  }
`;

const unitFragmentShader = /* glsl */ `
  uniform vec3 uCapital;
  uniform vec3 uInk;
  uniform float uSettled;
  uniform float uPixelRatio;
  uniform float uWash;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vArrived;
  varying vec3 vNormal;
  void main() {
    if (vAlpha < 0.01) discard;
    float edgeDistance = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    float edge = 1.0 - smoothstep(0.0, fwidth(edgeDistance) * 1.6, edgeDistance);

    // Top faces are lit, sides are darker: the stack reads as solid blocks.
    float shade = 0.72 + 0.28 * max(vNormal.y, 0.0) - 0.08 * abs(vNormal.x);
    float hatch = step(0.55, fract((gl_FragCoord.x + gl_FragCoord.y) / (5.0 * uPixelRatio)));
    // A unit still falling is an outline only: it is not yet in the pool.
    float held = step(0.999, vArrived);
    float fill = held * uWash * mix(0.9 * hatch, 0.82, uSettled);

    vec3 color = mix(uCapital * shade, uInk, edge);
    float alpha = max(edge * 0.95, fill) * vAlpha;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;

// The glass: the side of the cylinder shows only at its silhouette, like a drawn glass vessel.
const glassVertexShader = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const glassFragmentShader = /* glsl */ `
  uniform vec3 uInk;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 4.0);
    gl_FragColor = vec4(uInk, (0.03 + 0.5 * rim) * uOpacity);
  }
`;

const nodeVertexShader = /* glsl */ `
  attribute float aExit;
  attribute float aFilled;
  uniform float uPixelRatio;
  uniform float uSize;
  uniform float uSplit;
  varying float vFilled;
  varying float vFade;
  void main() {
    vFilled = aFilled;
    vFade = 1.0 - aExit * uSplit * 0.75;
    gl_PointSize = uSize * uPixelRatio;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
// A ring node: a hairline circle on the ground colour, filled with amber when it holds capital.
const nodeFragmentShader = /* glsl */ `
  uniform vec3 uInk;
  uniform vec3 uCapital;
  uniform vec3 uGround;
  uniform float uOpacity;
  uniform float uSplit;
  varying float vFilled;
  varying float vFade;
  void main() {
    float radius = length(gl_PointCoord - 0.5) * 2.0;
    float pixel = fwidth(radius);
    float outer = 1.0 - smoothstep(1.0 - pixel * 1.5, 1.0, radius);
    float ring = outer * smoothstep(0.62 - pixel, 0.62, radius);
    vec3 inside = mix(uGround, uCapital, vFilled * vFade);
    float alpha = outer * uOpacity * vFade;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(mix(inside, uInk, ring), alpha);
  }
`;

const pulseVertexShader = /* glsl */ `
  attribute float aAlpha;
  uniform float uPixelRatio;
  uniform float uSize;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    gl_PointSize = uSize * uPixelRatio;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const pulseFragmentShader = /* glsl */ `
  uniform vec3 uCapital;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float radius = length(gl_PointCoord - 0.5) * 2.0;
    float dot = 1.0 - smoothstep(0.55, 1.0, radius);
    if (dot * vAlpha * uOpacity < 0.01) discard;
    gl_FragColor = vec4(uCapital, dot * vAlpha * uOpacity);
  }
`;

// ------------------------------------------------------------------------------------------------ scene

const PULSES_PER_PATH = 2;
const PULSE_SECONDS = 3.2;

export class PoolScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  private theme: SceneTheme;
  private state: SceneState = { ...EMPTY_STATE };
  private view: View = { target: [0, 1.5, 0], distance: 14, yaw: 0, pitch: 18, roll: 0, fov: 30 };
  private focusX = 0.5;
  private width = 1;
  private height = 1;
  private pixelRatio = 1;
  private lineMaterials: LineMaterial[] = [];
  private reveals: { reveal: { value: number }; source: (state: SceneState) => number }[] = [];
  private unitUniforms: Record<string, THREE.IUniform>;
  private glassUniforms: Record<string, THREE.IUniform>;
  private nodeUniforms: Record<string, THREE.IUniform>[] = [];
  private holderUniforms!: Record<string, THREE.IUniform>;
  private bondUniforms!: Record<string, THREE.IUniform>;
  private redemptionUniforms!: Record<string, THREE.IUniform>;
  private targetDashed!: LineMaterial;
  private targetSolid!: LineMaterial;
  private bondBox!: THREE.LineSegments;
  private pulsePositions!: THREE.BufferAttribute;
  private pulseAlphas!: THREE.BufferAttribute;
  private pulseUniforms!: Record<string, THREE.IUniform>;
  private pulsePaths: THREE.Vector3[][] = [];
  private holders = holderPoints();

  constructor(canvas: HTMLCanvasElement, theme: SceneTheme) {
    this.theme = theme;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setClearColor(theme.background, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.unitUniforms = this.buildUnits();
    this.glassUniforms = this.buildVessel();
    this.buildBond();
    this.buildHolders();
    this.buildPulses();
  }

  // -------------------------------------------------------------------------------------------- building

  private addLines(segments: Segment[], orders: number[], color: string, width: number, opacity: number, source: (state: SceneState) => number, dashed = false) {
    const built = revealLines(segments, orders, color, width, opacity * this.theme.lineStrength, dashed);
    this.scene.add(built.lines);
    this.lineMaterials.push(built.material);
    this.reveals.push({ reveal: built.reveal, source });
    return built.material;
  }

  private buildUnits() {
    const positions = unitPositions();
    const box = new THREE.BoxGeometry(UNIT_SIZE, UNIT_SIZE, UNIT_SIZE);
    const geometry = new THREE.InstancedBufferGeometry().copy(box as unknown as THREE.InstancedBufferGeometry);
    geometry.instanceCount = positions.length;
    geometry.setAttribute("aBase", new THREE.InstancedBufferAttribute(new Float32Array(positions.flat()), 3));
    geometry.setAttribute("aIndex", new THREE.InstancedBufferAttribute(new Float32Array(positions.map((_, k) => k)), 1));
    const uniforms = {
      uCapital: { value: new THREE.Color(this.theme.capitalWash) },
      uInk: { value: new THREE.Color(this.theme.capital) },
      uFill: { value: 0 },
      uSettled: { value: 0 },
      uSplit: { value: 0 },
      uCount: { value: UNIT_COUNT },
      uPixelRatio: { value: 1 },
      uWash: { value: Math.min(1, this.theme.washStrength * 1.45) },
    };
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader: unitVertexShader, fragmentShader: unitFragmentShader, transparent: true });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    this.scene.add(mesh);
    return uniforms;
  }

  private buildVessel() {
    const theme = this.theme;
    // Rings: bottom and rim strong, one faint graduation per layer of units.
    const rimSegments = [...polylineSegments(circle(RADIUS, 0)), ...polylineSegments(circle(RADIUS, HEIGHT))];
    this.addLines(rimSegments, rimSegments.map((s) => s[0][1] / HEIGHT), theme.ink, 1.4, 0.95, (s) => s.draw);
    const graduations: Segment[] = [];
    for (let layer = 1; layer < LAYERS; layer++) graduations.push(...polylineSegments(circle(RADIUS, layer * UNIT_PITCH)));
    this.addLines(graduations, graduations.map((s) => s[0][1] / HEIGHT), theme.fine, 0.6, 0.6, (s) => s.draw);
    // Faint generator lines down the wall, so the glass reads as a cylinder from any angle.
    const generators: Segment[] = [];
    for (let k = 0; k < 24; k++) {
      const angle = (k / 24) * Math.PI * 2;
      generators.push([[RADIUS * Math.cos(angle), 0, RADIUS * Math.sin(angle)], [RADIUS * Math.cos(angle), HEIGHT, RADIUS * Math.sin(angle)]]);
    }
    this.addLines(generators, generators.map(() => 0.4), theme.fine, 0.5, 0.35, (s) => s.draw);

    // The target ring: dashed while the target is open, solid once it is reached.
    const target = polylineSegments(circle(RADIUS + 0.02, TARGET_Y, 96));
    const targetOrders = target.map(() => 0.5);
    this.targetSolid = this.addLines(target, targetOrders, theme.capital, 1.6, 1, (s) => s.draw);
    this.targetDashed = this.addLines(target, targetOrders, theme.capital, 1.4, 1, (s) => s.draw, true);

    const glass = new THREE.CylinderGeometry(RADIUS, RADIUS, HEIGHT, 72, 1, true);
    glass.translate(0, HEIGHT / 2, 0);
    const uniforms = { uInk: { value: new THREE.Color(theme.ink) }, uOpacity: { value: 0 } };
    const mesh = new THREE.Mesh(glass, new THREE.ShaderMaterial({ uniforms, vertexShader: glassVertexShader, fragmentShader: glassFragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    mesh.renderOrder = 3;
    this.scene.add(mesh);
    return uniforms;
  }

  private addNodes(points: Point3[], size: number, filled: number[], exits: number[]) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
    geometry.setAttribute("aFilled", new THREE.Float32BufferAttribute(filled, 1));
    geometry.setAttribute("aExit", new THREE.Float32BufferAttribute(exits, 1));
    const uniforms = {
      uInk: { value: new THREE.Color(this.theme.ink) },
      uCapital: { value: new THREE.Color(this.theme.capital) },
      uGround: { value: new THREE.Color(this.theme.background) },
      uPixelRatio: { value: 1 },
      uSize: { value: size },
      uSplit: { value: 0 },
      uOpacity: { value: 0 },
    };
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader: nodeVertexShader, fragmentShader: nodeFragmentShader, transparent: true, depthWrite: false });
    const nodes = new THREE.Points(geometry, material);
    nodes.renderOrder = 4;
    this.scene.add(nodes);
    this.nodeUniforms.push(uniforms);
    return uniforms;
  }

  private buildBond() {
    // The bond: a box drawn in hairlines, and a pipe from its face to the vessel wall.
    const box = new THREE.EdgesGeometry(new THREE.BoxGeometry(...BOND_SIZE));
    this.bondBox = new THREE.LineSegments(box, new THREE.LineBasicMaterial({ color: this.theme.ink, transparent: true, opacity: 0 }));
    this.bondBox.position.set(...BOND);
    this.scene.add(this.bondBox);
    this.bondUniforms = this.addNodes([[BOND[0], BOND[1] + BOND_SIZE[1] / 2, BOND[2]]], 13, [1], [0]);

    const pipe: Point3[] = [];
    const start = BOND[0] + BOND_SIZE[0] / 2;
    for (let k = 0; k <= 20; k++) pipe.push([start + ((-RADIUS - start) * k) / 20, BOND[1], BOND[2] * (1 - k / 20)]);
    const segments = polylineSegments(pipe);
    this.addLines(segments, segments.map((_, k) => k / segments.length), this.theme.capital, 1.8, 1, (s) => s.bond);
  }

  private buildHolders() {
    const floor = polylineSegments(circle(HOLDER_RADIUS, 0, 96));
    this.addLines(floor, floor.map(() => 0), this.theme.fine, 0.8, 0.7, (s) => (s.units > 0.01 ? 1 : 0), true);
    this.holderUniforms = this.addNodes(this.holders, 12, this.holders.map(() => 1), this.holders.map(() => 0));
    this.redemptionUniforms = this.addNodes([REDEMPTION], 15, [0], [0]);
    // Spokes from the vessel to each holding: the claim each holder has on the pool.
    const spokes: Segment[] = this.holders.map((p) => [[p[0] * (RADIUS / HOLDER_RADIUS), 0, p[2] * (RADIUS / HOLDER_RADIUS)], p]);
    this.addLines(spokes, spokes.map(() => 0), this.theme.vein, 0.8, 0.8, (s) => (s.units > 0.5 ? 1 : 0));
  }

  private buildPulses() {
    // At redemption, cash runs from the bond, through the pipe into the pool, down to the floor and out to each holding.
    const entry: Point3 = [-RADIUS, BOND[1], 0];
    for (const holder of this.holders) {
      const path: Point3[] = [];
      const start = BOND[0] + BOND_SIZE[0] / 2;
      for (let k = 0; k <= 6; k++) path.push([start + ((entry[0] - start) * k) / 6, BOND[1], BOND[2] * (1 - k / 6)]);
      for (let k = 1; k <= 4; k++) path.push([entry[0] * (1 - k / 4), BOND[1] * (1 - k / 4), 0]);
      for (let k = 1; k <= 6; k++) path.push([(holder[0] * k) / 6, 0, (holder[2] * k) / 6]);
      this.pulsePaths.push(path.map((p) => new THREE.Vector3(...p)));
    }
    const count = this.pulsePaths.length * PULSES_PER_PATH;
    const geometry = new THREE.BufferGeometry();
    this.pulsePositions = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.pulseAlphas = new THREE.BufferAttribute(new Float32Array(count), 1);
    geometry.setAttribute("position", this.pulsePositions);
    geometry.setAttribute("aAlpha", this.pulseAlphas);
    this.pulseUniforms = { uCapital: { value: new THREE.Color(this.theme.capital) }, uOpacity: { value: 0 }, uPixelRatio: { value: 1 }, uSize: { value: 6 } };
    const pulses = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms: this.pulseUniforms, vertexShader: pulseVertexShader, fragmentShader: pulseFragmentShader, transparent: true, depthWrite: false }));
    pulses.renderOrder = 5;
    pulses.frustumCulled = false;
    this.scene.add(pulses);
  }

  private placePulses(seconds: number) {
    let index = 0;
    this.pulsePaths.forEach((path, pathIndex) => {
      for (let k = 0; k < PULSES_PER_PATH; k++) {
        const along = (seconds / PULSE_SECONDS + k / PULSES_PER_PATH + pathIndex / this.pulsePaths.length) % 1;
        const position = pointAlong(path, along);
        this.pulsePositions.setXYZ(index, position.x, position.y, position.z);
        this.pulseAlphas.setX(index, Math.min(1, along / 0.06, (1 - along) / 0.06));
        index++;
      }
    });
    this.pulsePositions.needsUpdate = true;
    this.pulseAlphas.needsUpdate = true;
  }

  // -------------------------------------------------------------------------------------------- public

  setState(state: SceneState) {
    this.state = state;
  }

  setView(view: View, focusX = 0.5) {
    this.view = view;
    this.focusX = focusX;
  }

  resize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.pixelRatio = canvasPixelRatio(this.width, this.height);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    for (const material of this.lineMaterials) material.resolution.set(this.width * this.pixelRatio, this.height * this.pixelRatio);
    this.unitUniforms.uPixelRatio.value = this.pixelRatio;
    for (const uniforms of this.nodeUniforms) uniforms.uPixelRatio.value = this.pixelRatio;
    this.pulseUniforms.uPixelRatio.value = this.pixelRatio;
  }

  /** Screen position of an anchor in CSS pixels, relative to the canvas. */
  anchor(name: PoolAnchor): { x: number; y: number } {
    const points: Record<PoolAnchor, Point3> = {
      root: [0, HEIGHT / 2, 0],
      bond: [BOND[0], BOND[1] + BOND_SIZE[1] / 2, BOND[2]],
      holding: this.holders.find((p) => p[2] > 0) ?? this.holders[0],
      target: [RADIUS * Math.cos(-0.35), TARGET_Y, RADIUS * Math.sin(-0.35)],
      redemption: REDEMPTION,
    };
    const projected = new THREE.Vector3(...points[name]).project(this.camera);
    return { x: ((projected.x + 1) / 2) * this.width, y: ((1 - projected.y) / 2) * this.height };
  }

  render(seconds: number) {
    const state = this.state;
    for (const { reveal, source } of this.reveals) reveal.value = source(state);
    this.unitUniforms.uFill.value = state.fill;
    this.unitUniforms.uSettled.value = state.settled;
    this.unitUniforms.uSplit.value = state.split;
    this.glassUniforms.uOpacity.value = state.draw;
    this.targetSolid.opacity = state.closed * state.draw;
    this.targetDashed.opacity = (1 - state.closed) * state.draw;
    // The bond appears when the pool buys it (stage 04), not before.
    const bondShown = Math.min(1, state.bond * 4);
    (this.bondBox.material as THREE.LineBasicMaterial).opacity = bondShown * 0.9;
    this.bondUniforms.uOpacity.value = bondShown;
    this.holderUniforms.uOpacity.value = state.units;
    this.redemptionUniforms.uOpacity.value = Math.min(1, state.split * 2);
    for (const uniforms of this.nodeUniforms) uniforms.uSplit.value = state.split;
    this.pulseUniforms.uOpacity.value = state.pulses;
    if (state.pulses > 0.001) this.placePulses(seconds);

    placeCamera(this.camera, this.view, this.width, this.height, this.focusX);
    this.renderer.render(this.scene, this.camera);
  }
}
