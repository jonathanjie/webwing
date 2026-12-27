/** Replay real WebWing bytecode on an isolated Anvil node. No public transactions, external RPCs or keys. */
import assert from "node:assert/strict";
import { encodeFunctionData, erc20Abi, getAddress, keccak256, parseAbi, toHex, zeroHash } from "viem";
import { cohortPoolAbi, eligibilityRegistryAbi } from "../../site/src/app/chain/abi.ts";
import record from "../../deployments/testnet/84532.json" with { type: "json" };
import plan from "../../deploy/settlement/plan.json" with { type: "json" };
import first from "../../deployments/testnet/84532/first-subscription.json" with { type: "json" };
import setup from "../../deployments/testnet/84532/settlement-setup.json" with { type: "json" };
import { withReplica, localId } from "./replica.mjs";
import { json, snapshot } from "./read.mjs";
import { sum } from "./ledger.mjs";

const { contracts, parameters: p, deployer: source } = record;
const { operator, authoriser, administrator, eligibilityAdmin, guardian, ratifier, timelockProposers, timelockCancellers } = p.roles;
const proposer = timelockProposers[0], canceller = timelockCancellers[0];
const pool = contracts.CohortPool.address, registry = contracts.EligibilityRegistry.address;
const timelock = contracts.CohortTimelock.address;
const amounts = [15000n, 40000n, 295000n].map(n => n * 1000000n);
const cap = BigInt(p.cap);
const WAD = 10n ** 18n;
const testActor = name => getAddress("0x" + keccak256(toHex("WebWing local exercise " + name)).slice(-40));
const holders = ["A", "B", "C", "D"].map(testActor);
const [seller, second, third, buyer] = holders;
const costPayee = testActor("costPayee");
const gov = parseAbi([
  "function schedule(address,uint256,bytes,bytes32,bytes32,uint256)",
  "function hashOperation(address,uint256,bytes,bytes32,bytes32) pure returns (bytes32)",
  "function cancel(bytes32)", "function execute(address,uint256,bytes,bytes32,bytes32) payable",
]);

const prepared = [first.subscriber, plan.gliderWallet, plan.fundingWallet];

