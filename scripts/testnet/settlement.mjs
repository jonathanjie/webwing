/** Public reads only. Verify the six setup receipts and measure the outstanding test USDC requirement. */
import assert from "node:assert/strict";
import {
  createPublicClient, encodeAbiParameters, encodeFunctionData, erc20Abi, formatEther, getAddress,
  http, keccak256, parseAbiParameters, parseEventLogs,
} from "viem";
import { baseSepolia } from "viem/chains";
import { cohortPoolAbi, eligibilityRegistryAbi } from "../../site/src/app/chain/abi.ts";
import deployment from "../../deployments/testnet/84532.json" with { type: "json" };
import first from "../../deployments/testnet/84532/first-subscription.json" with { type: "json" };
import setup from "../../deployments/testnet/84532/settlement-setup.json" with { type: "json" };
import plan from "../../deploy/settlement/plan.json" with { type: "json" };
import { readBase, json } from "./read.mjs";
import { finality } from "./receipt.mjs";

const { contracts, deployer, parameters: terms } = deployment;
const { operator, authoriser, administrator, eligibilityAdmin } = terms.roles;
const { pool, asset, subscriber } = first;
const registry = contracts.EligibilityRegistry.address;
const { fundingWallet, gliderWallet } = plan;
const gasRecipients = { subscriber02Gas: fundingWallet, subscriber03Gas: gliderWallet, operatorGas: operator,
  authoriserGas: authoriser, administratorGas: administrator };
const gas = BigInt(setup.gasPerWalletWei);
const wallets = [fundingWallet, gliderWallet];
const refs = wallets.map(a => keccak256(encodeAbiParameters(parseAbiParameters("string,address"), ["WebWing test subscriber", a])));
const deadline = BigInt(terms.deadline);
const batch = encodeFunctionData({ abi: eligibilityRegistryAbi, functionName: "setEligibilityBatch",
  args: [wallets, [deadline, deadline], refs] });
const expected = [BigInt(first.amount), BigInt(plan.gliderUnits), BigInt(plan.flyerUnits)];
const cap = BigInt(terms.cap);
const gap = expected[1] + expected[2];
const minus = (required, available) => required > available ? required - available : 0n;

export function checkInclusion(entry, tx, receipt, header, from, to) {
  assert.equal(tx.chainId, 84532);
  assert.equal(tx.hash, entry.hash);
  assert.equal(receipt.status, "success");
  assert.equal(receipt.transactionHash, entry.hash);
  assert.equal(header.hash, entry.blockHash);
  assert.equal(header.number, BigInt(entry.block));
  assert.equal(header.transactions[receipt.transactionIndex], entry.hash);
  assert.equal(tx.transactionIndex, receipt.transactionIndex);
  assert.equal(Number(header.timestamp) * 1000, Date.parse(entry.timestamp));
  for (const obj of [tx, receipt]) {
    assert.equal(obj.blockHash, header.hash);
    assert.equal(obj.blockNumber, header.number);
    assert.equal(getAddress(obj.from), from);
    assert.equal(getAddress(obj.to), to);
  }
  const fee = receipt.gasUsed * receipt.effectiveGasPrice + receipt.l1Fee;
  assert.equal(fee, BigInt(entry.feeWei));
  return fee;
}

export function setupReceipt(step, tx, receipt, header) {
  const entry = setup.transactions[step];
  const grant = step === "testEligibility";
  assert(grant || Object.hasOwn(gasRecipients, step));
  const fee = checkInclusion(entry, tx, receipt, header, grant ? eligibilityAdmin : deployer,
    grant ? registry : gasRecipients[step]);
  assert.equal(tx.value, grant ? 0n : gas);
  assert.equal(tx.input, grant ? batch : "0x");
  if (grant) {
    assert.equal(receipt.logs.length, 2);
    for (const log of receipt.logs) assert.equal(getAddress(log.address), registry);
    const events = parseEventLogs({ abi: eligibilityRegistryAbi, eventName: "EligibilitySet", logs: receipt.logs, strict: true });
    assert.deepEqual(events.map(e => e.args), wallets.map((wallet, i) => ({ wallet, expiry: deadline, ref: refs[i] })));
  } else assert.deepEqual(receipt.logs, []);
  return fee;
}

// A deposit in a wallet is not an accepted subscription. Do not suggest additional funding for a changed plan.
export function fundingState(base, holders) {
  const [kite, glider, flyer] = holders;
  const planned = { expected, fundingWallet, termDays: plan.termDays, holders };
  if (base.info.stage !== 0 || base.timestamp >= deadline)
    return { ...planned, status: "Subscriptions closed", needed: null };
  if (base.info.totalAccepted !== expected[0] || base.remaining !== gap || base.cash.escrow !== expected[0]
      || base.cash.difference !== 0n || base.checks.length === 0 || base.checks.some(c => !c.ok) || base.pauses.length
      || base.alerts.some(a => a.severity === "urgent")
      || kite.accepted !== expected[0] || glider.accepted !== 0n || flyer.accepted !== 0n
      || holders.some(h => !h.eligible || h.expiry !== deadline || h.frozen || h.minted || h.allowance !== 0n))
    return { ...planned, status: "Review changed conditions", needed: null };
  const split = minus(expected[1], glider.cash);
  const needed = minus(expected[2] + split, flyer.cash);
  return { ...planned, split, needed, status: needed ? "Awaiting test USDC" : "Funded wallets · review before subscribing" };
}

