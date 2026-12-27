/** From a fork of the eligibility block, compare the app's two calls to the actual public inputs. */
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { chromium } from "playwright";
import { createPublicClient, erc20Abi, getAddress, http, toHex } from "viem";
import { baseSepolia } from "viem/chains";
import { startAnvil } from "../../e2e/anvil.ts";
import record from "../../deployments/testnet/84532/first-subscription.json" with { type:"json" };
import deployment from "../../deployments/testnet/84532.json" with { type:"json" };
import { cohortPoolAbi } from "../../site/src/app/chain/abi.ts";

const { subscriber, pool, asset, transactions } = record;
const { contracts } = deployment;
const start = transactions.eligibility;
const rpcUrl = "https://base-sepolia-rpc.publicnode.com";
const root = fileURLToPath(new URL("../../site",import.meta.url));
const manifest = {
  network:"USDC devnet", chainId:31337, blockNumber:start.block, pool, usdt:asset,
  registry:contracts.EligibilityRegistry.address, timelock:contracts.CohortTimelock.address,
  tokens:Object.fromEntries(["Kite","Glider","Flyer"].map(cls=>[cls,contracts[cls].address])),
  roles:{}, eligible:[],
};

test("investor UI replays the public approval and subscription on a private fork", {timeout:120000}, async t=>{
  const source = createPublicClient({chain:baseSepolia,transport:http(rpcUrl)});
  assert.equal(await source.getChainId(),84532);
  const expected = await Promise.all([transactions.approve,transactions.subscribe].map(async ({hash,blockHash})=>{
    const tx = await source.getTransaction({hash});
    assert.equal(tx.blockHash,blockHash);
    assert.equal(getAddress(tx.from),subscriber);
    assert.equal(tx.value,0n);
    return { to:getAddress(tx.to), data:tx.input };
  }));
  assert.deepEqual(expected.map(x=>x.to),[asset,pool]);

  const local = await startAnvil();
  t.after(()=>local.stop());
  await local.rpc("anvil_reset",[{forking:{jsonRpcUrl:rpcUrl,blockNumber:start.block}}]);
  assert.equal(await local.rpc("eth_chainId"),"0x7a69");
  assert.equal((await local.rpc("eth_getBlockByNumber",["latest",false])).hash,start.blockHash);
  const client = createPublicClient({transport:http(local.url,{fetchOptions:{redirect:"error"}})});
  const balance = who=>client.readContract({address:asset,abi:erc20Abi,functionName:"balanceOf",args:[who]});
  const allowance = ()=>client.readContract({address:asset,abi:erc20Abi,functionName:"allowance",args:[subscriber,pool]});
  const amount = BigInt(record.amount);
  assert.equal(await balance(subscriber),amount);
  assert.equal(await balance(pool),0n);
  assert.equal(await allowance(),0n);
  await local.rpc("anvil_impersonateAccount",[subscriber]);

  const vite = await createServer({
    root,configFile:false,appType:"mpa",logLevel:"error",
    define:{__WEBWING_LOCAL_REPLICA__:JSON.stringify(manifest)},
    server:{host:"127.0.0.1",port:0,cors:false,hmr:false,fs:{allow:[root,root+"/../node_modules",root+"/../deployments/31337.json"]}},
  });
  t.after(()=>vite.close());
  await vite.listen();
  const origin = "http://127.0.0.1:"+vite.httpServer.address().port;
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  t.after(()=>browser.close());
  const page = await browser.newPage({viewport:{width:1340,height:980}});
  const errors = [], submitted = [];
  page.setDefaultTimeout(25000);
  page.on("pageerror",err=>errors.push(err.message));
  await page.route("**/*",async route=>{
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin!==origin) { errors.push("External browser request");return route.abort(); }
    if (url.pathname!=="/__replay/chain") return route.continue();
    const {id,method,params=[]} = request.postDataJSON();
    try {
      if (method==="eth_sendTransaction") {
        const [tx] = params;
        const next = expected[submitted.length];
        assert(next && getAddress(tx.from)===subscriber && getAddress(tx.to)===next.to);
        assert.equal(tx.data,next.data);
        assert.equal(BigInt(tx.value??0),0n);
        assert.equal(await local.rpc("eth_chainId"),"0x7a69");
        // Supply only local gas settings. Use the exact public calldata.
        params[0]={from:subscriber,to:next.to,data:tx.data,chainId:"0x7a69",gas:toHex(330000),gasPrice:toHex(6000000)};
      } else {
        assert(["eth_call","eth_getBlockByNumber","eth_getLogs","eth_getTransactionReceipt",
          "eth_blockNumber","eth_getTransactionByHash","eth_chainId"].includes(method),method);
      }
      const result = await local.rpc(method,params);
      if (method==="eth_sendTransaction") submitted.push(result);
      await route.fulfill({json:{id,jsonrpc:"2.0",result}});
    } catch (err) {
      errors.push(err.message);
      await route.fulfill({json:{id,jsonrpc:"2.0",error:{code:-32000,message:"Local replay failed"}}});
    }
  });
  await page.addInitScript(({subscriber,origin})=>{
    if (location.origin!==origin || window!==top) return;
    let id=0;
    window.webwingLocalWallet = {
      on(){}, removeListener(){},
      async request({method,params=[]}){
        if (method==="eth_accounts" || method==="eth_requestAccounts") return [subscriber];
        if (method==="eth_chainId") return "0x7a69";
        const r=await fetch("/__replay/chain",{method:"POST",body:JSON.stringify({id:++id,method,params}),headers:{"Content-Type":"application/json"}});
        const reply=await r.json();
        if(reply.error) throw Error(reply.error.message);
        return reply.result;
      },
    };
    Object.defineProperty(window,"ethereum",{get(){throw Error("Browser wallet accessed");}});
    document.addEventListener("DOMContentLoaded",()=>{
      const banner=document.createElement("div");
      banner.textContent="Local replay of the funded Base Sepolia wallet   ·   Anvil 31337   ·   No public transactions";
      banner.style.cssText="background:#f7efe1;color:#163346;text-align:center;font:500 14px var(--sans);padding:14px";
      document.body.prepend(banner);
    });
  },{subscriber,origin});
  const shot = async name=>{
    if(process.env.REHEARSAL_SHOTS) await page.screenshot({path:process.env.REHEARSAL_SHOTS+"/"+name+".png",fullPage:true});
  };
  const text = value=>page.getByText(value,{exact:true}).first().waitFor();
  try {
    await page.goto(origin+"/app/");
    await text("Wallet balance: 1,000 USDC");
    await page.getByLabel("Amount in USDC",{exact:true}).fill("1000");
    await page.getByLabel(/I accept the pool/).check();
    await shot("before");
    await page.getByRole("button",{name:"Subscribe",exact:true}).click();
    await text("Accepted: 1,000 USDC");
    await text("In escrow · Kite");
    assert.equal(await page.getByRole("button",{name:"Subscribe",exact:true}).isVisible(),false);
    assert.equal(await page.locator('input[name="accepted"]').isChecked(),false);
    assert.equal(await page.locator('[role="meter"]').getAttribute("aria-valuenow"),"0.29");
    assert.equal(submitted.length,2);
    assert.equal(await balance(subscriber),0n);
    assert.equal(await balance(pool),amount);
    assert.equal(await allowance(),0n);
    const holder=await client.readContract({address:pool,abi:cohortPoolAbi,functionName:"holderInfo",args:[subscriber]});
    assert.equal(holder.accepted,amount);
    assert(!holder.minted && holder.cls===0);
    await page.getByText(/Awaiting confirmation/).waitFor({state:"hidden"});
    await shot("accepted");
    await page.locator('[data-route="portfolio"]:visible').first().click();
    await text("Accepted position · Kite");
    await shot("position");
    await page.locator('[data-route="activity"]:visible').first().click();
    await text("Subscribed to escrow");
    await shot("activity");
    assert.deepEqual(errors,[]);
  } catch (err) {
    console.error(errors,(await page.locator("body").innerText()).slice(-750));
    throw err;
  }
});