async function exercise({ client, rpc }, settlement) {
  const scenarios = [];
  const info = () => client.readContract({ address: pool, abi: cohortPoolAbi, functionName: "poolInfo" });
  const balance = account => client.readContract({ address: p.usdt, abi: erc20Abi, functionName: "balanceOf", args: [account] });
  const now = async () => (await client.getBlock({ blockTag: "latest" })).timestamp;
  const warp = async timestamp => {
    await rpc("evm_setNextBlockTimestamp", Number(timestamp));
    await rpc("evm_mine");
  };
  async function send(from, to, fn, ...args) {
    const abi = to === pool ? cohortPoolAbi : to === registry ? eligibilityRegistryAbi : to === timelock ? gov : erc20Abi;
    const data = encodeFunctionData({ abi, functionName: fn, args });
    const hash = await rpc("eth_sendTransaction", {
      from, to, data, gas: toHex(1500000), gasPrice: toHex(1000000000), chainId: toHex(localId),
    });
    const receipt = await client.waitForTransactionReceipt({ hash, pollingInterval: 5, timeout: 15000, checkReplacement: false });
    assert.equal(receipt.status, "success", fn);
  }
  const act = (actor, fn, ...args) => send(actor, pool, fn, ...args);
  const approve = (actor, amount) => send(actor, p.usdt, "approve", pool, amount);
  async function branch(run) {
    const saved = await rpc("evm_snapshot");
    await run();
    assert(await rpc("evm_revert", saved));
  }
  async function capture(id, title, stage, alerts = []) {
    const block = await client.getBlock({ blockTag: "latest" });
    const state = await snapshot({ client, block, local: true });
    assert.equal(state.info.stage, stage, id);
    assert.deepEqual(state.alerts.map(a => a.id).sort(), [...alerts].sort(), id);
    assert(state.checks.every(c => c.ok), id);
    scenarios.push({ ...state, id, title });
    return state;
  }
  async function release(id, amount) {
    await act(operator, "proposeRelease", amount);
    await act(authoriser, "approveRelease", id);
    await act(operator, "executeRelease", id);
  }

  assert.equal(await balance(source), 1000000_000000n);
  // Rebuild the prepared cohort on a separate snapshot of the offline deployment replica.
  if (settlement) await branch(async () => {
    const [kite, glider, flyer] = prepared;
    const g = BigInt(plan.gliderUnits), f = BigInt(plan.flyerUnits), k = BigInt(first.amount);
    assert.equal(k + g + f, cap);
    const limit = holder => client.readContract({
      address:p.usdt, abi:erc20Abi, functionName:"allowance", args:[holder,pool],
    });
    const checkpoint = async (id, title, stage, detail, alerts) => {
      const s = await capture("issue-"+id, title, stage, alerts);
      const [gliderCash, flyerCash, gliderApproval, flyerApproval, recipient] = await Promise.all([
        balance(glider), balance(flyer), limit(glider), limit(flyer), balance(p.settlementRecipient),
      ]);
      assert.equal(gliderCash + flyerCash + s.cash.escrow + recipient, cap);
      assert.equal(s.info.released, recipient);
      scenarios.at(-1).settlement = { detail, gliderCash, flyerCash, gliderApproval, flyerApproval, recipient };
      return s;
    };
    await warp(BigInt(Date.parse(first.transactions.subscribe.timestamp)/1000));
    await send(eligibilityAdmin, registry, "setEligibilityBatch", prepared,
      prepared.map(()=>p.deadline), prepared.map(address=>keccak256(address)));
    await send(source,p.usdt,"transfer",kite,k);
    await approve(kite,k);
    await act(kite,"subscribe",k,false);
    await warp(BigInt(Date.parse(setup.transactions.testEligibility.timestamp)/1000));
    await send(source,p.usdt,"transfer",flyer,g+f);
    await checkpoint("start","Simulated funding",0,"The original 1,000 subscription is reproduced locally. An additional 349,000 synthetic test USDC is available in the Flyer wallet.");
    await send(flyer,p.usdt,"transfer",glider,g);
    await checkpoint("split","Allocate test USDC",0,"The Flyer wallet sends 49,000 to the Glider wallet. The pool still holds only the first subscription.");
    await approve(glider,g);
    assert.equal(await limit(glider),g);
    await checkpoint("approve-g","Approve Glider",0,"The Glider subscriber grants the pool permission to take exactly 49,000. No cash has moved to the pool yet.");
    await act(glider,"subscribe",g,false);
    assert.equal(await limit(glider),0n);
    await checkpoint("glider","Accept Glider",0,"Glider joins Kite in escrow. The subscription consumes the full approval.");
    await approve(flyer,f);
    assert.equal(await limit(flyer),f);
    await checkpoint("approve-f","Approve Flyer",0,"The Flyer subscriber approves exactly the remaining 300,000.");
    await act(flyer,"subscribe",f,false);
    assert.equal(await limit(flyer),0n);
    const lock = await checkpoint("lock","Reach the target",2,"The pool now holds 350,000. New subscriptions close and issuance can begin.",["issuance"]);
    await act(operator,"mintTokens",prepared);
    const issued = await checkpoint("mint","Issue all three classes",2,"The operator issues all three classes. The cash stays in escrow.");
    assert.deepEqual(issued.supply,[k,g,f]);
    await act(operator,"proposeRelease",cap);
    await checkpoint("propose","Propose release",2,"The operator proposes the full amount for the settlement recipient fixed at deployment.");
    await act(authoriser,"approveRelease",1n);
    await checkpoint("approve","Approve release",2,"A separate authoriser approves release 1. Approval alone leaves all funds in escrow.");
    await act(operator,"executeRelease",1n);
    await checkpoint("release","Transfer to recipient",2,"The operator transfers the full escrow balance to the recipient. The administrator must still confirm settlement.");
    const valueDate = lock.info.lockedInAt;
    await act(administrator,"confirmSettlement",valueDate,valueDate+BigInt(plan.termDays)*86400n);
    const active = await checkpoint("confirm","Confirm settlement",4,"The administrator starts the 182-day term from lock-in. The ledger shows what is owed. Nothing has been funded for repayment yet.");
    assert.deepEqual(active.info.owed,[0n,cap,12042815148n,17445546058n]);
    assert.equal(sum(active.info.funded),0n);
  });

  await send(eligibilityAdmin, registry, "setEligibilityBatch", holders,
    holders.map(() => p.latestSettlementTime + 365 * 86400), holders.map(a => keccak256(a)));
  await approve(source, 500000_000000n);
  for (const [i, amount] of amounts.entries()) {
    await send(source, p.usdt, "transfer", holders[i], amount);
    await approve(holders[i], amount);
  }
  await act(seller, "subscribe", amounts[0], false);
  await act(second, "subscribe", amounts[1], false);
  const opening = await capture("funding", "Two subscriptions", 0);
  assert.equal(opening.cash.escrow, 55000_000000n);

  await branch(async () => {
    await warp(BigInt(p.deadline) - 1n);
    await capture("closing", "Last second before close", 0, ["subscription-due"]);
    await warp(BigInt(p.deadline));
    await capture("missed", "Target missed", 1, ["refunds-open"]);
    await act(second, "refund");
    await act(seller, "refund");
    const refunded = await capture("refunds", "Both refunds paid", 1);
    assert.equal(refunded.book.refunded, 55000_000000n);
    for (const [i, holder] of [seller, second].entries()) assert.equal(await balance(holder), amounts[i]);
    assert.equal(refunded.cash.usdc, 0n);
  });

  await act(third, "subscribe", amounts[2], false);
  const locked = await capture("locked", "Target reached", 2, ["issuance"]);
  assert.equal(locked.info.totalAccepted, cap);
  await act(seller, "claimTokens");
  await act(source, "mintTokens", holders.slice(0, 3));
  await act(guardian, "pause", 1);
  await act(ratifier, "ratifyPause", 1, (await now()) + 4n * 86400n);
  const pause = await capture("paused", "Releases paused", 2, ["paused-releases"]);
  assert.deepEqual(pause.supply, amounts);
  await act(ratifier, "unpause", 1);
  await release(1n, cap * 2n / 5n);
  await capture("released", "40% released", 2);
  await branch(async () => {
    await warp(BigInt(p.latestSettlementTime));
    await capture("release-due", "Release deadline", 2, ["release-due"]);
    await warp(BigInt(p.latestSettlementTime) + 1n);
    const failure = await capture("failure", "Partial release failed", 3, ["settlement-failed"]);
    assert.equal(failure.cash.reserve, 210000_000000n);
    assert(!failure.book.failureRecorded);
    await act(source, "recordFailure");
    for (const who of [seller, second, third]) await act(who, "claim");
    const first = await capture("partial", "60% principal paid", 3, ["settlement-failed"]);
    assert.equal(first.book.paid, failure.cash.reserve);
    await warp((await now()) + 90n * 86400n);
    await act(source, "depositRedemption", cap - first.book.paid);
    for (const who of [seller, second, third]) await act(who, "claim");
    const recovered = await capture("recovered", "Late principal recovery", 3);
    assert.equal(recovered.book.paid, cap);
    assert.equal(recovered.cash.usdc, 0n);
    for (const [i, amount] of amounts.entries()) assert.equal(await balance(holders[i]), amount);
  });
  await release(2n, cap * 3n / 5n);
  assert.equal(await balance(p.settlementRecipient), cap);
  await branch(async () => {
    const last = BigInt(p.latestSettlementTime), end = last + BigInt(p.confirmationGrace);
    await warp(last - 60n);
    await capture("due", "Confirmation due", 2, ["confirmation-due"]);
    await warp(last + 1n);
    await capture("grace", "Confirmation overdue", 2, ["confirmation-late"]);
    await warp(end);
    await capture("last", "End of confirmation grace", 2, ["confirmation-late", "grace-ending"]);
    await warp(end + 1n);
    const failed = await capture("expired", "Grace expired", 3, ["settlement-failed"]);
    assert.equal(failed.cash.reserve, 0n);
    assert.equal(failed.outstanding[1], cap);
  });
  const start = locked.info.lockedInAt;
  const maturity = start + 182n * 86400n;
  await act(administrator, "confirmSettlement", start, maturity);
  await capture("active", "Investment confirmed", 4);
  await warp(maturity - 3600n);
  await capture("maturing", "One hour to maturity", 4, ["maturity-due"]);
  await warp(maturity);
  const costs = 1250_000000n;
  await act(administrator, "proposeRecoveryCosts", costs, costPayee);
  await act(authoriser, "approveRecoveryCosts");
  const due = sum((await info()).owed);
  const principal = cap * 2n / 5n;
  await act(source, "depositRedemption", costs + principal);
  const funded = await capture("instalment", "First repayment", 5, ["payment-due"]);
  assert.equal(funded.cash.unpaidCosts, costs);
  assert.equal(funded.cash.reserve, principal);
  await act(costPayee, "withdrawRecoveryCosts");
  assert.equal(await balance(costPayee), costs);
  const moved = 5000_000000n;
  await send(seller, contracts.Kite.address, "transfer", buyer, moved);
  await act(seller, "claim");
  const transfer = await capture("trade", "Transfer after payment", 5, ["payment-due"]);
  assert.equal(transfer.book.paid, amounts[0] * 2n / 5n);
  const extra = 10_000000n;
  await act(source, "depositRedemption", due - costs - principal + extra);
  await capture("funded", "Redemption funded", 5);
  for (const who of [buyer, third, second, seller]) await act(who, "claim");
  const paid = await capture("paid", "All four holders paid", 5);
  const future = moved * (BigInt(p.factors[0]) - 2n * WAD / 5n);
  const expected = amounts.map((amount, i) => (amount * BigInt(p.factors[i]) - (i === 0 ? future : 0n)) / WAD);
  expected.push(future / WAD);
  for (const [i, holder] of holders.entries()) assert.equal(await balance(holder), expected[i]);
  assert.equal(paid.book.paid, sum(expected));
  assert.equal(paid.cash.surplus, due + extra - costs - sum(expected));
  assert.equal(sum(paid.supply), 0n);
  await act(source, "sweepSurplus");
  assert.equal(await balance(p.reconciliationAddress), paid.cash.surplus);

  const data = encodeFunctionData({ abi: cohortPoolAbi, functionName: "resolve" });
  const operation = label => [pool, 0n, data, zeroHash, keccak256(toHex(label))];
  const delay = BigInt(p.timelockDelay);
  const cancelled = operation("cancelled rehearsal");
  await send(proposer, timelock, "schedule", ...cancelled, delay);
  const opId = await client.readContract({ address: timelock, abi: gov, functionName: "hashOperation", args: cancelled });
  await send(canceller, timelock, "cancel", opId);
  const resolution = operation("approved rehearsal");
  await send(proposer, timelock, "schedule", ...resolution, delay);
  const scheduled = await capture("scheduled", "Resolution scheduled", 5, ["governance-queued"]);
  assert.equal(scheduled.book.counts.Cancelled, 1);
  await warp(scheduled.timestamp + delay);
  await send(proposer, timelock, "execute", ...resolution);
  const resolved = await capture("resolved", "Resolution complete", 6);
  assert.equal(resolved.cash.usdc, 0n);
  assert.equal(resolved.book.deposited, resolved.book.paid + resolved.book.costs + resolved.book.swept);
  return scenarios;
}

export function rehearse({ settlement = false } = {}) {
  return withReplica([source, ...holders, costPayee, operator, authoriser, administrator,
    eligibilityAdmin, guardian, ratifier, proposer, canceller, ...(settlement ? prepared : [])],
    replica => exercise(replica, settlement));
}

if (import.meta.main) console.log(json(await rehearse()));
