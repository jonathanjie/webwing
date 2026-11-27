// The presentation-model kit: everything the two maquette sections share.
//
// The models look like an architect's presentation model on the drawing sheet: white card, balsa, frosted
// acrylic, steel pins and thread. Amber appears only where money is: the balsa units and the paid threads.
//
// Rendering follows the MarinaFrame front page: soft light from a room environment and one sun, filmic tone
// mapping, no real-time shadow maps (soft shadow textures lie under each object instead), shaders compiled
// before the first frame is shown, drawing only while the section is on screen, and a pixel budget.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { prefersReducedMotion, watchVisibility } from "../common";
import { placeCamera } from "../lines";
import type { View } from "../scene-state";

export const COLORS = {
  card: "#fcfbf8",
  board: "#e6dfcf",
  balsa: "#d9a95f", // capital: the units
  steel: "#9aa0b4",
  thread: "#c8862a", // capital: paid threads
  plainThread: "#8c90a4",
  pencil: "#8c8fa3",
};

const PIXEL_BUDGET = 3.2e6; // drawn pixels per canvas at most
const MAX_RATIO = 1.5;
const IDLE_AFTER_MS = 1500;
const IDLE_FRAME_MS = 1000 / 30; // the models move slowly: 30 frames a second is enough while nobody scrolls

// ------------------------------------------------------------------------------------------------ textures

function canvasTexture(size: number, draw: (context: CanvasRenderingContext2D) => void, repeat = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Card: an even white with fine fibre speckle. */
const cardTexture = () =>
  canvasTexture(
    256,
    (context) => {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, 256, 256);
      for (let k = 0; k < 2600; k++) {
        const shade = 236 + Math.floor(Math.random() * 18);
        context.fillStyle = `rgba(${shade},${shade - 2},${shade - 8},0.55)`;
        context.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1);
      }
    },
    2,
  );

/** Balsa: soft long grain along one direction. */
const balsaTexture = () =>
  canvasTexture(256, (context) => {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      const shade = 225 + Math.floor(Math.random() * 30);
      context.fillStyle = `rgba(${shade},${shade - 10},${shade - 30},0.5)`;
      context.fillRect(0, y + Math.random() * 2, 256, 1 + Math.random() * 1.5);
    }
  });

/** A soft shadow, round or rectangular, drawn blurred on a canvas: laid on the paper under a model. */
function shadowTexture(rectangular: boolean) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  context.filter = "blur(22px)";
  context.fillStyle = "rgba(27, 33, 71, 0.85)";
  if (rectangular) context.fillRect(48, 48, size - 96, size - 96);
  else {
    context.beginPath();
    context.arc(size / 2, size / 2, size / 2 - 52, 0, Math.PI * 2);
    context.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// ------------------------------------------------------------------------------------------------ materials

export function makeMaterials() {
  const card = cardTexture();
  const balsa = balsaTexture();
  return {
    card: new THREE.MeshStandardMaterial({ color: COLORS.card, map: card, roughness: 0.92 }),
    board: new THREE.MeshStandardMaterial({ color: COLORS.board, map: card, roughness: 0.95 }),
    balsa: new THREE.MeshStandardMaterial({ color: COLORS.balsa, map: balsa, roughness: 0.8 }),
    // Frosted acrylic without a transmission pass: a pale, partly clear surface with a soft sheen.
    acrylic: new THREE.MeshPhysicalMaterial({
      color: "#f6f7f9",
      roughness: 0.32,
      metalness: 0,
      clearcoat: 0.6,
      clearcoatRoughness: 0.4,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    steel: new THREE.MeshStandardMaterial({ color: COLORS.steel, metalness: 0.85, roughness: 0.32 }),
    // Money threads are drawn without tone mapping, so they keep the exact brand amber at any light.
    thread: new THREE.MeshBasicMaterial({ color: COLORS.thread, toneMapped: false }),
    plainThread: new THREE.MeshStandardMaterial({ color: COLORS.plainThread, roughness: 0.6 }),
    bead: new THREE.MeshBasicMaterial({ color: COLORS.thread, transparent: true, toneMapped: false }),
    roundShadow: new THREE.MeshBasicMaterial({ map: shadowTexture(false), transparent: true, depthWrite: false, toneMapped: false }),
    boxShadow: new THREE.MeshBasicMaterial({ map: shadowTexture(true), transparent: true, depthWrite: false, toneMapped: false }),
  };
}
export type Materials = ReturnType<typeof makeMaterials>;

// ------------------------------------------------------------------------------------------------ parts

/** A box with softly rounded edges, standing on `y` (its base), centred on x and z. */
export function block(material: THREE.Material, width: number, height: number, depth: number, x: number, y: number, z: number, radius = 0.04) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 3, Math.min(radius, height / 2.2)), material);
  mesh.position.set(x, y + height / 2, z);
  return mesh;
}

