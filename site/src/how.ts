import { mountPage } from "./layout";
import { wingElevation, glyph } from "./icons";
import { cents, usdt } from "./app/format";
import { pool, redemption } from "./app/data";
import "./styles/how.css";

const principal = 10_000;
const amount = usdt.format(principal);
const target = usdt.format(pool.target);
const example = redemption(principal);
const outcomes = [
  {
    id: "full", label: "Full funding", result: "Payment at maturity",
    total: example.total, basis: "12% target APY", time: "Six months",
    steps: [
      ["The pool reaches its target", `Your ${amount} USDT stays in escrow until the pool reaches ${target} USDT. Subscriptions close and the fund issues Kite tokens for your holding.`],
      ["The fund buys bonds", "The administrator confirms settlement after the fund purchases the bonds. The six-month term starts on the investment value date."],
      ["The issuer repays the fund", `The pool receives enough cash to fund the target. At month six you can claim your principal plus ${cents.format(example.earned)} USDT.`],
    ],
    note: "The annual rate is compounded over half a year. This scenario assumes full funding and no fees.",
  },
  {
    id: "missed", label: "Target missed", result: "Refund from escrow",
    total: principal, basis: "No return", time: "After the deadline",
    steps: [
      ["Subscriptions stay in escrow", `You place ${amount} USDT in the demo pool. Subscribers cannot cancel before the deadline.`],
      ["The deadline passes", `The pool has less than ${target} USDT. It never locks in. No bonds are purchased and no tokens are issued.`],
      ["You claim a refund", `You can request your ${amount} USDT from escrow. The amount is credited back to your sample wallet without interest.`],
    ],
    note: "Because the pool never reached its target, the investment term never started.",
  },
  {
    id: "failed", label: "Settlement fails", result: "Initial recovery",
    total: principal * .6, basis: "60% still in escrow", time: "After settlement fails",
    steps: [
      ["The pool locks in", `The pool reaches ${target} USDT. Your ${amount} USDT is part of the locked total. A missed-target refund is no longer available.`],
      ["The purchase fails", "In this example, the fund releases 40% of the cash but the bond purchase fails to settle. The remaining 60% is still in escrow."],
      ["You recover part of the principal", "The cash left in escrow covers 6,000 USDT of your position. Later recoveries could cover more. Funds already released could be lost."],
    ],
    note: "Only principal is due after failed settlement. A full recovery is uncertain.",
  },
  {
    id: "loss", label: "Maturity shortfall", result: "Payment at maturity",
    total: principal * .6, basis: "60% recovery", time: "Six months",
    steps: [
      ["The pool reaches its target", `The fund accepts your ${amount} USDT and issues Kite tokens after lock-in. The bond purchase settles.`],
      ["The issuer pays less than expected", "At maturity, collections cover only 60% of principal in this example. No cash is available for a return."],
      ["Your claim reflects the cash available", "At month six you can claim 6,000 USDT. If no more cash is recovered, 4,000 USDT of principal is lost."],
    ],
    note: "The recovery rate is illustrative. In a total loss, there may be nothing to claim.",
  },
] as const;

const roles = [
  ["Bond issuer", "Owes principal and interest to the fund under the bond terms."],
  ["Fund and manager", "The fund holds the bonds. SkyWeb manages the example pool. An administrator and custodian would verify settlement and reconcile the records."],
  ["Token holders", "Hold a claim under the fund terms. A token alone does not establish direct ownership of a bond. Transfers require eligible recipients and a buyer may be unavailable."],
  ["WebWing", "Provides the software and records. WebWing and SkyWeb share a development team."],
];
const app = mountPage({ root: "../", current: "how-it-works/", main: `
  <section class="how-head dark"><div class="wrap">
    <div><p class="label overline">SkyWeb Bond Pool · Demo</p>
      <h1>How the pool works</h1>
      <p>Follow ${amount} simulated USDT through four possible outcomes. All figures are examples. Investments are closed.</p>
    </div>${wingElevation()}
  </div></section>
  <section class="walkthrough wrap" aria-label="Worked example">
    <div class="outcomes" role="group" aria-label="Choose an outcome">
      ${outcomes.map(o => `<button type="button" data-case="${o.id}" aria-controls="case-content">${o.label}</button>`).join("")}
    </div>
    <div id="case-content" aria-live="polite" aria-atomic="true"></div>
    <p class="illustration-note">${glyph("info")}<span>Each example assumes one token per accepted USDT, no fees and no transfers. There is no assured minimum payment. You could lose all your principal.</span></p>
  </section>
  <section class="responsibilities">
    <div class="wrap spread"><div class="intro"><p class="label overline">Responsibilities</p>
    <h2>Who owes what?</h2><p>Fund documents, fees, custody, eligibility and payment terms still need approval before a live offer.</p>
    <a class="text-link" href="../guide/">Read the guide</a></div>
    <dl class="roles">${roles.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></div>
  </section>` });

const choices = Array.from(app.querySelectorAll<HTMLButtonElement>("[data-case]"));
function display(id: string) {
  const scenario = outcomes.find(o => o.id === id) ?? outcomes[0];
  const net = scenario.total - principal;
  const change = net > 0 ? "+" : net < 0 ? "−" : "";
  choices.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.case === scenario.id)));
  app.querySelector("#case-content")!.innerHTML = `
    <ol class="cash-steps">${scenario.steps.map(([title,text]) =>
      `<li><h2>${title}</h2><p>${text}</p></li>`).join("")}</ol>
    <aside class="case-summary" aria-label="Illustrative amounts">
      <h2 class="label">${scenario.result}</h2>
      <p class="payout"><span data-payout>${cents.format(scenario.total)}</span> USDT</p>
      <dl><div><dt>Initial amount</dt><dd>${cents.format(principal)} USDT</dd></div>
        <div><dt>Assumption</dt><dd>${scenario.basis}</dd></div>
        <div><dt>Timing</dt><dd>${scenario.time}</dd></div>
        <div><dt>Net change</dt><dd class="${net < 0 ? "negative" : net > 0 ? "positive" : ""}">${change}${cents.format(Math.abs(net))} USDT</dd></div>
      </dl>
      <p>${scenario.note}</p>
      <a class="button button-primary" href="../app/">Explore the demo pool</a>
    </aside>`;
}
choices.forEach(button => button.addEventListener("click", () => display(button.dataset.case!)));
display("full");
