// "Who Owes What" as a flat drafting plate: the claim chain of the first pool with its terms on each line.
//
//   Paper cards            = the parties (italic serif name, mono role)
//   Ink arrow (top lane)   = money in: subscriptions, release at close, the bond purchase
//   Ink line, no head      = the asset: the fund holds EGX Bonds issued by EGX Bond LLC
//   Amber arrow (bottom)   = money out at month six: the one payment to investors
//   Pencil dashed box      = WebWing: a service around escrow and records, not a party to either claim
//   Steel pins             = the administrator and the custodian, who check the vehicle
//
// Two drawings share one vocabulary: a wide plate for desktop and a stacked plate for phones. Every figure is
// illustrative; the title block says so.
import { copy } from "../copy";

const TIERS = "KITE 12 % · GLIDER 15 % · FLYER 18 %";

type Card = { x: number; y: number; w: number; h: number; name: string; role: string; kind?: "vehicle" | "security" | "service" };

function card({ x, y, w, h, name, role, kind }: Card) {
  const cls = kind ? `plate-card is-${kind}` : "plate-card";
  return `<g class="${cls}">
    <rect class="plate-card-shadow" x="${x + 2}" y="${y + 2}" width="${w}" height="${h}"/>
    <rect class="plate-card-face" x="${x}" y="${y}" width="${w}" height="${h}"/>
    <text class="plate-name" x="${x + w / 2}" y="${y + h / 2 - 2}">${name}</text>
    <text class="plate-role" x="${x + w / 2}" y="${y + h / 2 + 16}">${role}</text>
  </g>`;
}

const note = (x: number, y: number, text: string, cls = "", anchor = "middle") => `<text class="plate-note ${cls}" x="${x}" y="${y}" text-anchor="${anchor}">${text}</text>`;
const arrow = (d: string, cls: string) => `<path class="plate-line ${cls}" d="${d}"/>`;
const pin = (x: number, y: number) => `<g class="plate-pin"><line x1="${x}" y1="${y}" x2="${x}" y2="${y + 22}"/><circle cx="${x}" cy="${y}" r="3.5"/></g>`;

function defs() {
  const head = (id: string, cls: string) => `<marker id="${id}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path class="${cls}" d="M0 0L8 4L0 8z"/></marker>`;
  return `<defs>${head("plate-in", "plate-head-in")}${head("plate-out", "plate-head-out")}</defs>`;
}

/** The wide plate: the chain runs left to right, money in above the cards and money out below them. */
function widePlate() {
  const { parties } = copy;
  const [issuer, vehicle, investors] = parties.nodes;
  const y = 150; // top of the party cards
  const h = 70;
  const inv = { x: 30, w: 180 };
  const esc = { x: 330, w: 160 };
  const veh = { x: 610, w: 210 };
  const iss = { x: 940, w: 210 };
  const inLane = y + 18;
  const mid = (a: { x: number; w: number }, b: { x: number }) => (a.x + a.w + b.x) / 2;
  const vehMid = veh.x + veh.w / 2;
  return `<svg class="plate plate-wide" viewBox="0 0 1180 400" role="img" aria-labelledby="claims-plate-title">
    <title id="claims-plate-title">Who owes what in the first pool</title>
    ${defs()}
    ${note(vehMid, 44, "ADMINISTRATOR · REGISTER AND AMOUNTS")}
    ${note(vehMid, 60, "CUSTODIAN · TITLE OF THE BONDS")}
    ${pin(vehMid - 30, 86)}${pin(vehMid + 30, 86)}
    <path class="plate-pin-stem" d="M${vehMid - 30} 108V${y}M${vehMid + 30} 108V${y}"/>

    <rect class="plate-service" x="${esc.x - 20}" y="${y - 44}" width="${esc.w + 40}" height="${h + 84}"/>
    ${note(esc.x + esc.w / 2, y - 24, "WEBWING", "is-service")}
    ${note(esc.x + esc.w / 2, y + h + 26, "OWES INVESTORS NOTHING")}

    ${arrow(`M${inv.x + inv.w} ${inLane}H${esc.x - 4}`, "is-in")}
    ${note(mid(inv, esc), inLane - 10, "USDT IN", "is-in")}
    ${arrow(`M${esc.x + esc.w} ${inLane}H${veh.x - 4}`, "is-in")}
    ${note(mid(esc, veh), inLane - 10, "AT CLOSE", "is-in")}
    ${arrow(`M${veh.x + veh.w} ${inLane}H${iss.x - 4}`, "is-in")}
    ${note(mid(veh, iss), inLane - 10, "343,000 USD", "is-in")}

    ${arrow(`M${veh.x + 40} ${y + h}V${y + h + 66}H${inv.x + inv.w - 40}V${y + h + 4}`, "is-out")}
    ${note((inv.x + inv.w + veh.x) / 2, y + h + 88, "ONE PAYMENT · PRINCIPAL AND RETURN", "is-out")}

    ${card({ x: inv.x, y, w: inv.w, h, name: investors.name, role: "HOLD POOL TOKENS" })}
    ${card({ x: esc.x, y, w: esc.w, h, name: "Escrow", role: "UNTIL 350,000 USDT", kind: "service" })}
    ${card({ x: veh.x, y, w: veh.w, h, name: vehicle.name, role: "HOLDS THE EGX BONDS", kind: "vehicle" })}
    ${card({ x: iss.x, y, w: iss.w, h, name: issuer.name, role: "ISSUES THE EGX BONDS" })}
    ${note(inv.x, y + h + 120, TIERS, "is-small", "start")}

    ${note(veh.x + 58, y + h + 30, "FLOOR · IN A BLACK SWAN,", "is-in", "start")}
    ${note(veh.x + 58, y + h + 44, "THE FUND PAYS A 7 % APY PAYOUT", "is-in", "start")}

    ${legend(30, 372)}
  </svg>`;
}