/** A soft shadow on a surface at height y. Opacity 0..1; the texture itself is already soft. */
export function contactShadow(material: THREE.MeshBasicMaterial, width: number, depth: number, x: number, y: number, z: number, opacity: number) {
  const shadowMaterial = material.clone();
  shadowMaterial.opacity = opacity;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), shadowMaterial);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y + 0.003, z);
  mesh.renderOrder = -1;
  return mesh;
}

/** A pin: a steel shaft and a round head. The head can be amber when it marks a holding of capital. */
export function pin(materials: Materials, x: number, y: number, z: number, height = 0.42, head?: THREE.Material) {
  const group = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, height, 8), materials.steel);
  shaft.position.y = height / 2;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), head ?? materials.steel);
  knob.position.y = height;
  group.add(shaft, knob);
  group.position.set(x, y, z);
  return group;
}

/** A thread through the given points, sagging a little between them. */
export function thread(material: THREE.Material, points: THREE.Vector3[], radius = 0.014) {
  const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.2);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, radius, 8, false), material);
  return { mesh, curve };
}

/** Points along a straight span that sags by `sag` at its middle, as a thread pinned at both ends. */
export function sagging(from: THREE.Vector3, to: THREE.Vector3, sag: number, steps = 12) {
  const points: THREE.Vector3[] = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const point = from.clone().lerp(to, t);
    point.y -= sag * Math.sin(Math.PI * t);
    points.push(point);
  }
  return points;
}

/** A dashed pencil rectangle on the paper, as drawn by hand around a note. */
export function pencilRectangle(x0: number, x1: number, z0: number, z1: number, y = 0.004) {
  const points = [new THREE.Vector3(x0, y, z0), new THREE.Vector3(x1, y, z0), new THREE.Vector3(x1, y, z1), new THREE.Vector3(x0, y, z1), new THREE.Vector3(x0, y, z0)];
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineDashedMaterial({ color: COLORS.pencil, dashSize: 0.16, gapSize: 0.1, transparent: true, opacity: 0.9 }));
  line.computeLineDistances();
  return line;
}

// ------------------------------------------------------------------------------------------------ stage

export type Beads = { curve: THREE.Curve<THREE.Vector3>; meshes: THREE.Mesh[]; seconds: number; offset: number };

/**
 * One maquette on one canvas: renderer, studio light, camera, labels that follow points in the scene, and the
 * drawing loop. Subclasses build their model in `scene` and name label anchors in `anchors`.
 */
export class MaquetteStage {
  readonly scene = new THREE.Scene();
  readonly materials = makeMaterials();
  readonly anchors = new Map<string, THREE.Vector3>();
  protected camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  protected beads: Beads[] = [];
  private renderer: THREE.WebGLRenderer;
  private canvas: HTMLCanvasElement;
  private stage: HTMLElement;
  private labels: HTMLElement[];
  private view: View;
  private visible = false;
  private ready = false;
  private lastDrawn = 0;
  private lastActivity = performance.now();
  private reduced = prefersReducedMotion();

