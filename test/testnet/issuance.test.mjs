import test from "node:test";
import assert from "node:assert/strict";
import { encodeAbiParameters, encodeEventTopics, encodeFunctionData, erc20Abi, zeroAddress } from "viem";
import { cohortPoolAbi } from "../../site/src/app/chain/abi.ts";
import { checkConfirmation, checkSettlementCall } from "../../scripts/testnet/issuance.mjs";
import deployment from "../../deployments/testnet/84532.json" with { type: "json" };
import receipt from "../../deployments/testnet/84532/settlement.json" with { type: "json" };
import first from "../../deployments/testnet/84532/first-subscription.json" with { type: "json" };
import plan from "../../deploy/settlement/plan.json" with { type: "json" };

const { asset, pool, recipient } = receipt;
const cap = 350_000_000_000n, valueDate = BigInt(receipt.valueDate), maturity = BigInt(receipt.maturity);
const units = [1_000_000_000n, 49_000_000_000n, 300_000_000_000n];
const holders = [first.subscriber, plan.gliderWallet, plan.fundingWallet];
const call = (functionName, ...args) => encodeFunctionData({ abi: cohortPoolAbi, functionName, args });
function event(address, eventName, args) {
  const abi = address === pool ? cohortPoolAbi : erc20Abi;
  const fields = abi.find(e => e.name === eventName).inputs.filter(f => !f.indexed);
  return { address, topics: encodeEventTopics({ abi, eventName, args }),
    data: encodeAbiParameters(fields, fields.map(f => args[f.name])) };
}

test("the final subscription includes the cash transfer, exact acceptance and lock time", () => {
  const holder = holders[2], amount = units[2];
  const events = [
    event(asset, "Transfer", { from: holder, to: pool, value: amount }),
    event(pool, "Subscribed", { holder, amount, holderTotal: amount, poolTotal: cap }),
    event(pool, "LockedIn", { timestamp: valueDate }),
  ];
  const input = call("subscribe", amount, false);
  checkSettlementCall("flyer", input, events);
  assert.throws(() => checkSettlementCall("flyer", call("subscribe", amount, true), events));
  assert.throws(() => checkSettlementCall("flyer", input, events.slice(0, 2)));
  assert.throws(() => checkSettlementCall("flyer", input, [events[0], events[1],
    event(pool, "LockedIn", { timestamp: valueDate + 1n })]));
});

test("each class issues exactly the recorded number of tokens to its holder", () => {
  const input = call("mintTokens", holders);
  const logs = ["Kite", "Glider", "Flyer"].flatMap((name, cls) => [
    event(deployment.contracts[name].address, "Transfer", { from: zeroAddress, to: holders[cls], value: units[cls] }),
    event(pool, "TokensMinted", { holder: holders[cls], cls, amount: units[cls] }),
  ]);
  checkSettlementCall("issue", input, logs);
  assert.throws(() => checkSettlementCall("issue", call("mintTokens", holders.toReversed()), logs));
  assert.throws(() => checkSettlementCall("issue", input, [{ ...logs[0], address: logs[2].address }, ...logs.slice(1)]));
});

test("the approved proposal and the recipient's USDC transfer both match the release", () => {
  const approval = [event(pool, "ReleaseApproved", { id: 1n })];
  checkSettlementCall("approve", call("approveRelease", 1n), approval);
  assert.throws(() => checkSettlementCall("approve", call("approveRelease", 2n), approval));
  const input = call("executeRelease", 1n);
  const paid = to => event(asset, "Transfer", { from: pool, to, value: cap });
  const executed = event(pool, "ReleaseExecuted", { id: 1n, amount: cap, recipient });
  checkSettlementCall("release", input, [paid(recipient), executed]);
  assert.throws(() => checkSettlementCall("release", input, [paid(holders[0]), executed]));
  assert.throws(() => checkSettlementCall("release", input, [executed]));
});

test("confirmation records the lock time, 182-day term and unfunded repayment schedule", () => {
  assert.equal(maturity - valueDate, 182n * 86400n);
  const events = [event(pool, "SettlementConfirmed", { valueDate, maturity })];
  checkSettlementCall("confirm", call("confirmSettlement", valueDate, maturity), events);
  assert.throws(() => checkSettlementCall("confirm", call("confirmSettlement", valueDate, maturity + 1n), events));
  const info = { stage: 4, totalAccepted: cap, totalMinted: cap, released: cap, lockedInAt: valueDate, valueDate,
    maturity, supply: units, owed: [0n, cap, 12_042_815_148n, 17_445_546_058n], funded: [0n,0n,0n,0n] };
  const record = { info, escrow: 0n, received: cap, allocations: units, allowances: [0n,0n,0n] };
  checkConfirmation(record);
  for (const change of [{ escrow: 1n }, { received: cap - 1n }, { allocations: units.toReversed() },
    { allowances: [0n,0n,1n] }, { info: { ...info, funded: [0n,cap,0n,0n] } }])
    assert.throws(() => checkConfirmation({ ...record, ...change }));
});
