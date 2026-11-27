// Screenshot one section of the landing page at a given width.
// Usage: node scripts/section.mjs <css selector> <width> <height> <out name> [reduced]
import { chromium } from "playwright";

const [selector = ".parties", width = "1440", height = "900", name = "section", reduced] = process.argv.slice(2);
const chromePath = process.env.CHROME_PATH ?? `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const browser = await chromium.launch({ executablePath: chromePath });
const context = await browser.newContext({ viewport: { width: Number(width), height: Number(height) }, reducedMotion: reduced ? "reduce" : "no-preference" });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(process.env.WEBWING_URL ?? "http://127.0.0.1:4180/?t=6", { waitUntil: "networkidle" });
await page.evaluate((s) => document.querySelector(s).scrollIntoView(), selector);
await page.waitForTimeout(900);
await page.locator(selector).screenshot({ path: new URL(`../work/shots/${name}.png`, import.meta.url).pathname });
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
await browser.close();