  constructor(stage: HTMLElement, view: View, private narrowDistance: number) {
    this.stage = stage;
    this.view = view;
    this.canvas = stage.querySelector("canvas")!;
    this.labels = [...stage.querySelectorAll<HTMLElement>("[data-anchor]")];
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Soft studio light from all sides, built in code, and one warm sun from the upper left for form.
    this.scene.environment = new THREE.PMREMGenerator(this.renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.42;
    const sun = new THREE.DirectionalLight("#fff6e8", 2.4);
    sun.position.set(-5, 9, 7);
    this.scene.add(sun);

    for (const event of ["scroll", "pointermove", "keydown", "wheel", "touchmove"]) {
      window.addEventListener(event, () => (this.lastActivity = performance.now()), { passive: true });
    }
    new ResizeObserver(() => this.resize()).observe(this.canvas);
    watchVisibility(stage, (isVisible) => {
      const wasVisible = this.visible;
      this.visible = isVisible;
      if (isVisible && !wasVisible) this.show();
    });
  }

  /** Amber beads that run along a paid thread: the payment moving. */
  protected addBeads(curve: THREE.Curve<THREE.Vector3>, count: number, seconds: number, offset = 0) {
    const meshes: THREE.Mesh[] = [];
    for (let k = 0; k < count; k++) {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 8), this.materials.bead.clone());
      this.scene.add(bead);
      meshes.push(bead);
    }
    this.beads.push({ curve, meshes, seconds, offset });
  }

  private resize() {
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    const ratio = Math.min(MAX_RATIO, window.devicePixelRatio || 1, Math.sqrt(PIXEL_BUDGET / (width * height)));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    if (this.ready) this.draw(performance.now());
  }

  /** The first time the section comes on screen, compile every shader before drawing, so nothing stalls. */
  private async show() {
    if (!this.ready) {
      this.placeCamera(0);
      await this.renderer.compileAsync(this.scene, this.camera);
      this.ready = true;
      this.stage.classList.add("is-ready");
    }
    requestAnimationFrame((time) => this.loop(time));
  }

  private loop(time: number) {
    if (!this.visible) return;
    const idle = time - this.lastActivity > IDLE_AFTER_MS;
    if (!idle || time - this.lastDrawn >= IDLE_FRAME_MS) this.draw(time);
    if (!this.reduced) requestAnimationFrame((next) => this.loop(next));
  }

  private placeCamera(seconds: number) {
    const narrow = window.innerWidth < 820;
    const drift = this.reduced ? 0 : Math.sin(seconds * 0.12);
    const view = { ...this.view, yaw: this.view.yaw + 3 * drift, distance: narrow ? this.narrowDistance : this.view.distance };
    placeCamera(this.camera, view, this.canvas.clientWidth || 1, this.canvas.clientHeight || 1, 0.5);
  }

  private draw(time: number) {
    this.lastDrawn = time;
    const seconds = this.reduced ? 1.3 : time / 1000;
    this.placeCamera(seconds);
    for (const { curve, meshes, seconds: period, offset } of this.beads) {
      meshes.forEach((bead, index) => {
        const along = (seconds / period + offset + index / meshes.length) % 1;
        bead.position.copy(curve.getPointAt(along));
        (bead.material as THREE.MeshBasicMaterial).opacity = Math.min(1, along / 0.1, (1 - along) / 0.1);
      });
    }
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  }

  /** Labels follow their points: the label's centre sits on the point, shifted by its data-dx and data-dy. */
  private placeLabels() {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    for (const label of this.labels) {
      const anchor = this.anchors.get(label.dataset.anchor ?? "");
      if (!anchor) continue;
      const projected = anchor.clone().project(this.camera);
      const x = ((projected.x + 1) / 2) * width + Number(label.dataset.dx ?? 0);
      const y = ((1 - projected.y) / 2) * height + Number(label.dataset.dy ?? 0);
      const left = Math.min(width - label.offsetWidth - 8, Math.max(8, x - label.offsetWidth / 2));
      const top = Math.min(height - label.offsetHeight - 8, Math.max(8, y - label.offsetHeight / 2));
      label.style.transform = `translate(${left}px, ${top}px)`;
    }
  }
}
