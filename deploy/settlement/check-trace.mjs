/** Read a Forge 1.11 JSON trace from stdin. This program never uses a signer or a network. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { encodeFunctionData, erc20Abi, getAddress, parseEventLogs, zeroAddress } from "viem";
import { cohortPoolAbi } from "../../site/src/app/chain/abi.ts";
import deployment from "../../deployments/testnet/84532.json" with { type:"json" };
import first from "../../deployments/testnet/84532/first-subscription.json" with { type:"json" };
import setup from "../../deployments/testnet/84532/settlement-setup.json" with { type:"json" };
import plan from "./plan.json" with { type:"json" };

const suite = JSON.parse(readFileSync(0,"utf8"));
const test = Object.values(suite).find(x=>x.test_results?.["testIssueReleaseAndConfirm()"])?.test_results["testIssueReleaseAndConfirm()"];
assert.equal(test?.status,"Success");
assert.equal(test.fork_block_number,plan.forkBlock);
const { pool, asset, subscriber:kite } = first;
const { fundingWallet:flyer, gliderWallet:glider, termDays } = plan;
const { roles, settlementRecipient } = deployment.parameters;
const { operator, authoriser, administrator } = roles;
const holders = [kite,glider,flyer];
const tokens = ["Kite","Glider","Flyer"].map(name=>deployment.contracts[name].address);
const sizes = [first.amount,plan.gliderUnits,plan.flyerUnits].map(BigInt);
const [k,g,f] = sizes;
const cap = BigInt(deployment.parameters.cap);
const valueDate = BigInt(Date.parse(setup.transactions.testEligibility.timestamp)/1000);
const maturity = valueDate+BigInt(termDays)*86400n;
assert.equal(k+g+f,cap);

function events(contract,abi) {
  const logs = test.logs.filter(x=>getAddress(x.address)===contract);
  const result = parseEventLogs({abi,logs,strict:true});
  assert.equal(result.length,logs.length);
  return result.map(e=>[e.eventName,e.args]);
}

const onPool = events(pool,cohortPoolAbi);
const releaseId = onPool.find(([name])=>name==="ReleaseProposed")?.[1].id;
assert(releaseId>0n);
assert.deepEqual(onPool,[
  ["Subscribed",{holder:glider,amount:g,holderTotal:g,poolTotal:k+g}],
  ["Subscribed",{holder:flyer,amount:f,holderTotal:f,poolTotal:cap}],
  ["LockedIn",{timestamp:valueDate}],
  ...holders.map((holder,cls)=>["TokensMinted",{holder,cls,amount:sizes[cls]}]),
  ["ReleaseProposed",{id:releaseId,amount:cap}],
  ["ReleaseApproved",{id:releaseId}],
  ["ReleaseExecuted",{id:releaseId,amount:cap,recipient:settlementRecipient}],
  ["SettlementConfirmed",{valueDate,maturity}],
]);
const transfers = events(asset,erc20Abi);
assert.deepEqual(transfers,[
  ["Transfer",{from:flyer,to:glider,value:g}],
  ["Approval",{owner:glider,spender:pool,value:g}],
  ["Transfer",{from:glider,to:pool,value:g}],
  ["Approval",{owner:flyer,spender:pool,value:f}],
  ["Transfer",{from:flyer,to:pool,value:f}],
  ["Transfer",{from:pool,to:settlementRecipient,value:cap}],
]);
for(const [i,token] of tokens.entries())
  assert.deepEqual(events(token,erc20Abi),[["Transfer",{from:zeroAddress,to:holders[i],value:sizes[i]}]]);

const expected = [
  [flyer,asset,"transfer",[glider,g]],
  [glider,asset,"approve",[pool,g]],
  [glider,pool,"subscribe",[g,false]],
  [flyer,asset,"approve",[pool,f]],
  [flyer,pool,"subscribe",[f,false]],
  [operator,pool,"mintTokens",[holders]],
  [operator,pool,"proposeRelease",[cap]],
  [authoriser,pool,"approveRelease",[releaseId]],
  [operator,pool,"executeRelease",[releaseId]],
  [administrator,pool,"confirmSettlement",[valueDate,maturity]],
];
const {arena} = test.traces.find(([step])=>step==="Execution")[1];
const actual = arena.filter(n=>n.parent===0 && n.trace.kind==="CALL"
  && n.trace.address.toLowerCase()!=="0x7109709ecfa91a80626ff3989d68f67f5b1dd12d"); // Exclude Foundry VM helpers.
assert.equal(actual.length,expected.length);
const calls = actual.map(({trace},i)=>{
  const [from,to,functionName,args]=expected[i];
  const abi=to===asset?erc20Abi:cohortPoolAbi;
  assert(trace.success && BigInt(trace.value)===0n);
  assert.equal(getAddress(trace.caller),from);
  assert.equal(getAddress(trace.address),to);
  assert.equal(trace.data,encodeFunctionData({abi,functionName,args}));
  return {step:i+1,from,to,functionName,args};
});
const proof = { environment:"Local Foundry simulation only", forkBlock:plan.forkBlock,
  syntheticUSDCBaseUnits:g+f, originalEscrowBaseUnits:k, calls, poolEvents:onPool, usdcEvents:transfers,
  issuance:holders.map((holder,i)=>({holder,token:tokens[i],units:sizes[i]})) };
console.log(JSON.stringify(proof,(_,v)=>typeof v==="bigint"?String(v):v,2));
