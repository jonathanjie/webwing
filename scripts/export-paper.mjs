// Export the white paper Markdown to styled HTML, PDF (Chromium print) and DOCX (LibreOffice).
// Usage: node scripts/export-paper.mjs docs/whitepaper/WebWing_White_Paper_v0.4.md outputs/whitepaper
//
// Layout follows the comparable RWA papers (Clearpool, Goldfinch): a minimal cover, numbered figures,
// a running footer with title, version and page number, and generous white space. Brand: Newsreader
// headings, IBM Plex Sans body, ink #1b2147 on white, amber #c8862a for capital, silk #f5f1e8 panels.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { marked } from "marked";
import { PDFDocument } from "pdf-lib";
import { chromium } from "playwright";

const [source, outDir] = process.argv.slice(2);
const root = resolve(".");
const sourceDir = dirname(resolve(source));
const name = basename(source, ".md");
mkdirSync(resolve(outDir, "figures"), { recursive: true });

// ---------------------------------------------------------------- content
const file = readFileSync(source, "utf8");
const front = Object.fromEntries([...(file.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "").matchAll(/^(\w+): "?([^"\n]*)"?$/gm)].map((m) => [m[1], m[2]]));
const title = front.title ?? "WebWing White Paper";
const label = front.label ?? "White Paper · Version 0.4";
const raw = file.replace(/^---[\s\S]*?---\n/, "");
// The cover carries the title block and the short notice; the body starts at the Summary.
const bodyMarkdown = raw.slice(raw.indexOf("## Summary"));
const notice = raw.match(/> \*\*Important notice\.\*\* (.*)/)[1];

// A no-break space keeps "36.5 %" and "18 % APY" on one line.
let body = marked.parse(bodyMarkdown).replace(/(\d) %/g, "$1\u00a0%");
// Part headings (# Part A …) open a new page.
body = body.replace(/<h1>(Part [AB]: [^<]+|Appendices)<\/h1>/g, '<h1 class="part">$1</h1>');
// The first bold paragraph of a section is its lead line.
body = body.replace(/(<h2[^>]*>[^<]+<\/h2>\s*)<p><strong>([^<]+)<\/strong><\/p>/g, '$1<p class="lead">$2</p>');
// Figures: markdown images become numbered figures. SVG goes inline (the page fonts apply); a PNG (the
// rendered presentation model) is linked from the source folder.
const figures = [];
body = body.replace(/<p><img src="([^"]+\.png)" alt="([^"]+)"><\/p>/g, (_, src, alt) => {
  const file = basename(src, ".png");
  copyFileSync(resolve(sourceDir, src), resolve(outDir, "figures", `${file}.png`));
  return `<figure data-figure="${file}" data-raster><img src="file://${resolve(sourceDir, src)}" alt=""><figcaption>${alt}</figcaption></figure>`;
});
body = body.replace(/<p><img src="([^"]+\.svg)" alt="([^"]+)"><\/p>/g, (_, src, alt) => {
  const svg = readFileSync(resolve(sourceDir, src), "utf8");
  figures.push({ file: basename(src, ".svg"), alt });
  return `<figure data-figure="${basename(src, ".svg")}">${svg}<figcaption>${alt}</figcaption></figure>`;
});
// Contents: every numbered section and appendix, in two columns, after the Summary.
const entries = [...body.matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)].map((m) => m[1]).filter((t) => t !== "Summary");
const contents = `<nav class="contents"><p class="aside-title">Contents</p><div class="toc">${entries.map((t) => `<p>${t}</p>`).join("")}</div></nav>`;
body = body.replace(/<h1 class="part">Part A/, `${contents}<h1 class="part first">Part A`);
// The "What this pool is not" block sits in a panel.
body = body.replace(/<p><strong>What this pool is not<\/strong><\/p>\s*(<ul>[\s\S]*?<\/ul>)/, '<aside class="not"><p class="aside-title">What this pool is not</p>$1</aside>');

const font = (pkg, file) => `file://${root}/node_modules/@fontsource/${pkg}/files/${file}`;
const cover = `<section class="cover">
  <img class="cover-art" src="file://${root}/docs/design/concepts/21-hero-flyer.jpg" alt="">
  <div class="cover-text">
    <p class="cover-label">${label}</p>
    <h1>WebWing</h1>
    <p class="cover-sub">Onchain access to project finance and private credit, starting with the SkyWeb Bond Pool</p>
    <p class="cover-date">26 November 2026 · Draft for review</p>
  </div>
  <p class="cover-notice"><strong>Important notice.</strong> ${notice}</p>
</section>`;

