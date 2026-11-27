// Clicks through subscribe, refund, transfer and claim on demo data and checks the figures and the ledger.
import { chromium } from "playwright";

const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const BASE = "http://127.0.0.1:4180/app/";
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

const setStage = (id) =>
  page.evaluate((value) => {
    const select = document.querySelector("[data-stage-select]");
    select.value = value;
    select.dispatchEvent(new Event("change"));
  }, id);
const mainText = () => page.evaluate(() => document.querySelector("main").innerText);
const pause = (ms) => page.waitForTimeout(ms);

await page.goto(BASE);
await page.evaluate(() => localStorage.clear());
await page.reload();

// Subscribe 30,000 USDT: Glider.
await page.click("[data-wallet]");
await page.fill("[data-amount]", "30000");
await page.check("[data-accept]");
await page.click("[data-submit]");
await pause(1600);
console.log("subscribe:", (await mainText()).match(/30,000 USDT is in escrow[^\n]*/)?.[0] ?? "NOT FOUND");

// Missed target: refund.
await setStage("missed");
await pause(200);
await page.click('button:has-text("Claim refund")');
await pause(1600);
console.log("refund:", (await page.evaluate(() => document.querySelector(".stage-card")?.innerText ?? "NO CARD")).replace(/\n/g, " | "));

// Month 3: transfer 5,000 Glider tokens.
await setStage("term");
await page.goto(`${BASE}#/portfolio`);
await pause(200);
await page.click('main button:has-text("Transfer")');
const inputs = await page.$$("main input");
await inputs[0].fill("0x1111111111111111111111111111111111111111");
await inputs[1].fill("5000");
const buttons = await page.$$eval("main button", (all) => all.map((b) => b.textContent.trim()));
console.log("buttons in transfer form:", buttons.join(" | "));
await page.click('main button:has-text("Continue")');
await pause(200);
console.log("confirm step:", (await mainText()).match(/0x1111[^\n]*/)?.[0] ?? "NOT FOUND");
await page.click('main button:has-text("Confirm")');
await pause(1700);
console.log("after transfer:", (await mainText()).match(/Tokens\s+[\d,]+/)?.[0] ?? "NOT FOUND");

// Month 6: claim the payment on the pool page.
await setStage("matured");
await page.goto(`${BASE}#/`);
await pause(200);
await page.click('button:has-text("Claim payment")');
await pause(1700);
const claimButtons = await page.$$eval('button:has-text("Claim payment")', (all) => all.length);
console.log("claim:", /Paid/.test(await mainText()) ? "Paid shown" : "NO paid state", "| claim buttons left:", claimButtons);

await page.goto(`${BASE}#/activity`);
await pause(200);
console.log("activity:\n" + (await page.evaluate(() => document.querySelector("main table")?.innerText ?? "NO TABLE")));
await page.reload();
await pause(300);
console.log("kept after reload:", /Payment claimed/.test(await mainText()));
console.log(errors.length ? `ERRORS: ${errors.join("; ")}` : "no page errors");
await browser.close();
