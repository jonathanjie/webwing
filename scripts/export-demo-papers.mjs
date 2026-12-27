// Render the public demo edition and replace old download targets with retirement notices.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { marked } from "marked";
import { PDFDocument } from "pdf-lib";
import { chromium } from "playwright";

const root = resolve(import.meta.dirname, "..");
const out = resolve(root, "site/public/papers");
mkdirSync(out, { recursive: true });
const file = (path) => readFileSync(resolve(root, path));
const mark = file("site/public/favicon.svg").toString().replace("<svg ", '<svg aria-hidden="true" width="40" height="40" ');
const url = "https://webwing.jon-marinachain.chatgpt.site";
const fonts = [
  ["Serif", "newsreader", 500],
  ["Sans", "ibm-plex-sans", 400],
  ["Sans", "ibm-plex-sans", 600],
  ["Mono", "ibm-plex-mono", 500],
].map(([family, font, weight]) => {
  const data = file(`node_modules/@fontsource/${font}/files/${font}-latin-${weight}-normal.woff2`).toString("base64");
  return `@font-face{font-family:WW${family};font-weight:${weight};src:url(data:font/woff2;base64,${data}) format("woff2")}`;
}).join("\n");
const css = `
${fonts}
@page { size:A4; margin:0 }
* { box-sizing:border-box }
html,body { margin:0; padding:0; color:#1b2147; font: 11.7pt/1.48 WWSans; font-variant-numeric:tabular-nums; }
section { width:210mm; height:296.8mm; background:#fcfbf8; position:relative; padding:14mm 17mm; break-after:page; }
section:last-child { break-after:auto }
header,footer,.index { font:500 9pt/1.4 WWMono; letter-spacing:.08em; text-transform:uppercase; }
header,footer { display:flex; align-items:center; justify-content:space-between; }
header { border-bottom:1.5px solid; padding-bottom:12px; }
header b { display:flex; align-items:center; gap:11px; font:500 23pt/1 WWSerif; letter-spacing:-.9px; text-transform:none; }
footer { position:absolute; bottom:12mm; left:17mm; right:17mm; padding-top:12px; border-top:1px solid #c9c0ac; color:#404768; }
.index { margin:28px 0 13px; display:flex; align-items:center; gap:12px; color:#3b4373; }
.index:after { content:""; height:9px; flex:1; background:repeating-linear-gradient(90deg,#a1a4b2 0 1px,transparent 1px 12px); }
h1,h2 { font:500 31pt/1.06 WWSerif; letter-spacing:-.03em; margin:0; text-wrap:balance }
h2 { margin:23px 0 9px; font-size:18pt; line-height:1.15; letter-spacing:-.018em; }
p { margin:0 0 13px; text-wrap:pretty; }
h1+p { color:#464c6e; font-size:13.2pt; margin:14px 0 20px; line-height:1.45; }
strong { font-weight:600 }
table { width:100%; border-collapse:collapse; font-size:10.9pt; line-height:1.36; margin:12px 0 18px; }
td,th { padding:9px 10px; text-align:left; border-bottom:1px solid #ddd6c5; vertical-align:top; }
th { color:#fcfbf8; background:#1b2147; font-weight:600; }
td:first-child { font-weight:600; min-width:10em }
table:has(th:nth-child(4)) td:first-child { min-width:6em }
tbody tr:nth-child(even) { background:#f5f1e8 }
ol { padding:0 0 0 28px; margin:11px 0 20px; }
li { padding-left:6px; margin-bottom:12px; }
li::marker { font:500 10.4pt WWMono; color:#3b4373; }
blockquote { margin:20px 0; padding:15px 18px; background:#f1ede4; border-left:3px solid #1b2147; }
blockquote p { margin:0 }
a { text-decoration:underline; color:inherit; text-underline-offset:3px; font-weight:600 }
`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage();
await page.emulateMedia({media:"print"});
async function publish({ kind, slug, source, chapters, edition }) {
  const sheets = source.trim().split(/\n---\n/);
  assert.equal(sheets.length, chapters.length);
  const title = `WebWing | ${kind} · ${edition}`;
  const html = sheets.map((sheet, i) => `<section>
    <header><b>${mark}WebWing</b>${kind} · ${edition}</header>
    <main><div class="index">0${i+1} / ${chapters[i]}</div>${marked.parse(sheet.trim())}</main>
    <footer><span>Simulation only · No investments open</span><span>27 Dec 2026 &nbsp; / &nbsp; ${i+1} of ${sheets.length}</span></footer>
  </section>`).join("");
  await page.setContent(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>${css}</style></head><body>${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  const gaps = await page.evaluate(() => Array.from(document.querySelectorAll("section"), section =>
    Math.floor(section.querySelector("footer").getBoundingClientRect().top - section.querySelector("main").getBoundingClientRect().bottom)));
  console.log(slug, "clearance in CSS pixels", gaps);
  assert.ok(gaps.every(gap=>gap>=16), "Body text is too close to the footer");
  const bytes = await page.pdf({printBackground:true, preferCSSPageSize:true, tagged:true, outline:true});
  const pdf = await PDFDocument.load(bytes, {updateMetadata:false});
  assert.equal(pdf.getPageCount(), sheets.length);
  writeFileSync(resolve(out, slug), bytes);
}
try {
  for (const [kind, name, chapters] of [
    ["White paper", "White_Paper", ["Structure", "Lifecycle", "Pricing", "Claims and losses", "Open decisions"]],
    ["Litepaper", "Litepaper", ["Walkthrough", "Examples and risks"]],
  ]) {
    const base = "webwing-" + name.toLowerCase().replaceAll("_", "-");
    const slug = base + "-v0.5.pdf";
    const source = file(`docs/whitepaper/WebWing_${name}_v0.5.md`).toString();
    await publish({ kind, slug, source, chapters, edition:"Demo v0.5" });
    await publish({ kind, slug:base+"-v0.4.pdf", chapters:["Document update"], edition:"v0.4 retired", source:`
# This edition has been retired

WebWing has replaced the v0.4 ${kind.toLowerCase()} for its public demo. The current edition explains the simulated dates, returns, risks and limits of the example.

> **No investments are open.** No real funds or wallet are needed. Never send money to take part in the demonstration.

## Current edition

[Read the ${kind.toLowerCase()} · v0.5 PDF](${url}/papers/${slug})

[Explore the product guide](${url}/guide/)
` });
  }
} finally { await browser.close(); }
