import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { encodeFunctionData, erc20Abi } from "viem";
import { withLab } from "../../scripts/testnet/lab.mjs";
import record from "../../deployments/testnet/84532.json" with { type:"json" };

test("the local USDC app handles both investor and operations steps", { timeout:130000 }, async t => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  t.after(()=>browser.close());
  await withLab(async ({ url, wallets, client, report, request }) => {
    const page = await browser.newPage({viewport:{width:1380,height:980}});
    const errors = [];
    page.setDefaultTimeout(12000);
    page.on("pageerror",e=>errors.push(e.message));
    await page.addInitScript(()=>{
      Object.defineProperty(window,"ethereum",{get(){throw Error("Browser wallet accessed");}});
      window.addEventListener("eip6963:requestProvider",()=>{throw Error("External wallet discovery requested");});
    });
    await page.route("**/*", route=>{
      if(new URL(route.request().url()).origin === new URL(url).origin) return route.continue();
      errors.push("External network request");
      return route.abort();
    });
    const read = (n,asset=record.parameters.usdt) => client.readContract({
      address:asset, abi:erc20Abi, functionName:"balanceOf",args:[wallets[n].address],
    });
    const spender = record.contracts.CohortPool.address;
    const allowance = () => client.readContract({
      address:record.parameters.usdt, abi:erc20Abi, functionName:"allowance", args:[wallets[0].address,spender],
    });
    const button = name => page.getByRole("button",{name,exact:true});
    const text = s=>page.locator("main").getByText(s,{exact:false}).first().waitFor();
    const change = async step=>{
      await Promise.all([page.waitForEvent("load"),button(step).click()]);
      await page.locator("[data-wallet-label]").filter({hasText:/0x/}).waitFor();
    };
    const shot = async label=>{
      if(process.env.REHEARSAL_SHOTS) await page.screenshot({path:process.env.REHEARSAL_SHOTS+"/"+label+".png",fullPage:true});
    };
    const navigate = async name=> page.locator("a").filter({hasText:new RegExp("^"+name+"$")}).first().click();
    const subscribe = async (value="25000",partial=false)=>{
      await page.getByLabel("Amount in USDC",{exact:true}).fill(value);
      if (partial) await page.getByLabel(/Accept a partial/).check();
      await page.getByLabel(/I accept the pool/).check();
      await button("Subscribe").click();
    };
    const fits = async()=>{
      await page.evaluate(()=>document.fonts.ready);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),"viewport overflow");
      assert.doesNotMatch(await page.locator("body").innerText(),/\bUSDT\b|\bUSD\b/);
    };
    try {
      await page.goto(url);
      await text("Wallet balance: 150,000 USDC");
      await fits();
      await shot("subscribe");
      await page.locator("#ww-lab summary").click();
      const opening = page.waitForEvent("popup");
      await page.getByRole("link",{name:/Inspect current ledger/}).click();
      const ledger = await opening;
      ledger.setDefaultTimeout(7000);
      ledger.on("pageerror",e=>errors.push(e.message));
      await ledger.locator("#scope").filter({hasText:"Local wallet lab"}).waitFor();
      assert.match(await ledger.locator("#view").innerText(),/215,000\.00/);
      assert.equal(await ledger.locator("[data-source=base]").isVisible(),false);
      assert.equal(await ledger.locator("#drill").isVisible(),false);
      await page.locator("#ww-lab summary").click();
      // A wallet with an earlier approval can revoke it without making a deposit.
      await request({method:"eth_sendTransaction",params:[{
        from:wallets[0].address,to:record.parameters.usdt,
        data:encodeFunctionData({abi:erc20Abi,functionName:"approve",args:[spender,15000_000000n]}),
      }]});
      await page.reload();
      await text("Unused pool approval · 15,000 USDC");
      await button("Clear approval").click();
      await button("Clear approval").waitFor({state:"detached"});
      assert.equal(await allowance(),0n);
      await subscribe("150000");
      await text("The amount exceeds the room left");
      assert.equal(await allowance(),0n);
      await subscribe();
      await text("Accepted: 25,000 USDC");
      assert.equal(await page.getByLabel(/I accept the pool/).isChecked(),false);
      assert.equal(await page.getByLabel("Amount in USDC",{exact:true}).inputValue(),"");
      assert.equal(await read(0),125000_000000n);
      await ledger.locator("#refresh").click();
      await ledger.locator("#view").filter({hasText:"240,000.00"}).waitFor();
      await ledger.locator("[data-view=checks]").click();
      assert.match(await ledger.locator("#view").innerText(), /12 of 12 checks passed/);
      assert.equal((await report()).book.cashTransfers,3);
      if(process.env.REHEARSAL_SHOTS) await ledger.screenshot({path:process.env.REHEARSAL_SHOTS+"/checks.png",fullPage:true});
      await ledger.route("**/__replay/report",route=>route.fulfill({status:503}),{times:1});
      await ledger.locator("#refresh").click();
      await ledger.locator("#error").filter({hasText:"Refresh failed"}).waitFor();
      await ledger.locator("[data-view=summary]").click();
      assert.match(await ledger.locator("#view").innerText(),/240,000\.00/);
      await change("Fill target");
      await text("Locked in");
      await button("Claim pool tokens").first().click();
      await button("Claim pool tokens").first().waitFor({state:"detached"});
      assert.equal(await read(0,record.contracts.Glider.address),25000_000000n);
      await change("Confirm settlement");
      await text("In term");
      await navigate("Portfolio");
      await text("Tokens: 25,000");
      await page.getByLabel("Recipient address").fill(wallets[3].address);
      await page.getByLabel("Tokens",{exact:true}).fill("100");
      await button("Transfer").click();
      await text("Tokens: 24,900");
      assert.equal(await read(3,record.contracts.Glider.address),100_000000n);
      await fits();
      await shot("transfer");
      await navigate("Pool");
      await change("Fund 40% of principal");
      await text("Payment shortfall");
      await shot("partial");
      await button("Claim payment").first().click();
      await button("Claim payment").first().waitFor({state:"detached"});
      assert.equal(await read(0),134960_000000n);
      await change("Fund remaining amount");
      await text("Full payment funded");
      await button("Claim payment").first().click();
      await button("Claim payment").first().waitFor({state:"detached"});
      const factor = BigInt(record.parameters.factors[1]);
      assert.equal(await read(0),125000_000000n+24900_000000n*factor/10n**18n);
      await navigate("Activity");
      await text("Payment claimed");
      await text("Tokens sent");
      await fits();
      await shot("activity");
      await navigate("Pool");
      await page.selectOption("#lab-user","3");
      await button("Claim payment").first().click();
      await button("Claim payment").first().waitFor({state:"detached"});
      assert.equal(await read(3),100_000000n*factor/10n**18n);
      const paid = await report();
      assert.equal(paid.cash.difference,0n);
      assert.equal(paid.book.counts.Claimed,3);
      assert(paid.checks.every(c=>c.ok));
      await ledger.locator("#refresh").click();
      await ledger.locator("#view").filter({hasText:"350,000.00"}).waitFor();
      await ledger.locator("#error").waitFor({state:"hidden"});
      await ledger.locator("#stage").filter({hasText:"Redemption"}).waitFor();
      await change("Reset");
      await ledger.locator("#refresh").click();
      await ledger.locator("#view").filter({hasText:"215,000.00"}).waitFor();
      await ledger.close();
      await page.setViewportSize({width:390,height:890});
      await text("Wallet balance: 150,000 USDC");
      await fits();
      await shot("mobile");
      await page.selectOption("#lab-user","4");
      await text("Not eligible");
      assert(!await button("Subscribe").isVisible());
      await page.selectOption("#lab-user","0");
      await text("Wallet balance: 150,000 USDC");
      await subscribe("1000.000001");
      await text("Accepted: 1,000.000001 USDC");
      await change("Close below target");
      await text("Target missed");
      await button("Claim refund").first().click();
      await text("Accepted: 0 USDC");
      assert.equal(await read(0),150000_000000n);
      await fits();
      assert.equal((await report()).book.refunded,1000_000001n);
      await change("Reset");
      await page.setViewportSize({width:320,height:810});
      await subscribe("150000",true);
      await text("Accepted: 135,000 USDC");
      assert.equal(await page.locator('input[name="partial"]').isChecked(),false);
      await fits();
      assert.equal(await read(0),15000_000000n);
      assert.equal(await allowance(),0n);
      await change("Fail after 40% release");
      await text("Settlement failed");
      await button("Claim payment").first().click();
      await button("Claim payment").first().waitFor({state:"detached"});
      assert.equal(await read(0),96000_000000n);
      await change("Fund remaining amount");
      await button("Claim payment").first().click();
      await button("Claim payment").first().waitFor({state:"detached"});
      assert.equal(await read(0),150000_000000n);
      await fits();
      assert.equal((await report()).cash.difference,0n);
      assert.deepEqual(errors,[]);
    } catch(e) {
      console.error(errors, (await page.locator("body").innerText()).slice(-1100));
      await shot("error");
      throw e;
    } finally { await page.close(); }
  });
});

