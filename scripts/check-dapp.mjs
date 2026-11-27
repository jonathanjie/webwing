// Visits every demo stage on every app route at 1440 and 390 px. Reports console errors, horizontal scroll,
// banned words in the rendered text, and saves screenshots to work/dapp-shots.
import { existsSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
const BASE = "http://127.0.0.1:4180/app/";
const STAGES = ["subscribing", "missed", "locked", "term", "matured", "blackswan"];
const ROUTES = ["#/", "#/portfolio", "#/activity"];
// Public copy rules, plus the confidential ones in private/banned-words.json (local only, never published).
const PRIVATE_RULES = new URL("../private/banned-words.json", import.meta.url);
const privateBanned = existsSync(PRIVATE_RULES) ? JSON.parse(readFileSync(PRIVATE_RULES, "utf8")).banned.map(({ pattern, flags }) => new RegExp(pattern, flags)) : [];
const BANNED = [/guarantee/i, /\bPreview\b/, /\bProposed\b/, ...privateBanned];
const browser = await chromium.launch({ executablePath: process.env.HOME + "/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" });
const problems = [];
for (const width of [1440, 390]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.on("console", (m) => m.type() === "error" && problems.push(`${width} console: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`${width} pageerror: ${e.message}`));
  await page.goto(BASE);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  for (const stage of STAGES) {
    for (const route of ROUTES) {
      await page.goto(BASE + route);
      await page.evaluate(([s]) => {
        const sel = document.querySelector("[data-stage-select]");
        if (sel.value !== s) { sel.value = s; sel.dispatchEvent(new Event("change")); }
      }, [stage]);
      await page.waitForTimeout(250);
      const scroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (scroll > 0) problems.push(`${width} ${stage} ${route}: horizontal scroll ${scroll}px`);
      const text = await page.evaluate(() => document.body.innerText);
      for (const re of BANNED) if (re.test(text)) problems.push(`${width} ${stage} ${route}: banned ${re}`);
      const name = `${width}-${stage}-${route.replace(/[#/]/g, "") || "pool"}.png`;
      await page.screenshot({ path: `work/dapp-shots/${name}`, fullPage: width === 390 ? false : false });
    }
  }
  await page.close();
}
await browser.close();
console.log(problems.length ? problems.join("\n") : "No problems");
