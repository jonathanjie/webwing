// The flyer drawn in real time. One WingScene owns one canvas; the hero and the scroll story each make one.
// The scene shows a WingState: how much of the frame is drawn, how much capital the fabric holds, whether that
// capital is still in escrow, and so on. Callers set the state; the scene only draws it.
import * as THREE from "three";
import type { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { canvasPixelRatio, placeCamera, pointAlong, polylineSegments, revealLines } from "../lines";
import { EMPTY_STATE, mixState, type SceneState, type View } from "../scene-state";
import type { SceneTheme } from "../theme";
import { buildFlyer, CHORD, GAP, HALF_SPAN, TIP_BOW, type FlyerGeometry, type Point3 } from "./geometry";

export type WingState = SceneState;
export { EMPTY_STATE, mixState };
export type { View };

export type Anchor = "root" | "bond" | "holding" | "continuing";

// One flyer for the whole page: the frame is the same in the hero and in the story.
let sharedFlyer: FlyerGeometry | null = null;
function flyerGeometry() {
  sharedFlyer ??= buildFlyer();
  return sharedFlyer;
}

const vector = (p: Point3, lift = 0) => new THREE.Vector3(p[0], p[1] + lift, p[2]);

/** Order of a point for the draw-on: its distance from the centre along the span. */
const drawOrder = (p: Point3) => Math.min(1, (Math.abs(p[0]) + 0.08 * Math.abs(p[2])) / (HALF_SPAN * 1.04));

// ------------------------------------------------------------------------------------------------ shaders

const cellVertexShader = /* glsl */ `
  attribute float aOrder;
  attribute float aExit;
  attribute float aRim;
  varying float vOrder;
  varying float vExit;
  varying float vRim;
  void main() {
    vOrder = aOrder;
    vExit = aExit;
    vRim = aRim;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Capital fills a fabric panel with a wash that deepens slightly towards its ribs.
// Escrow (settled = 0) is drawn hatched: hatching always means "held, not yet invested".
const cellFragmentShader = /* glsl */ `
  uniform vec3 uCapital;
  uniform vec3 uMembrane;
  uniform float uDraw;
  uniform float uFill;
  uniform float uSettled;
  uniform float uSplit;
  uniform float uPixelRatio;
  uniform float uWash;
  varying float vOrder;
  varying float vExit;
  varying float vRim;
  void main() {
    float drawn = clamp((uDraw * 1.12 - vOrder) / 0.12, 0.0, 1.0);
    float held = clamp((uFill * 1.04 - vOrder) / 0.04, 0.0, 1.0);
    held *= 1.0 - vExit * uSplit;

    float hatch = step(0.62, fract((gl_FragCoord.x + gl_FragCoord.y) / (6.0 * uPixelRatio)));
    float rim = pow(vRim, 3.0);
    float wash = 0.72 * (0.62 + 0.38 * rim);
    float capital = held * uWash * mix(0.95 * hatch, wash, uSettled);

    float membrane = drawn * 0.05;
    float alpha = capital + membrane * (1.0 - capital);
    vec3 color = mix(uMembrane, uCapital, capital / max(alpha, 0.0001));
    gl_FragColor = vec4(color, alpha);
  }
`;

const nodeVertexShader = /* glsl */ `
  attribute float aOrder;
  attribute float aSize;
  attribute float aFilled;
  attribute float aExit;
  uniform float uPixelRatio;
  uniform float uReveal;
  uniform float uSplit;
  varying float vVisible;
  varying float vFilled;
  void main() {
    vVisible = clamp((uReveal * 1.1 - aOrder) / 0.1, 0.0, 1.0);
    vFilled = aFilled * (1.0 - aExit * uSplit);
    gl_PointSize = aSize * uPixelRatio;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// A ring node: a hairline circle on the ground colour, filled with amber when it holds capital.
const nodeFragmentShader = /* glsl */ `
  uniform vec3 uInk;
  uniform vec3 uCapital;
  uniform vec3 uGround;
  uniform float uOpacity;
  varying float vVisible;
  varying float vFilled;
  void main() {
    float radius = length(gl_PointCoord - 0.5) * 2.0;
    float pixel = fwidth(radius);
    float outer = 1.0 - smoothstep(1.0 - pixel * 1.5, 1.0, radius);
    float ring = outer * smoothstep(0.62 - pixel, 0.62, radius);
    vec3 inside = mix(uGround, uCapital, vFilled);
    vec3 color = mix(inside, uInk, ring);
    float alpha = outer * vVisible * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color, alpha);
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

const PULSES_PER_PATH = 3;
const PULSE_SECONDS = 3.6; // time for one pulse to run from the centre to a holding

export class WingScene {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  private flyer = new THREE.Group();
  private geometry = flyerGeometry();
  private theme: SceneTheme;
  private lineMaterials: LineMaterial[] = [];
  private reveals: { reveal: { value: number }; source: (state: WingState) => number }[] = [];
  private cellUniforms: Record<string, THREE.IUniform>;
  private nodeUniforms: Record<string, THREE.IUniform>[] = [];
  private holdingUniforms!: Record<string, THREE.IUniform>;
  private outlineDashed!: LineMaterial;
  private outlineSolid!: LineMaterial;
  private pulsePositions!: THREE.BufferAttribute;
  private pulseAlphas!: THREE.BufferAttribute;
  private pulseUniforms!: Record<string, THREE.IUniform>;
  private pulsePaths: THREE.Vector3[][] = [];
  private pulseExits: boolean[] = [];
  private state: WingState = { ...EMPTY_STATE };
  private view: View = { target: [0, 0, 0], distance: 24, yaw: 0, pitch: 0, roll: 0, fov: 30 };
  /** Horizontal position of the view target on screen, 0..1. 0.5 is the centre. */
  private focusX = 0.5;
  private width = 1;
  private height = 1;
  private pixelRatio = 1;

  /**
   * `transparent` leaves the canvas clear, so a page background (the hero's drafting grid) shows through.
   * `drafting` adds dimension lines for span, chord and gap, as on an engineering drawing.
   */
  constructor(canvas: HTMLCanvasElement, theme: SceneTheme, options: { transparent?: boolean; drafting?: boolean } = {}) {
    this.canvas = canvas;
    this.theme = theme;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: Boolean(options.transparent), powerPreference: "high-performance" });
    this.renderer.setClearColor(theme.background, options.transparent ? 0 : 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene.add(this.flyer);
    this.cellUniforms = this.buildCells();
    this.buildFrame();
    this.buildNodes();
    this.buildPulses();
    if (options.drafting) this.buildDrafting();
  }

  // -------------------------------------------------------------------------------------------- building

  private buildCells() {
    const positions: number[] = [];
    const orders: number[] = [];
    const exits: number[] = [];
    const rims: number[] = [];
    for (const cell of this.geometry.cells) {
      const ring = cell.polygon;
      for (let k = 0; k < ring.length; k++) {
        positions.push(...cell.center, ...ring[k], ...ring[(k + 1) % ring.length]);
        rims.push(0, 1, 1);
        for (let v = 0; v < 3; v++) {
          orders.push(cell.order);
          exits.push(cell.exits ? 1 : 0);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("aOrder", new THREE.Float32BufferAttribute(orders, 1));
    geometry.setAttribute("aExit", new THREE.Float32BufferAttribute(exits, 1));
    geometry.setAttribute("aRim", new THREE.Float32BufferAttribute(rims, 1));
    const uniforms = {
      uCapital: { value: new THREE.Color(this.theme.capitalWash) },
      uMembrane: { value: new THREE.Color(this.theme.vein) },
      uDraw: { value: 0 },
      uFill: { value: 0 },
      uSettled: { value: 0 },
      uSplit: { value: 0 },
      uPixelRatio: { value: 1 },
      uWash: { value: this.theme.washStrength },
    };
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader: cellVertexShader, fragmentShader: cellFragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 1;
    this.flyer.add(mesh);
    return uniforms;
  }

  private addLines(segments: [Point3, Point3][], color: string, width: number, opacity: number, source: (state: WingState) => number, dashed = false) {
    const orders = segments.map(([a, b]) => drawOrder([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]));
    const built = revealLines(segments, orders, color, width, opacity * this.theme.lineStrength, dashed);
    this.flyer.add(built.lines);
    this.lineMaterials.push(built.material);
    this.reveals.push({ reveal: built.reveal, source });
    return built.material;
  }

  private buildFrame() {
    const { fineRibs, frame, wires, spars, outlines, rail, center } = this.geometry;
    const theme = this.theme;
    this.addLines(fineRibs, theme.fine, 0.5, 0.35, (s) => s.draw);
    this.addLines(frame, theme.vein, 1.0, 0.8, (s) => s.draw);
    // The web: bracing wires, finer than the struts but drawn in ink, because they carry the load.
    this.addLines(wires, theme.ink, 0.8, 0.55, (s) => s.draw);
    for (const spar of spars) this.addLines(polylineSegments(spar), theme.ink, 1.6, 0.95, (s) => s.draw);

    const outlineSegments = outlines.flatMap(polylineSegments);
    this.outlineSolid = this.addLines(outlineSegments, theme.ink, 1.4, 0.95, (s) => s.draw);
    this.outlineDashed = this.addLines(outlineSegments, theme.pending, 1.4, 0.95, (s) => s.draw, true);

    // The launch rail under the flyer, and the thread from the asset on it up to the centre.
    const railSegments: [Point3, Point3][] = [[[-2.4, rail[1], rail[2] + 0.6], [2.4, rail[1], rail[2] - 0.6]]];
    this.addLines(railSegments, theme.pending, 1.2, 0.8, (s) => Math.min(1, s.bond * 3) * 1.01, true);
    const thread: Point3[] = [];
    for (let k = 0; k <= 24; k++) {
      const t = k / 24;
      thread.push([rail[0] + (center[0] - rail[0]) * t + 0.5 * Math.sin(Math.PI * t), rail[1] + (center[1] - rail[1]) * t, rail[2] + (center[2] - rail[2]) * t]);
    }
    const threadSegments = polylineSegments(thread);
    const built = revealLines(threadSegments, threadSegments.map((_, k) => k / threadSegments.length), theme.capital, 1.8, 0.95);
    this.flyer.add(built.lines);
    this.lineMaterials.push(built.material);
    this.reveals.push({ reveal: built.reveal, source: (s) => s.bond });
  }

  private addNodes(points: Point3[], sizes: number[], filled: number[], exits: number[], source: (state: WingState) => number, opacity: number) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
    geometry.setAttribute("aOrder", new THREE.Float32BufferAttribute(points.map(drawOrder), 1));
    geometry.setAttribute("aSize", new THREE.Float32BufferAttribute(sizes, 1));
    geometry.setAttribute("aFilled", new THREE.Float32BufferAttribute(filled, 1));
    geometry.setAttribute("aExit", new THREE.Float32BufferAttribute(exits, 1));
    const uniforms = {
      uInk: { value: new THREE.Color(this.theme.ink) },
      uCapital: { value: new THREE.Color(this.theme.capital) },
      uGround: { value: new THREE.Color(this.theme.background) },
      uPixelRatio: { value: 1 },
      uReveal: { value: 0 },
      uSplit: { value: 0 },
      uOpacity: { value: opacity },
    };
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader: nodeVertexShader, fragmentShader: nodeFragmentShader, transparent: true, depthWrite: false });
    const nodes = new THREE.Points(geometry, material);
    nodes.renderOrder = 3;
    this.flyer.add(nodes);
    this.nodeUniforms.push(uniforms);
    this.reveals.push({ reveal: uniforms.uReveal, source });
    return uniforms;
  }

  private buildDrafting() {
    const tip = HALF_SPAN + TIP_BOW;
    const low = -GAP / 2;
    const front = CHORD / 2;
    const offset = 1.1; // how far the dimension lines stand off the flyer
    const tick = 0.16; // half-length of the slanted tick at each end of a dimension line
    const segments: [Point3, Point3][] = [];
    const dimension = (a: Point3, b: Point3, slant: Point3) => {
      segments.push([a, b]);
      for (const end of [a, b]) segments.push([[end[0] - slant[0] * tick, end[1] - slant[1] * tick, end[2] - slant[2] * tick], [end[0] + slant[0] * tick, end[1] + slant[1] * tick, end[2] + slant[2] * tick]]);
    };
    // Span: along the front, below the lower wing, with extension lines down from both tips.
    const spanY = low - offset;
    dimension([-tip, spanY, front], [tip, spanY, front], [0.7, 0.7, 0]);
    segments.push([[-tip, low, front], [-tip, spanY - 0.2, front]], [[tip, low, front], [tip, spanY - 0.2, front]]);
    // Gap: up the right wing tip, between the lower and the upper wing.
    const gapX = tip + offset;
    dimension([gapX, low, front], [gapX, GAP / 2, front], [0.7, 0.7, 0]);
    segments.push([[tip, low, front], [gapX + 0.2, low, front]], [[tip, GAP / 2, front], [gapX + 0.2, GAP / 2, front]]);
    // Chord: across the left wing tip, above the upper wing.
    const chordY = GAP / 2 + offset;
    dimension([-tip, chordY, front], [-tip, chordY, -front], [0.7, 0.7, 0]);
    segments.push([[-tip, GAP / 2, front], [-tip, chordY + 0.2, front]], [[-tip, GAP / 2, -front], [-tip, chordY + 0.2, -front]]);
    this.addLines(segments, this.theme.fine, 0.8, 0.9, (s) => s.draw);
  }

  /** Where the dimension labels sit, in scene units: the middle of each dimension line. */
  static readonly DIMENSION_LABELS: { text: string; point: Point3 }[] = [
    { text: `SPAN ${(2 * (HALF_SPAN + TIP_BOW)).toFixed(1)} M`, point: [0, -GAP / 2 - 1.1, CHORD / 2] },
    { text: `GAP ${GAP.toFixed(1)} M`, point: [HALF_SPAN + TIP_BOW + 1.1, 0, CHORD / 2] },
    { text: `CHORD ${CHORD.toFixed(1)} M`, point: [-(HALF_SPAN + TIP_BOW), GAP / 2 + 1.1, 0] },
  ];

  private buildNodes() {
    const { joints, holdings, center, rail } = this.geometry;
    this.addNodes(joints, joints.map(() => 6), joints.map(() => 0), joints.map(() => 0), (s) => s.draw, 0.9);
    // The centre and the asset are larger: they are parties, not joints.
    this.addNodes([center], [14], [0], [0], (s) => s.draw * 8, 1);
    this.addNodes([rail], [15], [1], [0], (s) => s.bond * 4, 1);
    this.holdingUniforms = this.addNodes(
      holdings.map((holding) => holding.point),
      holdings.map(() => 11),
      holdings.map(() => 1),
      holdings.map((holding) => (holding.exits ? 1 : 0)),
      // Holdings appear together, not from the centre outward.
      (s) => s.units * 1.1,
      1,
    );
  }

  private buildPulses() {
    // Cash runs from the centre along a strut and a spar to each holding.
    for (const holding of this.geometry.holdings) {
      this.pulsePaths.push(holding.cashPath.map((p) => vector(p, 0.01)));
      this.pulseExits.push(holding.exits);
    }
    const count = this.pulsePaths.length * PULSES_PER_PATH;
    const geometry = new THREE.BufferGeometry();
    this.pulsePositions = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.pulseAlphas = new THREE.BufferAttribute(new Float32Array(count), 1);
    geometry.setAttribute("position", this.pulsePositions);
    geometry.setAttribute("aAlpha", this.pulseAlphas);
    this.pulseUniforms = {
      uCapital: { value: new THREE.Color(this.theme.capital) },
      uOpacity: { value: 0 },
      uPixelRatio: { value: 1 },
      uSize: { value: 6 },
    };
    const material = new THREE.ShaderMaterial({ uniforms: this.pulseUniforms, vertexShader: pulseVertexShader, fragmentShader: pulseFragmentShader, transparent: true, depthWrite: false });
    const pulses = new THREE.Points(geometry, material);
    pulses.renderOrder = 4;
    pulses.frustumCulled = false;
    this.flyer.add(pulses);
  }

  private placePulses(seconds: number) {
    let index = 0;
    this.pulsePaths.forEach((path, pathIndex) => {
      const exitFade = this.pulseExits[pathIndex] ? 1 - this.state.split : 1;
      for (let k = 0; k < PULSES_PER_PATH; k++) {
        const along = (seconds / PULSE_SECONDS + k / PULSES_PER_PATH + pathIndex * 0.071) % 1;
        const position = pointAlong(path, along);
        this.pulsePositions.setXYZ(index, position.x, position.y, position.z);
        // Fade in at the centre and out at the holding, so pulses never pop.
        this.pulseAlphas.setX(index, Math.min(1, along / 0.08, (1 - along) / 0.08) * exitFade);
        index++;
      }
    });
    this.pulsePositions.needsUpdate = true;
    this.pulseAlphas.needsUpdate = true;
  }

  // -------------------------------------------------------------------------------------------- public

  setState(state: WingState) {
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
    this.cellUniforms.uPixelRatio.value = this.pixelRatio;
    for (const uniforms of this.nodeUniforms) uniforms.uPixelRatio.value = this.pixelRatio;
    this.pulseUniforms.uPixelRatio.value = this.pixelRatio;
  }

  /** Screen position of any scene point in CSS pixels, relative to the canvas. */
  project(point: Point3): { x: number; y: number } {
    const projected = vector(point).project(this.camera);
    return { x: ((projected.x + 1) / 2) * this.width, y: ((1 - projected.y) / 2) * this.height };
  }

  /** Screen position of an anchor in CSS pixels, relative to the canvas. */
  anchor(name: Anchor): { x: number; y: number } {
    const { holdings, cells, center, rail } = this.geometry;
    let point: Point3;
    if (name === "root") point = center;
    else if (name === "bond") point = rail;
    else if (name === "holding") point = holdings.filter((holding) => !holding.exits && holding.point[0] > 0)[1].point;
    else point = cells.find((cell) => !cell.exits && cell.center[0] > 2.4 && cell.center[2] > 0)?.center ?? center;
    const projected = vector(point).applyMatrix4(this.flyer.matrixWorld).project(this.camera);
    return { x: ((projected.x + 1) / 2) * this.width, y: ((1 - projected.y) / 2) * this.height };
  }

  render(seconds: number) {
    const state = this.state;
    for (const { reveal, source } of this.reveals) reveal.value = source(state);
    this.cellUniforms.uDraw.value = state.draw;
    this.cellUniforms.uFill.value = state.fill;
    this.cellUniforms.uSettled.value = state.settled;
    this.cellUniforms.uSplit.value = state.split;
    for (const uniforms of this.nodeUniforms) uniforms.uSplit.value = state.split;
    this.holdingUniforms.uOpacity.value = Math.min(1, state.units * 1.5);
    this.outlineSolid.opacity = 0.95 * this.theme.lineStrength * state.closed;
    this.outlineDashed.opacity = 0.95 * this.theme.lineStrength * (1 - state.closed);
    this.pulseUniforms.uOpacity.value = state.pulses;
    if (state.pulses > 0.001) this.placePulses(seconds);

    placeCamera(this.camera, this.view, this.width, this.height, this.focusX);
    this.scene.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.dispose();
  }
}