const css = `
@font-face { font-family: Newsreader; font-weight: 400; src: url(${font("newsreader", "newsreader-latin-400-normal.woff2")}); }
@font-face { font-family: Newsreader; font-weight: 600; src: url(${font("newsreader", "newsreader-latin-600-normal.woff2")}); }
@font-face { font-family: Newsreader; font-weight: 400; font-style: italic; src: url(${font("newsreader", "newsreader-latin-400-italic.woff2")}); }
@font-face { font-family: "IBM Plex Sans"; font-weight: 400; src: url(${font("ibm-plex-sans", "ibm-plex-sans-latin-400-normal.woff2")}); }
@font-face { font-family: "IBM Plex Sans"; font-weight: 600; src: url(${font("ibm-plex-sans", "ibm-plex-sans-latin-600-normal.woff2")}); }
@font-face { font-family: "IBM Plex Mono"; font-weight: 400; src: url(${font("ibm-plex-mono", "ibm-plex-mono-latin-400-normal.woff2")}); }
@page { size: A4; margin: 20mm 20mm 22mm 20mm; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 9.6pt/1.55 "IBM Plex Sans", Arial, sans-serif; color: #1b2147; background: #fff; }

.cover { position: relative; width: 210mm; height: 297mm; box-sizing: border-box; padding: 30mm 22mm 0; background: #f5f1e8; overflow: hidden; }
.cover-art { position: absolute; left: -30mm; top: 112mm; width: 255mm; }
.cover-text { position: relative; }
.cover-label { font: 400 9pt "IBM Plex Mono", monospace; letter-spacing: 0.14em; text-transform: uppercase; color: #565b7a; margin: 0 0 6mm; }
.cover h1 { font: 600 52pt/1 Newsreader, Georgia, serif; margin: 0 0 5mm; border: 0; padding: 0; }
.cover-sub { font: 400 17pt/1.3 Newsreader, Georgia, serif; max-width: 125mm; margin: 0 0 6mm; }
.cover-date { font: 400 9.5pt "IBM Plex Sans", sans-serif; color: #565b7a; margin: 0; }
.cover-notice { position: absolute; left: 22mm; right: 22mm; bottom: 18mm; margin: 0; padding-top: 4mm; border-top: 1pt solid #1b2147; font-size: 8.4pt; line-height: 1.5; color: #1b2147; }

h1.part { break-before: page; font: 600 26pt/1.1 Newsreader, Georgia, serif; margin: 0 0 14pt; padding-bottom: 8pt; border-bottom: 2pt solid #c8862a; }
h2 { font: 600 17pt/1.2 Newsreader, Georgia, serif; margin: 24pt 0 6pt; padding-top: 8pt; border-top: 1pt solid #1b2147; break-after: avoid; }
h1.part + h2 { margin-top: 0; padding-top: 0; border-top: 0; }
h3 { font: 600 10.5pt/1.3 "IBM Plex Sans", sans-serif; margin: 14pt 0 4pt; break-after: avoid; }
p, li { margin: 0 0 6pt; }
ol, ul { padding-left: 16pt; }
p.lead { break-after: avoid; font: 400 12.5pt/1.4 Newsreader, Georgia, serif; margin: 0 0 10pt; padding-left: 9pt; border-left: 2pt solid #c8862a; }
hr { display: none; }
table { width: 100%; border-collapse: collapse; margin: 6pt 0 12pt; font-size: 8.8pt; }
th { text-align: left; font-weight: 600; border-bottom: 1pt solid #1b2147; padding: 4pt 8pt 4pt 0; }
td { border-bottom: 0.5pt solid #ddd6c5; padding: 4.5pt 8pt 4.5pt 0; vertical-align: top; }
td:first-child { font-weight: 600; }
tr { break-inside: avoid; }
blockquote { margin: 6pt 0 12pt; padding: 7pt 10pt; background: #f5f1e8; border-left: 2pt solid #c8862a; }
blockquote p { margin: 0; }
code { font: 8.4pt "IBM Plex Mono", Menlo, monospace; }
aside.not { margin: 4pt 0 12pt; padding: 8pt 12pt 4pt; background: #f5f1e8; border-radius: 2pt; }
.aside-title { font: 400 8pt "IBM Plex Mono", monospace; letter-spacing: 0.12em; text-transform: uppercase; color: #565b7a; margin-bottom: 4pt; }
figure { margin: 8pt 0 14pt; padding: 10pt 0 0; border-top: 0.5pt solid #ddd6c5; break-inside: avoid; }
figure svg, figure img { width: 100%; height: auto; display: block; }
figure { border-top: 0; padding-top: 0; }
h1.part.first { break-before: auto; margin-top: 18pt; }
nav.contents { break-inside: avoid; margin: 14pt 0 0; padding-top: 8pt; border-top: 0.5pt solid #ddd6c5; }
nav.contents .toc { columns: 2; column-gap: 18pt; font-size: 9pt; }
nav.contents .toc p { margin: 0 0 3pt; }
figcaption { margin-top: 6pt; font: 400 8pt "IBM Plex Mono", monospace; letter-spacing: 0.06em; color: #565b7a; }
`;

