import { buildFlyer, CHORD, GAP, HALF_SPAN, TIP_BOW, type Point3 } from "./geometry";

type Point = [number, number];
const degrees = Math.PI / 180;
const tip = HALF_SPAN + TIP_BOW;
const axis: Point3 = [0, 0, .6];

/** Project each vertex of the biplane into an 800 × 590 drawing. Y is vertical and Z faces the viewer. */
function camera(yaw: number, pitch: number) {
  const cy = Math.cos(yaw * degrees), sy = Math.sin(yaw * degrees);
  const cp = Math.cos(pitch * degrees), sp = Math.sin(pitch * degrees);
  return ([x, y, z]: Point3): Point => {
    const along = x * sy + z * cy;
    const depth = along * cp + y * sp;
    const scale = 55 * 27 / (27 - depth);
    return [380 + (x * cy - z * sy) * scale, 253 + (along * sp - y * cp) * scale];
  };
}

const xy = ([x, y]: Point) => `${x.toFixed(1)},${y.toFixed(1)}`;
const cross = (p: Point) => `M${xy(p)}m-4,4l8,-8`;
const disc = (point: Point, r: number) => `M${xy(point)}m-${r},0a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 -${2 * r},0`;

/** Brand illustration only. The wing panels do not represent subscriptions or financial data. */
export function drawWing(root: SVGSVGElement) {
  const plane = buildFlyer();
  const ink = "#f2f0e6";
  const metal = "#efcc92";
  const layers = {
    membrane: 'fill="url(#silk-panel)"',
    centre: 'fill="url(#gold-panel)"',
    fine: 'stroke="#9ebccd" stroke-width=".74" opacity=".53"',
    web: 'stroke="#e2e9e9" stroke-width=".95" opacity=".68"',
    frame: 'stroke="#c8d8dd" stroke-width="1.2" opacity=".79"',
    spars: 'stroke="#f1e1c6" stroke-width="1.6" opacity=".92"',
    outlines: `stroke="${ink}" stroke-width="1.55" opacity=".95"`,
    fixings: `fill="#122e43" stroke="${ink}" stroke-width="1.25"`,
    hub: `fill="#122e43" stroke="${metal}" stroke-width="2"`,
    pin: `fill="${metal}"`,
    extension: 'class="dimension" stroke="#9ab4c3" opacity=".64" stroke-dasharray="3 5"',
    measure: 'class="dimension" stroke="#bfd2dc" opacity=".84"',
  };
  const names = Object.keys(layers) as (keyof typeof layers)[];
  root.innerHTML = `<defs>
      <linearGradient id="silk-panel" x1="0" y1="0" x2=".3" y2="1">
        <stop stop-color="#dce5e8" stop-opacity=".14"/>
        <stop offset="1" stop-color="#95bfd0" stop-opacity=".055"/>
      </linearGradient>
      <linearGradient id="gold-panel" x1=".2" y1="0" x2=".75" y2="1">
        <stop stop-color="#ba8a52" stop-opacity=".7"/>
        <stop offset=".45" stop-color="#edcd95" stop-opacity=".79"/>
        <stop offset="1" stop-color="#a7723d" stop-opacity=".68"/>
      </linearGradient>
    </defs>
    ${names.map(key => `<path data-layer="${key}" ${layers[key]}/>`).join("")}
    <g class="dimension wing-notes" text-anchor="middle" fill="#bcd0da">
      <text>CHORD ${CHORD.toFixed(1)} M</text>
      <text>GAP ${GAP.toFixed(1)} M</text>
      <text>SPAN ${(tip * 2).toFixed(1)} M</text>
    </g>`;
  const paths = Object.fromEntries(names.map(key => [key, root.querySelector<SVGPathElement>(`[data-layer="${key}"]`)!])) as Record<keyof typeof layers, SVGPathElement>;
  const labels = [...root.querySelectorAll("text")];

  return (t: number) => {
    // A single camera move reveals the upper and lower wing, then stops.
    const ease = 1 - Math.pow(1 - t, 3);
    const project = camera(24 + 8 * ease, 23 + 7 * ease);
    const line = (points: Point3[]) => "M" + points.map(p => xy(project(p))).join("L");
    const strokes = (polylines: Point3[][]) => polylines.map(line).join("");
    const set = (name: keyof typeof paths, data: string) => paths[name].setAttribute("d", data);
    set("membrane", strokes(plane.outlines));
    set("centre", strokes(plane.fabric));
    set("fine", strokes(plane.fineRibs));
    set("web", strokes(plane.wires));
    set("frame", strokes(plane.frame));
    set("spars", strokes(plane.spars));
    set("outlines", strokes(plane.outlines));
    set("fixings", plane.joints.map(point => disc(project(point), 2.6)).join(""));
    set("hub", disc(project(axis), 8));
    set("pin", disc(project(axis), 3.5));

    // Offset the drafting marks in screen space to keep the type clear of the airframe.
    const top = GAP / 2 - .14;
    const low = -GAP / 2 - .14;
    const front = CHORD / 2;
    const left = project([-tip, top, front]);
    const back = project([-tip, top, -front]);
    const right = project([tip, top, front]);
    const bottom = project([tip, low, front]);
    const base = project([-tip, low, front]);
    const a: Point = [left[0] - 10, left[1] - 46];
    const b: Point = [back[0] - 10, back[1] - 46];
    const c: Point = [right[0] + 42, right[1] + 13];
    const d: Point = [bottom[0] + 42, bottom[1] + 13];
    const e: Point = [base[0] - 5, base[1] + 124];
    const f: Point = [bottom[0] - 5, bottom[1] + 124];
    const segment = (u: Point, v: Point) => `M${xy(u)}L${xy(v)}`;
    set("extension", segment(left,a) + segment(back,b) + segment(right,c) + segment(bottom,d) + segment(base,e) + segment(bottom,f));
    set("measure", segment(a,b) + segment(c,d) + segment(e,f) + [a,b,c,d,e,f].map(cross).join(""));
    const positions: Point[] = [
      [(a[0] + b[0]) / 2 - 8, b[1] - 14],
      [Math.min(748, c[0] + 4), d[1] + 22],
      [(e[0] + f[0]) / 2, (e[1] + f[1]) / 2 + 36],
    ];
    labels.forEach((label, i) => label.setAttribute("transform", `translate(${xy(positions[i])})`));
  };
}
