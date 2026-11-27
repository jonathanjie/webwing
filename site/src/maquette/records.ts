// "Five Records Define Every Pool" as a presentation model: five objects in a row, each smaller than the
// last, joined by a plain steel thread (no money moves here). Only the cohort holds units, so only it is warm.
//
//   01 Manager        a folded card stand
//   02 Legal vehicle  an acrylic box
//   03 Pool           an acrylic cylinder
//   04 Terms series   a stack of card sheets, one per version
//   05 Funding cohort a small acrylic cylinder filled with balsa units
import * as THREE from "three";
import { copy } from "../copy";
import { block, contactShadow, MaquetteStage, pin, sagging, thread } from "./kit";

const X = [-5.3, -2.65, 0, 2.55, 5.0]; // centres of the five objects along the row
const THREAD_HEIGHT = 0.62;
/** Every second caption drops this many pixels, so neighbouring captions never collide (a drawing convention). */
const CAPTION_STAGGER = 52;

export function recordsMarkup() {
  const { structure } = copy;
  return `<section class="model-section records" id="structure" aria-labelledby="records-heading">
    <div class="sheet-grid" aria-hidden="true"></div>
    <div class="wrap model-layout">
      <div class="model-intro">
        <p class="label">${structure.label}</p>
        <h2 id="records-heading">${structure.heading.join("<br>")}</h2>
        <p>${structure.text}</p>
      </div>
      <div class="model-stage">
        <canvas aria-hidden="true"></canvas>
        <div class="model-labels" aria-hidden="true">
          ${structure.rows.map((row, index) => `<span class="model-caption" data-anchor="record-${index}" data-dy="${index % 2 === 1 ? CAPTION_STAGGER : 0}"><em>${row.record}</em><small>${row.example}</small></span>`).join("")}
        </div>
        <dl class="title-block" aria-hidden="true">
          <div><dt>Drawing</dt><dd>WebWing · Pool Records</dd></div><div><dt>Manager</dt><dd>SkyWeb</dd></div>
          <div><dt>Sheet</dt><dd>03 of 08</dd></div><div><dt>Scale</dt><dd>1 : 40</dd></div>
        </dl>
      </div>
      <ol class="model-legend">
        ${structure.rows.map((row, index) => `<li><span class="row-no">0${index + 1}</span><strong>${row.record}</strong><span>${row.what}</span><small>${row.example}</small></li>`).join("")}
      </ol>
    </div>
  </section>`;
}

class RecordsModel extends MaquetteStage {
  constructor(stage: HTMLElement) {
    super(stage, { target: [-0.15, 0.5, 0.55], distance: 14.5, yaw: 2, pitch: 17, roll: 0, fov: 26 }, 17.5);
    const m = this.materials;
    const scene = this.scene;
    const threadPoints: THREE.Vector3[] = [];

    // 01 Manager: a card folded into a tent, standing on the sheet.
    {
      const width = 1.5;
      const leaf = 1.7;
      const lean = 0.32; // radians from upright
      const group = new THREE.Group();
      for (const side of [-1, 1]) {
        const sheet = block(m.card, width, leaf, 0.025, 0, 0, 0, 0.01);
        sheet.position.set(0, (leaf / 2) * Math.cos(lean), (side * leaf * Math.sin(lean)) / 2);
        sheet.rotation.x = -side * lean;
        group.add(sheet);
      }
      group.position.set(X[0], 0, 0);
      group.rotation.y = -0.25;
      scene.add(contactShadow(m.boxShadow, 2.1, 1.9, X[0] + 0.1, 0, 0.15, 0.4), group);
      threadPoints.push(new THREE.Vector3(X[0] + 0.72, THREAD_HEIGHT + 0.25, 0.1));
    }

    // 02 Legal vehicle: an acrylic box.
    {
      const size = { w: 1.45, h: 1.15, d: 1.15 };
      scene.add(contactShadow(m.boxShadow, size.w * 1.4, size.d * 1.5, X[1] + 0.1, 0, 0.15, 0.3));
      const box = block(m.acrylic, size.w, size.h, size.d, X[1], 0, 0, 0.05);
      box.renderOrder = 2;
      scene.add(box);
      threadPoints.push(new THREE.Vector3(X[1] - size.w / 2, THREAD_HEIGHT, 0), new THREE.Vector3(X[1] + size.w / 2, THREAD_HEIGHT, 0));
    }

    // 03 Pool: an acrylic cylinder.
    {
      const radius = 0.6;
      const height = 1.0;
      scene.add(contactShadow(m.roundShadow, radius * 3, radius * 3, X[2] + 0.1, 0, 0.15, 0.35));
      const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 64), m.acrylic);
      cylinder.position.set(X[2], height / 2, 0);
      cylinder.renderOrder = 2;
      scene.add(cylinder);
      threadPoints.push(new THREE.Vector3(X[2] - radius, THREAD_HEIGHT, 0), new THREE.Vector3(X[2] + radius, THREAD_HEIGHT, 0));
    }

    // 04 Terms series: a stack of card sheets, each turned a little: one sheet per version.
    {
      const size = 1.05;
      scene.add(contactShadow(m.boxShadow, size * 1.6, size * 1.6, X[3] + 0.08, 0, 0.12, 0.4));
      for (let k = 0; k < 6; k++) {
        const sheet = block(m.card, size, 0.045, size, X[3], k * 0.05, 0, 0.008);
        sheet.rotation.y = (k % 2 === 0 ? 1 : -1) * 0.04 * k;
        scene.add(sheet);
      }
      threadPoints.push(new THREE.Vector3(X[3] - size / 2, 0.3, 0), new THREE.Vector3(X[3] + size / 2, 0.3, 0));
    }

    // 05 Funding cohort: a small acrylic cylinder holding balsa units: the only capital in the row.
    {
      const radius = 0.42;
      const height = 0.72;
      scene.add(contactShadow(m.roundShadow, radius * 3, radius * 3, X[4] + 0.08, 0, 0.12, 0.35));
      for (let layer = 0; layer < 3; layer++) {
        for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          scene.add(block(m.balsa, 0.2, 0.2, 0.2, X[4] + i * 0.12, 0.01 + layer * 0.22, j * 0.12, 0.015));
        }
      }
      const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 64, 1, true), m.acrylic);
      cylinder.position.set(X[4], height / 2, 0);
      cylinder.renderOrder = 2;
      scene.add(cylinder);
      threadPoints.push(new THREE.Vector3(X[4] - radius, THREAD_HEIGHT * 0.7, 0));
    }

    // A plain steel thread from object to object, pinned where it touches each one.
    // Between objects the thread sags; through an object (an odd span) it runs straight.
    const spans: THREE.Vector3[] = [threadPoints[0]];
    for (let k = 0; k < threadPoints.length - 1; k++) {
      const from = threadPoints[k];
      const to = threadPoints[k + 1];
      spans.push(...(k % 2 === 0 ? sagging(from, to, 0.12, 8).slice(1) : [to]));
    }
    for (const point of threadPoints) scene.add(pin(m, point.x, point.y - 0.04, point.z, 0.06));
    scene.add(thread(m.plainThread, spans, 0.009).mesh);

    // Label points: on the sheet in front of each object.
    X.forEach((x, index) => this.anchors.set(`record-${index}`, new THREE.Vector3(x, 0, 1.7)));
  }
}

export function startRecords(section: HTMLElement) {
  new RecordsModel(section.querySelector<HTMLElement>(".model-stage")!);
}