async function verifyPeer(name, url, base) {
  const client = createPublicClient({
    chain: baseSepolia, batch: { multicall: { batchSize: 8192 } },
    transport: http(url, { retryCount: 1, timeout: 15000, batch: { batchSize: 4 }, fetchOptions: { redirect: "error" } }),
  });
  assert.equal(await client.getChainId(), 84532);
  let fees = 0n;
  for (const [step, { hash, block }] of Object.entries(setup.transactions)) {
    const [tx, receipt, header] = await Promise.all([
      client.getTransaction({ hash }), client.getTransactionReceipt({ hash }), client.getBlock({ blockNumber: BigInt(block) }),
    ]);
    fees += setupReceipt(step, tx, receipt, header);
  }
  assert.equal(fees, BigInt(setup.feeTotalWei));
  const read = (address, abi, functionName, ...args) =>
    client.readContract({ address, abi, functionName, args, blockNumber: base.height });
  const holders = await Promise.all([subscriber, gliderWallet, fundingWallet].map(async address => {
    const [h, cash, allowance] = await Promise.all([
      read(pool, cohortPoolAbi, "holderInfo", address),
      read(asset, erc20Abi, "balanceOf", address), read(asset, erc20Abi, "allowance", address, pool),
    ]);
    return { address, cash, allowance, accepted: h.accepted, eligible: h.eligible, expiry: h.eligibleUntil,
      minted: h.minted, frozen: h.frozen };
  }));
  const [safe, finalized, anchor] = await Promise.all([
    client.getBlock({ blockTag: "safe" }), client.getBlock({ blockTag: "finalized" }),
    client.getBlock({ blockNumber: base.height }),
  ]);
  assert.equal(anchor.hash, base.hash);
  return { holders, peer: { name, safe: Number(safe.number), finalized: Number(finalized.number) } };
}

export async function verifySetup(base) {
  for (const input of [deployment, first, setup, plan, base]) assert.equal(input.chainId, 84532);
  assert(deployment.testnet && setup.testnet && first.testnet && !base.local);
  assert.equal(pool, contracts.CohortPool.address);
  assert.equal(pool, base.pool);
  assert.equal(asset, terms.usdt);
  assert.equal(asset, "0x036CbD53842c5426634e7929541eC2318f3dCF7e");
  assert.equal(gas, 10_000_000_000_000n);
  assert.equal(expected[0] + gap, cap);
  assert.equal(terms.assetDecimals, 6);
  assert.equal(plan.termDays, 182);
  const floors = terms.tierFloors.map(BigInt);
  for (const [i,n] of expected.entries()) assert(n >= floors[i] && (i === 2 || n < floors[i+1]));
  assert.equal(base.info.cap, cap);
  assert.equal(base.info.deadline, deadline);
  const parties = [subscriber, ...Object.values(gasRecipients), deployer, eligibilityAdmin,
    terms.settlementRecipient, pool, asset, registry];
  assert.equal(new Set(parties.map(getAddress)).size, parties.length);
  assert.deepEqual(Object.keys(setup.transactions), [...Object.keys(gasRecipients), "testEligibility"]);
  const blocks = Object.values(setup.transactions).map(tx => tx.block);
  assert(blocks.every((n,i) => n > (i ? blocks[i-1] : first.transactions.subscribe.block)));
  assert.equal(setup.transactions.testEligibility.block, plan.forkBlock);
  assert.equal(setup.transactions.testEligibility.blockHash, plan.forkHash);
  assert(base.height >= BigInt(plan.forkBlock));
  const results = await Promise.all([
    verifyPeer("PublicNode", "https://base-sepolia-rpc.publicnode.com", base),
    verifyPeer("Base", "https://sepolia.base.org", base),
  ]);
  const holders = results[0].holders;
  assert.deepEqual(holders, results[1].holders);
  const peers = results.map(res => res.peer);
  return { ...setup, ...fundingState(base, holders), asset, peers, finality: finality(peers, plan.forkBlock),
    gasEach: formatEther(gas), feeETH: formatEther(BigInt(setup.feeTotalWei)), recipient: terms.settlementRecipient };
}

if (import.meta.main) {
  const b = await readBase();
  console.log(json({ block: b.height, hash: b.hash, accepted: b.info.totalAccepted, escrow: b.cash.escrow,
    issued: b.info.totalMinted, released: b.info.released, remaining: b.remaining, setup: await verifySetup(b) }));
}
