import test from "node:test";
import assert from "node:assert/strict";
import { encodeAbiParameters, encodeEventTopics, encodeFunctionData, keccak256, parseAbiParameters } from "viem";
import { eligibilityRegistryAbi as registry } from "../../site/src/app/chain/abi.ts";
import { fundingState, setupReceipt } from "../../scripts/testnet/settlement.mjs";
import plan from "../../deploy/settlement/plan.json" with { type: "json" };
import setup from "../../deployments/testnet/84532/settlement-setup.json" with { type: "json" };
import deployment from "../../deployments/testnet/84532.json" with { type: "json" };

const deadline = BigInt(deployment.parameters.deadline);
const funded = 1000_000000n;
const gap = 349000_000000n;
const base = {
  info:{ stage:0, totalAccepted:funded }, timestamp:deadline-3600n, remaining:gap,
  checks:[{ok:true}], pauses:[], alerts:[], cash:{escrow:funded, difference:0n},
};
const holders = [funded,0n,0n].map(accepted=>({
  accepted, allowance:0n, cash:0n, eligible:true, expiry:deadline, minted:false, frozen:false,
}));
const balances = (glider,flyer)=>[holders[0],{...holders[1],cash:glider},{...holders[2],cash:flyer}];

test("funding a test wallet changes its shortfall without changing escrow", ()=>{
  const initial = fundingState(base,holders);
  assert.equal(initial.needed,gap);
  assert.equal(initial.fundingWallet,plan.fundingWallet);
  assert.deepEqual(initial.expected,[funded,49000_000000n,300000_000000n]);
  const whole = fundingState(base,balances(0n,gap));
  assert.equal(whole.needed,0n);
  assert.equal(whole.split,49000_000000n);
  assert.equal(fundingState(base,balances(49000_000000n,300000_000000n-1n)).needed,1n);
  assert.equal(fundingState(base,balances(gap,0n)).needed,300000_000000n);
  assert.equal(fundingState(base,balances(0n,gap+1n)).needed,0n);
  assert.equal(base.cash.escrow,funded);
});

test("a changed pool, expiry or prior approval suppresses the funding instruction", ()=>{
  for (const patch of [
    {timestamp:deadline}, {cash:{...base.cash,difference:1n}}, {cash:{...base.cash,escrow:0n}},
    {remaining:gap-1n}, {info:{...base.info,stage:2}}, {info:{...base.info,totalAccepted:funded+1n}},
    {checks:[{ok:false}]}, {checks:[]}, {pauses:["Subscriptions"]}, {alerts:[{severity:"urgent"}]},
  ]) assert.equal(fundingState({...base,...patch},holders).needed,null);
  for (const prop of [{accepted:1n},{eligible:false},{expiry:deadline-1n},{allowance:1n},{frozen:true},{minted:true}]) {
    for (const i of [0,1,2]) {
      const h=holders.map((x,j)=>i===j?{...x,...prop}:x);
      assert.equal(fundingState(base,h).needed,null);
    }
  }
});

test("the gas transfer proof checks the destination, value, network, block membership and fees", ()=>{
  const entry = setup.transactions.subscriber02Gas;
  const common = { blockNumber:BigInt(entry.block), blockHash:entry.blockHash, transactionIndex:0,
    from:deployment.deployer.toLowerCase(), to:plan.fundingWallet.toLowerCase() };
  const tx = { ...common, chainId:84532, hash:entry.hash, value:BigInt(setup.gasPerWalletWei), input:"0x" };
  const r = { ...common, status:"success", transactionHash:entry.hash, gasUsed:21000n,
    effectiveGasPrice:6000000n, l1Fee:883144n, logs:[] };
  const block = { hash:entry.blockHash, number:common.blockNumber, transactions:[entry.hash],
    timestamp:BigInt(Date.parse(entry.timestamp)/1000) };
  const check = (t={},receipt={},header={})=>setupReceipt("subscriber02Gas",{...tx,...t},{...r,...receipt},{...block,...header});
  assert.equal(check(),BigInt(entry.feeWei));
  for (const diff of [{chainId:8453},{to:plan.gliderWallet},{value:0n},{input:"0xff"},{hash:entry.blockHash}])
    assert.throws(()=>check(diff));
  for (const diff of [{status:"reverted"},{l1Fee:0n},{from:plan.gliderWallet},{transactionIndex:1},{logs:[{}]}])
    assert.throws(()=>check({},diff));
  assert.throws(()=>check({},{},{transactions:[]}));
});

test("the eligibility batch enables precisely the two planned wallets through the deadline", ()=>{
  const entry = setup.transactions.testEligibility;
  const address = deployment.contracts.EligibilityRegistry.address;
  const common = { blockNumber:BigInt(entry.block), blockHash:entry.blockHash, transactionIndex:2,
    from:deployment.parameters.roles.eligibilityAdmin, to:address };
  const wallets = [plan.fundingWallet,plan.gliderWallet];
  const refs = wallets.map(a=>keccak256(encodeAbiParameters(parseAbiParameters("string,address"),["WebWing test subscriber",a])));
  const input = list=>encodeFunctionData({abi:registry,functionName:"setEligibilityBatch",args:[list,[deadline,deadline],refs]});
  const log = (wallet,i,expiry=deadline)=>({
    address, topics:encodeEventTopics({abi:registry,eventName:"EligibilitySet",args:{wallet}}),
    data:encodeAbiParameters(parseAbiParameters("uint64,bytes32"),[expiry,refs[i]]),
  });
  const tx = {...common,chainId:84532,hash:entry.hash,value:0n,input:input(wallets)};
  const logs = wallets.map((w,i)=>log(w,i));
  const r = {...common,status:"success",transactionHash:entry.hash,gasUsed:76743n,
    effectiveGasPrice:6000000n,l1Fee:1832583n,logs};
  const block = {hash:entry.blockHash,number:common.blockNumber,transactions:[null,null,entry.hash],
    timestamp:BigInt(Date.parse(entry.timestamp)/1000)};
  const check = (t={},receipt={})=>setupReceipt("testEligibility",{...tx,...t},{...r,...receipt},block);
  assert.equal(check(),BigInt(entry.feeWei));
  assert.throws(()=>check({input:input([...wallets].reverse())}));
  assert.throws(()=>check({from:deployment.parameters.roles.operator}));
  for (const changed of [logs.slice(1),[logs[0],logs[0]], [logs[0],log(wallets[1],1,deadline+1n)]])
    assert.throws(()=>check({},{logs:changed}));
});