test("a wallet with two classes sends the submitted class and retains accrued payments", {timeout:80000}, async t=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  t.after(()=>browser.close());
  await withLab(async ({url,wallets,client,advance,report,request})=>{
    const address = i=>wallets[i].address;
    const cash = record.parameters.usdt;
    const {Kite,Flyer} = record.contracts;
    const balance = (i,asset=cash)=>client.readContract({address:asset,abi:erc20Abi,functionName:"balanceOf",args:[address(i)]});
    await advance("fill");
    await advance("confirm");
    for (const [from,asset,units] of [[1,Kite,200n],[2,Flyer,300n]]) {
      await request({method:"eth_sendTransaction",params:[{from:address(from),to:asset.address,
        data:encodeFunctionData({abi:erc20Abi,functionName:"transfer",args:[address(3),units*1000000n]})}]});
    }
    await advance("first");
    const page = await browser.newPage({viewport:{width:1024,height:980}});
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror",e=>errors.push(e.message));
    const select = i=>page.selectOption("#lab-user",String(i));
    const kite = page.locator('form[data-class="Kite"]');
    const flyer = page.locator('form[data-class="Flyer"]');
    const send = async (form,receiver,amount)=>{
      await form.locator("input[name=to]").fill(address(receiver));
      await form.locator("input[name=amount]").fill(amount);
    };
    const claim = async()=>{
      const button = page.getByRole("button",{name:"Claim payment"}).first();
      await button.click();
      await button.waitFor({state:"detached"});
    };
    try {
      await page.goto(url+"#/portfolio");
      await page.locator("[data-wallet-label]").filter({hasText:/0x/}).waitFor();
      await select(3);
      await send(kite,0,"100");
      await send(flyer,2,"250");
      await kite.getByRole("button",{name:"Transfer"}).click();
      await page.getByText("Tokens: 100",{exact:true}).waitFor();
      assert.equal(await balance(0,Kite.address),100_000000n);
      assert.equal(await balance(3,Flyer.address),300_000000n);
      assert.equal(await flyer.locator("input[name=amount]").inputValue(),"250");
      await claim();
      assert.equal(await balance(3),200_000000n);
      await select(2);
      await page.getByText("Tokens: 329,700",{exact:true}).waitFor();
      assert.equal(await flyer.locator("input[name=to]").inputValue(),"");
      assert.equal(await flyer.locator("input[name=amount]").inputValue(),"");
      await select(0);
      await page.getByText("Tokens: 100",{exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:"Claim payment"}).count(),0);
      await Promise.all([page.waitForEvent("load"),page.getByRole("button",{name:"Fund remaining amount"}).click()]);
      await claim();
      const [k,,f] = record.parameters.factors.map(BigInt);
      const accrued = 4n*10n**17n;
      // A holder carries fractions across classes. Round only after combining the
      // two remaining positions. Separate rounding here would lose one micro-USDC.
      const kiteGain = 100_000000n*(k-accrued);
      const flyerGain = 300_000000n*(f-accrued);
      const scale = 10n**18n;
      assert.equal(await balance(0),150000_000000n+kiteGain/scale);
      await select(3);
      await claim();
      const combined = (kiteGain+flyerGain)/scale;
      assert.equal(combined,kiteGain/scale+flyerGain/scale+1n);
      assert.equal(await balance(3),200_000000n+combined);
      assert((await report()).checks.every(c=>c.ok));
      assert.deepEqual(errors,[]);
    } finally { await page.close(); }
  });
});
