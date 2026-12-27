import test from "node:test";
import assert from "node:assert/strict";
import { encodeAbiParameters, encodeEventTopics, encodeFunctionData, erc20Abi, parseAbiParameters } from "viem";
import { cohortPoolAbi } from "../../site/src/app/chain/abi.ts";
import { checkStep, finality } from "../../scripts/testnet/receipt.mjs";
import record from "../../deployments/testnet/84532/first-subscription.json" with { type: "json" };

const { subscriber, pool, asset } = record;
const { block, blockHash, hash } = record.transactions.subscribe;
const amount = BigInt(record.amount);
const identifiers = { blockNumber:BigInt(block), blockHash, from:subscriber.toLowerCase(), to:pool.toLowerCase() };
const input = partial => encodeFunctionData({ abi:cohortPoolAbi, functionName:"subscribe", args:[amount,partial] });
const tx = { ...identifiers, chainId:84532, hash, input:input(false), value:0n };
const transfer = {
  address:asset, topics:encodeEventTopics({ abi:erc20Abi, eventName:"Transfer", args:{from:subscriber,to:pool} }),
  data:encodeAbiParameters(parseAbiParameters("uint256"),[amount]),
};
const subscribed = {
  address:pool, topics:encodeEventTopics({ abi:cohortPoolAbi, eventName:"Subscribed", args:{holder:subscriber} }),
  data:encodeAbiParameters(parseAbiParameters("uint256,uint256,uint256"),[amount,amount,amount]),
};
const receipt = {
  ...identifiers, status:"success", transactionHash:hash, logs:[transfer,subscribed],
  gasUsed:139011n, effectiveGasPrice:6000000n, l1Fee:2374032n,
};

test("subscription verification binds the request, USDC transfer, acceptance and fee to the same block", ()=>{
  assert.equal(checkStep("subscribe",tx,receipt),BigInt(record.transactions.subscribe.feeWei));
  for (const fields of [{input:input(true)}, {chainId:1}, {hash:blockHash}, {value:1n}])
    assert.throws(()=>checkStep("subscribe",{...tx,...fields},receipt));
  for (const fields of [{status:"reverted"},{blockHash:hash},{l1Fee:0n},{blockNumber:BigInt(block)-1n}])
    assert.throws(()=>checkStep("subscribe",tx,{...receipt,...fields}));
  for (const logs of [[subscribed],[transfer],[transfer,transfer,subscribed],[{...transfer,address:pool},subscribed],
    [{...transfer,data:encodeAbiParameters(parseAbiParameters("uint256"),[amount-1n])},subscribed]])
    assert.throws(()=>checkStep("subscribe",tx,{...receipt,logs}));
});

test("report the least advanced confirmation shared by both providers", ()=>{
  const included = {safe:block-1,finalized:block-2};
  const safe = {safe:block,finalized:block-1};
  const finalized = {safe:block+1,finalized:block};
  assert.equal(finality([included,finalized],block),"included");
  assert.equal(finality([finalized,safe],block),"safe");
  assert.equal(finality([finalized,finalized],block),"finalized");
  assert.throws(()=>finality([finalized],block));
});
