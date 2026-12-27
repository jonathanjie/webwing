/** Test-only wallet lab. Every write runs on an ephemeral 31337 replica with synthetic USDC. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { decodeFunctionData, encodeFunctionData, erc20Abi, getAddress, isAddressEqual, keccak256, toHex } from "viem";
import record from "../../deployments/testnet/84532.json" with { type: "json" };
import { cohortPoolAbi, eligibilityRegistryAbi } from "../../site/src/app/chain/abi.ts";
import { classes, sum } from "./ledger.mjs";
import { withReplica, localId } from "./replica.mjs";
import { snapshot, json } from "./read.mjs";
import { html } from "./console.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const { parameters: p, deployer: source, contracts } = record;
const { eligibilityAdmin, operator, authoriser, administrator } = p.roles;
const manifest = {
  network: "USDC devnet", chainId: localId, blockNumber: 1,
  pool: contracts.CohortPool.address, usdt: p.usdt, registry: contracts.EligibilityRegistry.address,
  timelock: contracts.CohortTimelock.address, tokens: Object.fromEntries(classes.map(k => [k, contracts[k].address])),
  roles: {}, eligible: [],
};
const { pool, registry, usdt: cash, tokens } = manifest;
const wallets = ["Subscriber","Kite holder","Anchor","Recipient","Ineligible"].map((name, i) => ({
  name, address: getAddress("0x" + keccak256(toHex("Local WebWing wallet " + i)).slice(-40)),
}));
const actors = wallets.map(w => w.address);
const cap = BigInt(p.cap);
const api = target => target === pool ? cohortPoolAbi : target === registry ? eligibilityRegistryAbi : erc20Abi;
const readMethods = new Set(["eth_chainId","eth_call","eth_getBlockByNumber","eth_getLogs","eth_getTransactionReceipt","eth_blockNumber","eth_getTransactionByHash"]);

async function createLab({ client, rpc }) {
  async function submit(from, to, data) {
    const hash = await rpc("eth_sendTransaction", {
      chainId: toHex(localId), gas: toHex(1500000), gasPrice: toHex(1000000000), from, to, data,
    });
    const receipt = await client.waitForTransactionReceipt({hash,pollingInterval:5,timeout:15000,checkReplacement:false});
    assert.equal(receipt.status,"success");
    return hash;
  }
  const send = (from,to,fn,...args) => submit(from,to,encodeFunctionData({abi:api(to),functionName:fn,args}));
  const act = (from,fn,...args) => send(from,pool,fn,...args);
  const info = () => client.readContract({address:pool,abi:cohortPoolAbi,functionName:"poolInfo"});
  const warp = async at => {
    await rpc("evm_setNextBlockTimestamp",Number(at));
    await rpc("evm_mine");
  };
  async function release(amount) {
    await act(operator,"proposeRelease",amount);
    await act(authoriser,"approveRelease",1n);
    await act(operator,"executeRelease",1n);
  }
  const approved = actors.slice(0,4);
  await send(eligibilityAdmin,registry,"setEligibilityBatch",approved,approved.map(()=>p.latestSettlementTime+365*86400),approved.map(a=>keccak256(a)));
  const budgets = [150000n,20000n,330000n,0n,5000n];
  for (const [i,budget] of budgets.entries()) {
    if (budget) await send(source,cash,"transfer",actors[i],budget*1000000n);
  }
  for (const [i,amount] of [[1,20000_000000n],[2,195000_000000n]]) {
    await send(actors[i],cash,"approve",pool,budgets[i]*1000000n);
    await act(actors[i],"subscribe",amount,false);
  }
  await send(source,cash,"approve",pool,480000_000000n);
  assert.equal((await info()).totalAccepted,215000_000000n);
  let initial = await rpc("evm_snapshot");
  const allowed = state => {
    if (state.stage === 0) return ["fill","miss"];
    if (state.stage === 2) return ["confirm","fail"];
    if (state.stage === 4) return ["first","paid"];
    if ((state.stage === 3 || state.stage === 5) && sum(state.funded) < sum(state.owed)) return ["paid"];
    return [];
  };
  async function advance(step) {
    if (step === "reset") {
      assert(await rpc("evm_revert",initial));
      initial = await rpc("evm_snapshot");
      return;
    }
    const state = await info();
    assert(allowed(state).includes(step));
    if (step === "fill") {
      const left = cap - state.totalAccepted;
      // The existing anchor can top up even when less than the minimum remains.
      await send(actors[2],cash,"approve",pool,left);
      await act(actors[2],"subscribe",left,false);
    } else if (step === "miss") {
      await warp(state.deadline);
    } else if (step === "confirm") {
      await act(source,"mintTokens",approved);
      await release(cap);
      await act(administrator,"confirmSettlement",state.lockedInAt,state.lockedInAt+182n*86400n);
    } else if (step === "fail") {
      await release(cap*2n/5n);
      await warp(state.latestSettlementTime+1n);
      await act(source,"recordFailure");
    } else {
      if (state.stage === 4) await warp(state.maturity);
      const outstanding = sum(state.owed)-sum(state.funded);
      await act(source,"depositRedemption",step === "first" ? cap*2n/5n : outstanding);
    }
  }

  async function request({method,params = []}) {
    if (readMethods.has(method)) return rpc(method,...params);
    assert.equal(method,"eth_sendTransaction");
    const [tx] = params;
    const from = getAddress(tx.from), to = getAddress(tx.to);
    assert(actors.includes(from) && BigInt(tx.value ?? 0) === 0n && BigInt(tx.chainId ?? localId) === BigInt(localId));
    const { functionName, args } = decodeFunctionData({ abi:api(to), data:tx.data });
    if (to === pool) {
      assert(["subscribe","refund","claimTokens","claim"].includes(functionName));
    } else if (to === cash) {
      assert(functionName === "approve" && isAddressEqual(args[0],pool));
    } else {
      assert(Object.values(tokens).includes(to) && functionName === "transfer" && actors.includes(getAddress(args[0])));
    }
    return submit(from,to,tx.data);
  }
  async function status() {
    const current = await info();
    return { options:allowed(current),stage:current.stage,accepted:current.totalAccepted };
  }
  const report = async () => snapshot({ client, local:true, block:await client.getBlock({blockTag:"latest"}) });
  return { request, status, advance, report };
}

function plugin(lab) {
  const overlay = readFileSync(root+"testnet/wallet.js","utf8");
  const style = readFileSync(root+"testnet/wallet.css","utf8");
  // Sequence commands so that each screen reflects one completed transaction or rehearsal step.
  let pending = Promise.resolve();
  const sequence = task => {
    const result = pending.then(task);
    pending = result.catch(()=>{});
    return result;
  };
  return {
    name: "webwing-testnet-replica",
    transformIndexHtml(html, ctx) {
      if (ctx.path !== "/app/index.html" && ctx.path !== "/app/") return;
      return { html, tags: [
        {tag:"style",children:style,injectTo:"head"},
        {tag:"script",children:"(" + overlay + ")(" + JSON.stringify(wallets) + ");",injectTo:"body-prepend"},
      ] };
    },
    configureServer(vite) {
      vite.middlewares.use(async (req,res,next)=>{
        const path = req.url.split("?")[0];
        if (!path.startsWith("/__replay/")) return next();
        const host = "127.0.0.1:" + vite.httpServer.address().port;
        res.setHeader("Cache-Control","no-store");
        res.setHeader("Content-Type","application/json");
        const fail = () => {res.statusCode=400;res.end(json({error:"This step was not completed. Check the current local stage."}));};
        if (req.headers.host !== host) return fail();
        try {
          if (req.method==="GET" && path==="/__replay/status") return res.end(json(await sequence(lab.status)));
          if (req.method==="GET" && path==="/__replay/report") return res.end(json(await sequence(lab.report)));
          if (req.method==="GET" && path==="/__replay/ledger") {
            const panel = html({ lab:await sequence(lab.report),server:true });
            res.setHeader("Content-Type","text/html; charset=utf-8");
            res.setHeader("X-Frame-Options","DENY");
            return res.end(panel);
          }
          if (req.method!=="POST" || req.headers.origin!=="http://"+host ||
              !req.headers["content-type"]?.startsWith("application/json")) return fail();
          let body = "";
          for await (const chunk of req) {
            body += chunk;
            if (body.length>32768) return fail();
          }
          const parsed = JSON.parse(body);
          if (path==="/__replay/step") {
            return res.end(json(await sequence(async()=>{
              await lab.advance(parsed.step);
              return lab.status();
            })));
          }
          if (path!=="/__replay/chain" || !Number.isInteger(parsed.id)) return fail();
          const reply = {jsonrpc:"2.0",id:parsed.id};
          try {
            reply.result = await sequence(()=>lab.request(parsed));
          } catch (err) {
            const e = err.cause ?? err;
            reply.error = {code:e.code === 3 ? 3 : -32000,message:"The rehearsal transaction is unavailable.",data:e.data};
          }
          res.end(json(reply));
        } catch { fail(); }
      });
    },
  };
}

// Scope the in-memory manifest and the test provider to this Vite instance only.
export function withLab(run) {
  return withReplica([source,...actors,eligibilityAdmin,operator,authoriser,administrator],async replica=>{
    const lab = await createLab(replica);
    const vite = await createServer({
      configFile:false, root:root+"site", appType:"mpa", logLevel:"error",
      plugins:[plugin(lab)], define:{__WEBWING_LOCAL_REPLICA__:JSON.stringify(manifest)},
      server:{ host:"127.0.0.1",port:4184,strictPort:true,cors:false,hmr:false,
        fs:{allow:[root+"site",root+"deployments/31337.json",root+"node_modules"]} },
    });
    try {
      await vite.listen();
      const url = "http://127.0.0.1:"+vite.httpServer.address().port;
      return await run({ ...lab, wallets, client:replica.client, url:url+"/app/" });
    } finally { await vite.close(); }
  });
}

if (import.meta.main) {
  await withLab(async ({url})=>{
    console.log("Local WebWing USDC rehearsal",url);
    console.log("This disposable session uses test wallets only. Stop it with Ctrl+C.");
    await new Promise(done=>{ process.once("SIGINT", done); process.once("SIGTERM",done); });
  });
}