const page = (inner) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title} v0.4</title><style>${css}</style></head><body>${inner}</body></html>`;
const htmlPath = resolve(outDir, `${name}.html`);
writeFileSync(htmlPath, page(cover + body));
const coverPath = resolve(outDir, "cover.tmp.html");
writeFileSync(coverPath, page(cover).replace("</style>", "@page { size: A4; margin: 0 }</style>"));
const bodyPath = resolve(outDir, "body.tmp.html");
writeFileSync(bodyPath, page(body));

// ---------------------------------------------------------------- PDF
const chromePath = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const browser = await chromium.launch({ executablePath: chromePath });
const tab = await browser.newPage({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 2 });
await tab.goto(`file://${coverPath}`, { waitUntil: "networkidle" });
const coverPdf = await tab.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
await tab.goto(`file://${bodyPath}`, { waitUntil: "networkidle" });
const bodyPdf = await tab.pdf({
  format: "A4",
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: "<span></span>",
  footerTemplate: `<div style="width:100%;font:6.5pt Arial;color:#565b7a;padding:0 20mm;display:flex;justify-content:space-between"><span>${title} · Version 0.4 · 26 November 2026</span><span class="pageNumber"></span></div>`,
  margin: { top: "20mm", bottom: "22mm", left: "20mm", right: "20mm" },
});
const merged = await PDFDocument.create();
for (const bytes of [coverPdf, bodyPdf]) {
  const part = await PDFDocument.load(bytes);
  for (const p of await merged.copyPages(part, part.getPageIndices())) merged.addPage(p);
}
merged.setTitle(`${title} v0.4`);
writeFileSync(resolve(outDir, `${name}.pdf`), await merged.save());
// The site serves the papers from site/public/papers under a lowercase slug ("webwing-white-paper-v0.4.pdf").
mkdirSync(resolve(root, "site/public/papers"), { recursive: true });
copyFileSync(resolve(outDir, `${name}.pdf`), resolve(root, "site/public/papers", `${name.toLowerCase().replace(/_/g, "-")}.pdf`));

// ---------------------------------------------------------------- DOCX
// LibreOffice drops inline SVG, so each figure becomes a PNG for the Word file.
for (const { file } of figures) {
  // Raster figures are already PNG files; only the inline SVG figures need a screenshot.
  await tab.locator(`figure[data-figure="${file}"] svg`).screenshot({ path: resolve(outDir, "figures", `${file}.png`) });
}
await browser.close();
const docxBody = body.replace(/<figure data-figure="([^"]+)"(?: data-raster)?>[\s\S]*?<figcaption>([^<]+)<\/figcaption><\/figure>/g, (_, file, alt) => {
  // Inline the PNG as data so LibreOffice embeds it rather than linking a file beside the document.
  const png = readFileSync(resolve(outDir, "figures", `${file}.png`)).toString("base64");
  return `<p><img src="data:image/png;base64,${png}" alt="${alt}" width="600"></p><p><em>${alt}</em></p>`;
});
const docxCover = `<h1>${title}</h1><p><strong>Onchain access to project finance and private credit, starting with the SkyWeb Bond Pool</strong></p><p>Version 0.4 · 26 November 2026 · Draft for review</p><blockquote><p><strong>Important notice.</strong> ${notice}</p></blockquote>`;
const docxHtmlPath = resolve(outDir, `${name}.docx.html`);
writeFileSync(docxHtmlPath, page(docxCover + docxBody));
const soffice = "/Applications/LibreOffice.app/Contents/MacOS/soffice";
execFileSync(soffice, ["--headless", "--infilter=HTML (StarWriter)", "--convert-to", "docx:MS Word 2007 XML", "--outdir", resolve(outDir, "docx-tmp"), docxHtmlPath], { stdio: "ignore" });
copyFileSync(resolve(outDir, "docx-tmp", `${name}.docx.docx`), resolve(outDir, `${name}.docx`));
// Remove the intermediate files; keep the HTML, PDF, DOCX and figure PNGs.
for (const temp of [coverPath, bodyPath, docxHtmlPath, resolve(outDir, "docx-tmp")]) rmSync(temp, { recursive: true, force: true });
console.log(`wrote ${outDir}/${name}.{html,pdf,docx}`);
