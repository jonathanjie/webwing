// Fixed drawing of the existing WebWing model for reduced motion and browsers without WebGL.
import { buildFlyer, type Point3 } from "./geometry";

export function stillFlyer(canvas: HTMLCanvasElement) {
  const flyer = buildFlyer();
  const project = ([x, y, z]: Point3) =>
    [400 + 58 * (.87 * x - .5 * z), 203 + 58 * (.24 * x - .87 * y + .43 * z)];
  function point(p: Point3) {
    return project(p).map(n => n.toFixed(1)).join(",");
  }
  const draw = (lines: Point3[][], width: number, opacity = 1) =>
    `<path d="${lines.map(line => "M" + line.map(point).join("L")).join("")}" stroke-width="${width}" opacity="${opacity}"/>`;
  const sheet = flyer.cells.filter(c => c.order <= .34).map(c =>
    `<polygon points="${c.polygon.map(point).join(" ")}"/>`).join("");
  const joints = flyer.joints.map(p => {
    const [x, y] = project(p);
    return `<circle cx="${x}" cy="${y}" r="2.2"/>`;
  }).join("");
  canvas.insertAdjacentHTML("afterend", `<svg aria-hidden="true" class="hero-still" viewBox="0 0 800 440" fill="none" stroke="currentColor">
    <g stroke="none" fill="var(--capital)" fill-opacity=".68">${sheet}</g>
    ${draw(flyer.fineRibs, .65, .4)}${draw(flyer.wires, .95, .72)}${draw(flyer.frame, 1.45)}
    ${draw(flyer.outlines, 1.8)}${draw(flyer.spars, 2)}
    <g fill="var(--silk)" stroke-width="1.2">${joints}</g>
    <g transform="translate(400 203)" stroke-width="3"><circle r="9" fill="var(--silk)"/><circle r="4" stroke="none" fill="var(--capital)"/></g>
    <g opacity=".7" stroke-width="1">
      ${draw([[[-6.2,-2.15,1],[6.2,-2.15,1]], [[-6.2,-2.4,1],[-6.2,-1.9,1]], [[6.2,-2.4,1],[6.2,-1.9,1]]], 1)}
    </g>
    <text x="360" y="368" font-family="var(--mono)" font-size="13" fill="var(--ink-soft)" text-anchor="middle" stroke="none" letter-spacing="1.5">SPAN 12.4 M</text>
  </svg>`);
  canvas.remove();
}
