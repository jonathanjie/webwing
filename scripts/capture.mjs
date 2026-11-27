// Screenshots of the landing page for review. Needs the dev server (npm run dev).
// Usage: node scripts/capture.mjs [width] [height] [query ...]
//   node scripts/capture.mjs 1440 900 "t=6" "s=3.6" "s=5.6"
// Each query becomes one PNG in work/shots/. A query starting with "y=" scrolls to that page offset instead.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const [width = "1440", height = "900", ...queries] = process.argv.slice(2);
const base = process.env.WEBWING_URL ?? "http://127.0.0.1:4180/";
const outDir = new URL("../work/shots/", import.meta.url);
mkdirSync(outDir, { recursive: true });

// Use the Chrome for Testing already on this Mac when there is one (set CHROME_PATH to choose another).
const chromePath = process.env.CHROME_PATH ?? `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const browser = await chromium.launch({ executablePath: chromePath, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => message.type() === "error" && errors.push(message.text()));

for (const query of queries.length ? queries : ["t=6"]) {
  const scrollY = query.startsWith("y=") ? Number(query.slice(2)) : null;
  // The story reads ?s= on load and holds there; it still needs the section on screen to draw.
  await page.goto(`${base}?${scrollY === null ? query : "t=6"}`, { waitUntil: "networkidle" });
  if (query.startsWith("s=")) await page.evaluate(() => window.scrollTo(0, document.querySelector("#how-it-works").offsetTop));
  if (scrollY !== null) await page.evaluate((y) => window.scrollTo(0, y), scrollY);
  await page.waitForTimeout(1200);
  const file = new URL(`${width}-${query.replace(/[^a-z0-9.]+/gi, "_")}.png`, outDir);
  await page.screenshot({ path: file.pathname });
  console.log(file.pathname);
}
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
