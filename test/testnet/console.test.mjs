import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { html, serve } from "../../scripts/testnet/console.mjs";
import { rehearse } from "../../scripts/testnet/rehearse.mjs";
import { json } from "../../scripts/testnet/read.mjs";

test("render the public report when supplied and replay the local scenarios without a wallet", { timeout: 90000 }, async t => {
  const rehearsals = await rehearse();
  assert.equal(rehearsals.length, 23);
  assert.equal(new Set(rehearsals.map(r=>r.stage)).size,7);
  assert.equal(rehearsals.find(r=>r.id==="paid").cash.surplus,10000002n);
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  t.after(()=>browser.close());
  const errors = [];
  const page = await browser.newPage({acceptDownloads:true});
  page.on("pageerror", err => errors.push(err.message));
  await page.addInitScript(()=>Object.defineProperty(window,"ethereum",{get(){throw new Error("Read-only report tried to access a wallet");}}));
  const documentUrl = "https://local.test/";
  // Use the actual locally generated file, or a fresh offline rehearsal with no public requests.
  const report = process.env.WEBWING_REPORT ? readFileSync(process.env.WEBWING_REPORT,"utf8") : html({rehearsals});
  await page.route("**/*", async route => {
    if (route.request().url()===documentUrl) return route.fulfill({body:report,contentType:"text/html"});
    errors.push("Unexpected external request");return route.abort();
  });
  await page.goto(documentUrl);
  await page.evaluate(()=>document.fonts.ready);
  if (await page.locator("[data-source=base]").isVisible()) {
    await page.locator("[data-source=base]").click();
    assert.match(await page.locator("#scope").innerText(),/BASE SEPOLIA/i);
    assert.equal(await page.locator("#drill").isVisible(),false);
    const setupTab = page.locator("[data-view=setup]");
    if (await setupTab.isVisible()) {
      const setup = await page.evaluate(()=>JSON.parse(document.getElementById("measurements").textContent).base.setup);
      assert.equal(await setupTab.getAttribute("aria-pressed"),"true");
      assert.equal(await page.locator(".holders tbody tr").count(),3);
      const account = page.locator(".fundingAddress .address a");
      const waiting = setup.needed!==null && BigInt(setup.needed)>0n;
      assert.equal(await account.isVisible(),waiting);
      if (waiting) assert.equal(await account.getAttribute("href"),"https://base-sepolia.blockscout.com/address/"+setup.fundingWallet);
      const execution = await page.evaluate(()=>JSON.parse(document.getElementById("measurements").textContent).base.execution);
      if (execution) {
        assert.equal(await setupTab.innerText(),"Settlement");
        assert.equal(waiting,false);
        const trail = Object.values(execution.transactions).map(t=>t.hash);
        assert.equal(trail.length,11);
        assert.equal(execution.escrowAtConfirmation,"0");
        assert.deepEqual(await page.locator(".receiptTrail a").evaluateAll(links=>links.map(a=>a.href)),
          trail.map(hash=>"https://base-sepolia.blockscout.com/tx/"+hash));
        assert.match(await page.locator("#view").innerText(),/350,000.00 test USDC released/);
        assert.match(await page.locator("#view").innerText(),/379,488.361206/);
        for (const width of [320,390,401,540,550,720,801,810,1024,1440]) {
          await page.setViewportSize({width,height:890});
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        }
        const delivery = page.waitForEvent("download");
        await page.click("#download");
        const csv = readFileSync(await (await delivery).path(),"utf8").trimEnd().split(/\r?\n/);
        assert.deepEqual(csv.slice(1).map(line=>line.split(",")[4]),trail);
        assert.equal(csv.at(-1).split(",")[6],execution.finality);
        await page.click("#toggleReceipts");
      }
      const hashes = Object.values(setup.transactions).map(t=>t.hash);
      assert.equal(hashes.length,6);
      assert.deepEqual(await page.locator(".receiptTrail a").evaluateAll(links=>links.map(a=>a.href)),
        hashes.map(hash=>"https://base-sepolia.blockscout.com/tx/"+hash));
      for (const width of [320,390,401,540,550,720,810,1024,1440]) {
        await page.setViewportSize({width,height:890});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
      const ready = page.waitForEvent("download");
      await page.click("#download");
      const lines = readFileSync(await (await ready).path(),"utf8").trimEnd().split(/\r?\n/);
      assert.equal(lines.length,7);
      assert.deepEqual(lines.slice(1).map(line=>line.split(",")[4]),hashes);
      assert.equal(lines.at(-1).split(",")[6],"0");
      if (execution) {
        await page.click("#toggleReceipts");
        assert.equal(await page.locator(".receiptTrail a").count(),11);
      }
    }
    const receiptTab = page.locator("[data-view=receipt]");
    if (await receiptTab.isVisible()) {
      if (await setupTab.isVisible()) await receiptTab.click();
      const receipt = await page.evaluate(()=>JSON.parse(document.getElementById("measurements").textContent).base.receipt);
      assert.equal(await receiptTab.getAttribute("aria-pressed"),"true");
      assert.match(await page.locator(".receiptSum").innerText(), /1,000\.00 test USDC/);
      const hashes = Object.values(receipt.transactions).map(t=>t.hash);
      assert.equal(hashes.length,6);
      assert.deepEqual(await page.locator(".receiptTrail a").evaluateAll(links=>links.map(a=>a.href)),
        hashes.map(hash=>"https://base-sepolia.blockscout.com/tx/"+hash));
      for (const width of [320,390,720,810,1024,1440]) {
        await page.setViewportSize({width,height:890});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
      const ready = page.waitForEvent("download");
      await page.click("#download");
      const file = await ready;
      const lines = readFileSync(await file.path(),"utf8").trimEnd().split(/\r?\n/);
      assert.equal(lines.length,7);
      assert.deepEqual(lines.slice(1).map(line=>line.split(",")[4]),hashes);
      assert.equal(lines.at(-1).split(",")[8],"1000.00");
    }
    await page.getByRole("button",{name:"Local rehearsal"}).click();
    assert.equal(await receiptTab.isVisible(),false);
    assert.equal(await setupTab.isVisible(),false);
  }
  const prepared = await page.locator("#path option").filter({hasText:"Cohort 1 settlement"}).count();
  if (prepared) {
    await page.click("[data-source=base]");
    await page.click("[data-view=setup]");
    await page.click("#replayIssue");
    assert.equal(await page.locator("#path").inputValue(),"Cohort 1 settlement");
    assert.equal(await page.locator("#scenario").inputValue(),"issue-start");
    assert.equal(await page.locator("#scenario option").count(),11);
    assert.match(await page.locator("#view").innerText(),/349,000/);
    const states = await page.evaluate(()=>JSON.parse(document.getElementById("measurements").textContent).rehearsals.filter(s=>s.settlement));
    assert.equal(states.length,11);
    for (const [i,s] of states.entries()) {
      assert.equal(s.local,true);
      assert.equal(s.chainId,31337);
      assert.equal(s.info.totalAccepted,i<3?"1000000000":i<5?"50000000000":"350000000000");
      assert.equal(s.info.totalMinted,i<6?"0":"350000000000");
      assert.equal(s.settlement.recipient,i<9?"0":"350000000000");
      assert.equal(s.info.stage,i<5?0:i<10?2:4);
      assert.equal(s.settlement.gliderApproval,i===2?"49000000000":"0");
      assert.equal(s.settlement.flyerApproval,i===4?"300000000000":"0");
      assert.equal(s.cash.difference,"0");
      assert(s.checks.every(c=>c.ok));
    }
    await page.selectOption("#scenario","issue-confirm");
    assert.match(await page.locator("#view").innerText(),/182-day/);
    assert.equal(await page.locator("#next").isDisabled(),true);
    await page.click("[data-source=base]");
    assert.equal(await page.locator("[data-view=setup]").getAttribute("aria-pressed"),"true");
    await page.click("[data-source=local]");
  }
  for (const width of [320,390,660,768,960,1024,1440]) {
    await page.setViewportSize({width,height:890});
    const verified = await page.evaluate(()=>{
      const seen = new Set(), issues = [];
      const path = document.getElementById("path");
      const select = document.getElementById("scenario");
      for (const route of path.options) {
        path.value=route.value;
        path.dispatchEvent(new Event("change"));
        for (const point of select.options) {
          select.value=point.value;
          select.dispatchEvent(new Event("change"));
          seen.add(point.value);
          for (const tab of document.querySelectorAll("[data-view]:not([hidden])")) {
            tab.click();
            if (document.documentElement.scrollWidth>innerWidth||!document.querySelector("#view h2")||
              document.getElementById("view").textContent.match(/undefined|NaN|USDT/)||
              document.querySelector("#view a[href]")) {
              issues.push([point.value,tab.dataset.view,document.documentElement.scrollWidth]);
            }
          }
        }
      }
      return {count:seen.size,issues:issues.slice(0,8)};
    });
    assert.equal(verified.count,prepared ? 34 : 23);
    assert.deepEqual(verified.issues,[],String(width));
  }
  await page.selectOption("#path","Full repayment");
  await page.selectOption("#scenario","paid");
  await page.locator("[data-view=cash]").click();
  assert.match(await page.locator("#view").innerText(),/379,221\.753535/);
  const saved = page.waitForEvent("download");
  await page.locator("#download").click();
  const file = await saved;
  assert.match(file.suggestedFilename(),/webwing-paid-/);
  const csv = readFileSync(await file.path(),"utf8");
  assert.match(csv,/Net cash,10\.000002/);
  assert.match(csv,/Payments to holders,-379221\.753535/);
  await page.click("#next");
  assert.match(await page.locator("#alerts").innerText(),/timelock/);
  await page.click("#next");
  assert.equal(await page.locator("#next").isDisabled(),true);
  assert.equal(await page.locator("#stage").innerText(),"Resolved");
  await page.click("#back");
  await page.click("#jump");
  assert.equal(await page.locator("[data-view=checks]").getAttribute("aria-pressed"),"true");
  assert.deepEqual(errors,[]);
});

test("the loopback viewer accepts only its two read routes and cannot submit transactions",async t=>{
  const server = serve({ base:{ height:1n },rehearsals:[] }, async()=>{throw new Error("No RPC during tests")});
  t.after(()=>server.close());
  await once(server,"listening");
  const url = "http://127.0.0.1:"+server.address().port;
  assert.equal((await fetch(url+"/snapshot")).status,200);
  assert.equal((await fetch(url+"/snapshot",{method:"POST"})).status,403);
  assert.equal((await fetch(url+"/other")).status,404);
  assert.equal(await (await fetch(url+"/snapshot")).text(),json({height:1n}));
});