/** The stacked plate for phones: the chain runs top to bottom, money in on the left, money out on the right. */
function tallPlate() {
  const { parties } = copy;
  const [issuer, vehicle, investors] = parties.nodes;
  const x = 40;
  const w = 220;
  const h = 64;
  const ys = [30, 160, 290, 420];
  const inX = x + 26;
  const gapTop = (k: number) => ys[k] + h;
  const lines: string[] = [];
  for (let k = 0; k < 3; k++) lines.push(arrow(`M${inX} ${gapTop(k)}V${ys[k + 1] - 4}`, "is-in"));
  lines.push(note(inX + 8, gapTop(0) + 24, "USDT IN", "is-in", "start"));
  lines.push(note(inX + 8, gapTop(1) + 34, "AT CLOSE", "is-in", "start"));
  lines.push(note(inX + 8, gapTop(2) + 24, "343,000 USD", "is-in", "start"));
  // Money out at month six: the fund pays investors, on the right, past escrow.
  const payX = x + w + 34;
  lines.push(arrow(`M${x + w} ${ys[2] + h / 2}H${payX}V${ys[0] + h / 2}H${x + w + 4}`, "is-out"));
  lines.push(`<text class="plate-note is-out" x="${payX + 16}" y="${(ys[0] + ys[2] + h) / 2}" text-anchor="middle" transform="rotate(90 ${payX + 16} ${(ys[0] + ys[2] + h) / 2})">ONE PAYMENT</text>`);
  return `<svg class="plate plate-tall" viewBox="0 0 360 590" role="img" aria-labelledby="claims-plate-title-tall">
    <title id="claims-plate-title-tall">Who owes what in the first pool</title>
    ${defs()}
    <rect class="plate-service" x="${x - 12}" y="${ys[1] - 26}" width="${w + 24}" height="${h + 40}"/>
    ${note(inX + 10, ys[1] - 10, "WEBWING · A SERVICE", "is-service", "start")}
    ${lines.join("")}
    ${card({ x, y: ys[0], w, h, name: investors.name, role: "HOLD POOL TOKENS" })}
    ${card({ x, y: ys[1], w, h, name: "Escrow", role: "UNTIL 350,000 USDT", kind: "service" })}
    ${card({ x, y: ys[2], w, h, name: vehicle.name, role: "HOLDS EGX BONDS", kind: "vehicle" })}
    ${card({ x, y: ys[3], w, h, name: issuer.name, role: "ISSUES THE EGX BONDS" })}
    ${note(180, 530, TIERS, "is-small")}
    ${note(180, 550, "FLOOR · IN A BLACK SWAN, THE FUND PAYS 7 % APY", "is-small")}
    ${note(180, 570, "ADMINISTRATOR AND CUSTODIAN CHECK THE FUND", "is-small")}
  </svg>`;
}

/** The key under the wide plate: one entry for each line style. */
function legend(x: number, y: number) {
  const items: [string, string][] = [
    ["is-in", "MONEY IN"],
    ["is-out", "MONEY OUT AT MONTH SIX"],
    ["is-service-key", "SERVICE, NOT A CLAIM"],
  ];
  return items
    .map(([cls, label], k) => {
      const lx = x + [0, 200, 500][k];
      return `<line class="plate-line ${cls}" x1="${lx}" y1="${y}" x2="${lx + 34}" y2="${y}"/>${note(lx + 44, y + 4, label, "", "start")}`;
    })
    .join("");
}

export function claimsMarkup() {
  const { parties } = copy;
  const [issuer, vehicle, investors] = parties.nodes;
  return `<section class="model-section claims plate-section" id="who-owes-what" aria-labelledby="claims-heading">
    <div class="sheet-grid" aria-hidden="true"></div>
    <div class="wrap plate-layout">
      <div class="model-intro">
        <p class="label">${parties.label}</p>
        <h2 id="claims-heading">${parties.heading.join("<br>")}</h2>
        <p>${parties.text}</p>
      </div>
      <figure class="plate-frame">
        ${widePlate()}
        ${tallPlate()}
        <dl class="title-block" aria-hidden="true">
          <div><dt>Drawing</dt><dd>WebWing · Claims</dd></div><div><dt>Manager</dt><dd>SkyWeb</dd></div>
          <div><dt>Sheet</dt><dd>02 of 08</dd></div><div><dt>Status</dt><dd>Illustrative</dd></div>
        </dl>
      </figure>
      <ol class="model-legend">
        <li><span class="row-no">01</span><strong>${issuer.name}</strong><span>${issuer.role}</span></li>
        <li><span class="row-no">02</span><strong>${vehicle.name}</strong><span>${vehicle.role}</span><small>Checked by the administrator and custodian</small></li>
        <li><span class="row-no">03</span><strong>${investors.name}</strong><span>${investors.role}</span></li>
        <li><span class="row-no">04</span><strong>${parties.operator.name}</strong><span>${parties.operator.role}</span></li>
      </ol>
    </div>
  </section>`;
}
