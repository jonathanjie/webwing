/** Read-only verification of the original cohort's bridge, subscriptions, issuance and settlement. */
import assert from "node:assert/strict";
import {
  createPublicClient, decodeEventLog, decodeFunctionData, encodeFunctionData, encodePacked, erc20Abi,
  formatEther, getAddress, http, padHex, parseAbi, zeroAddress,
} from "viem";
import { baseSepolia } from "viem/chains";
import { cohortPoolAbi as cohort } from "../../site/src/app/chain/abi.ts";
import deployment from "../../deployments/testnet/84532.json" with { type: "json" };
import first from "../../deployments/testnet/84532/first-subscription.json" with { type: "json" };
import record from "../../deployments/testnet/84532/settlement.json" with { type: "json" };
import plan from "../../deploy/settlement/plan.json" with { type: "json" };
import { checkInclusion } from "./settlement.mjs";
import { finality } from "./receipt.mjs";
import { json } from "./read.mjs";

const { transactions, bridge, asset, pool, recipient } = record;
const { deployer, contracts, parameters } = deployment;
const { operator, authoriser, administrator } = parameters.roles;
const { gliderWallet: glider, fundingWallet: flyer } = plan;
const holders = [first.subscriber, glider, flyer];
const tokens = ["Kite", "Glider", "Flyer"].map(name => contracts[name].address);
const units = [first.amount, plan.gliderUnits, plan.flyerUnits].map(BigInt);
const [k, g, f] = units, cap = k + g + f, id = BigInt(record.proposal);
const valueDate = BigInt(record.valueDate), maturity = BigInt(record.maturity);
const messenger = "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA";
const minter = "0xb43db544E2c27092c107639Ad201b3dEfAbcF192";
const transmitter = "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275";
const stellarMessenger = "0xda6f9ee0786c812344d82817ef19b648b4af120f8bd10bf658e6b99eacff24b8";
const stellarUSDC = "0x5045cd5ec0729a768fd5ad02505852df4f028dce830e5ac52209ba48483b2f01";
const stellarAccount = "0x88c9b8f447e04dca9f9c31d7f814e0370cd3168c21ecbf268737b897faced68d";
const circle = parseAbi([
  "function receiveMessage(bytes message,bytes attestation) returns (bool)",
  "event Mint(address indexed minter,address indexed to,uint256 amount)",
  "event MintAndWithdraw(address indexed mintRecipient,uint256 amount,address indexed mintToken,uint256 feeCollected)",
  "event MessageReceived(address indexed caller,uint32 sourceDomain,bytes32 indexed nonce,bytes32 sender,uint32 indexed finality,bytes messageBody)",
]);

// CCTP V2 body uses six decimals even when the source burns seven-decimal Stellar USDC.
const body = encodePacked(
  ["uint32","bytes32","bytes32","uint256","bytes32","uint256","uint256","uint256"],
  [1, stellarUSDC, padHex(flyer), g + f, stellarAccount, 0n, 0n, 0n],
).toLowerCase();
const message = encodePacked(
  ["uint32","uint32","uint32","bytes32","bytes32","bytes32","bytes32","uint32","uint32","bytes"],
  [1, 27, 6, bridge.eventNonce, stellarMessenger, padHex(messenger), padHex(deployer), 2000, 2000, body],
).toLowerCase();
const transfer = (from, to, value, token = asset) => [token, "Transfer", { from, to, value }];
const approve = (owner, value) => [asset, "Approval", { owner, spender: pool, value }];
const subscription = (holder, amount, poolTotal) => [pool, "Subscribed", { holder, amount, holderTotal: amount, poolTotal }];
const steps = {
  bridge: [deployer, transmitter, "receiveMessage", null, [
    [asset, "Mint", { minter, to: flyer, amount: g + f }], transfer(zeroAddress, flyer, g + f),
    [messenger, "MintAndWithdraw", { mintRecipient: flyer, amount: g + f, mintToken: asset, feeCollected: 0n }],
    [transmitter, "MessageReceived", { caller: deployer, sourceDomain: 27, nonce: bridge.eventNonce,
      sender: stellarMessenger, finality: 2000, messageBody: body }],
  ]],
  split: [flyer, asset, "transfer", [glider, g], [transfer(flyer, glider, g)]],
  approveGlider: [glider, asset, "approve", [pool, g], [approve(glider, g)]],
  glider: [glider, pool, "subscribe", [g, false], [transfer(glider, pool, g), subscription(glider, g, k + g)]],
  approveFlyer: [flyer, asset, "approve", [pool, f], [approve(flyer, f)]],
  flyer: [flyer, pool, "subscribe", [f, false], [
    transfer(flyer, pool, f), subscription(flyer, f, cap), [pool, "LockedIn", { timestamp: valueDate }],
  ]],
  issue: [operator, pool, "mintTokens", [holders], holders.flatMap((holder, cls) => [
    transfer(zeroAddress, holder, units[cls], tokens[cls]), [pool, "TokensMinted", { holder, cls, amount: units[cls] }],
  ])],
  propose: [operator, pool, "proposeRelease", [cap], [[pool, "ReleaseProposed", { id, amount: cap }]]],
  approve: [authoriser, pool, "approveRelease", [id], [[pool, "ReleaseApproved", { id }]]],
  release: [operator, pool, "executeRelease", [id], [
    transfer(pool, recipient, cap), [pool, "ReleaseExecuted", { id, amount: cap, recipient }],
  ]],
  confirm: [administrator, pool, "confirmSettlement", [valueDate, maturity],
    [[pool, "SettlementConfirmed", { valueDate, maturity }]]],
};

export function checkSettlementCall(step, input, logs) {
  const [, to, functionName, args, expected] = steps[step];
  if (step === "bridge") {
    const call = decodeFunctionData({ abi: circle, data: input });
    assert.equal(call.functionName, functionName);
    assert.equal(call.args[0], message);
    assert(call.args[1].length > 2);
    assert.equal(input, encodeFunctionData({ abi: circle, functionName, args: call.args }));
  } else {
    assert.equal(input, encodeFunctionData({ abi: to === pool ? cohort : erc20Abi, functionName, args }));
  }
  assert.equal(logs.length, expected.length);
  for (const [i, log] of logs.entries()) {
    const [address, name, values] = expected[i];
    assert.equal(getAddress(log.address), address);
    const abi = address === pool ? cohort : ["Mint","MintAndWithdraw","MessageReceived"].includes(name) ? circle : erc20Abi;
    const event = decodeEventLog({ abi, topics: log.topics, data: log.data, strict: true });
    assert.equal(event.eventName, name);
    assert.deepEqual(event.args, values);
  }
}

export function checkConfirmation({ info, escrow, received, allocations, allowances }) {
  assert.equal(info.stage, 4);
  assert.equal(info.totalAccepted, cap);
  assert.equal(info.totalMinted, cap);
  assert.equal(info.released, cap);
  assert.equal(info.lockedInAt, valueDate);
  assert.equal(info.valueDate, valueDate);
  assert.equal(info.maturity, maturity);
  assert.deepEqual(info.supply, units);
  assert.deepEqual(info.owed, record.owedAtConfirmation.map(BigInt));
  assert.deepEqual(info.funded, [0n,0n,0n,0n]);
  assert.equal(escrow, 0n);
  assert.equal(received, cap);
  assert.deepEqual(allocations, units);
  assert.deepEqual(allowances, [0n,0n,0n]);
}

async function verifyPeer(name, url) {
  const client = createPublicClient({
    chain: baseSepolia, batch: { multicall: { batchSize: 8192 } },
    transport: http(url, { retryCount: 2, timeout: 15000, batch: { batchSize: 4 }, fetchOptions: { redirect: "error" } }),
  });
  assert.equal(await client.getChainId(), 84532);
  let fee = 0n, previous = plan.forkBlock;
  for (const [step, entry] of Object.entries(transactions)) {
    const [from, to] = steps[step];
    assert(Number.isSafeInteger(entry.block) && entry.block > previous);
    previous = entry.block;
    const [tx, receipt, header] = await Promise.all([
      client.getTransaction({ hash: entry.hash }), client.getTransactionReceipt({ hash: entry.hash }),
      client.getBlock({ blockNumber: BigInt(entry.block) }),
    ]);
    fee += checkInclusion(entry, tx, receipt, header, from, to);
    assert.equal(tx.value, 0n);
    checkSettlementCall(step, tx.input, receipt.logs);
  }
  assert.equal(fee, BigInt(record.feeTotalWei));
  const at = BigInt(transactions.confirm.block);
  const read = (blockNumber, address, functionName, ...args) =>
    client.readContract({ address, abi: address === pool ? cohort : erc20Abi, functionName, args, blockNumber });
  const balance = (block, who) => read(block, asset, "balanceOf", who);
  const minted = BigInt(transactions.bridge.block), released = BigInt(transactions.release.block);
  const cashTrail = await Promise.all([
    balance(minted - 1n, flyer), balance(minted, flyer), balance(minted, pool),
    balance(BigInt(transactions.glider.block), pool), balance(BigInt(transactions.flyer.block), pool),
    balance(BigInt(transactions.issue.block), pool), balance(released - 1n, pool), balance(released - 1n, recipient),
    balance(released, pool), balance(released, recipient),
  ]);
  assert.deepEqual(cashTrail, [0n, g + f, k, k + g, cap, cap, cap, 0n, 0n, cap]);
  const [info, escrow, received, allocations, allowances] = await Promise.all([
    read(at, pool, "poolInfo"), balance(at, pool), balance(at, recipient),
    Promise.all(tokens.map((token, i) => read(at, token, "balanceOf", holders[i]))),
    Promise.all(holders.map(holder => read(at, asset, "allowance", holder, pool))),
  ]);
  checkConfirmation({ info, escrow, received, allocations, allowances });
  const [safe, finalized, anchor] = await Promise.all([
    client.getBlock({ blockTag: "safe" }), client.getBlock({ blockTag: "finalized" }), client.getBlock({ blockNumber: at }),
  ]);
  assert.equal(anchor.hash, transactions.confirm.blockHash);
  return { escrow, peer: { name, safe: Number(safe.number), finalized: Number(finalized.number) } };
}

export async function verifyIssuance() {
  assert(record.testnet && deployment.testnet && first.testnet);
  for (const r of [record, plan, deployment, first]) assert.equal(r.chainId, 84532);
  assert.equal(pool, contracts.CohortPool.address);
  assert.equal(pool, first.pool);
  assert.equal(asset, parameters.usdt);
  assert.equal(asset, "0x036CbD53842c5426634e7929541eC2318f3dCF7e");
  assert.equal(recipient, parameters.settlementRecipient);
  assert.equal(bridge.sourceAccount, "GCEMTOHUI7QE3SU7TQY5P6AU4A3QZUYWRQQ6ZPZGQ433RF72Z3LI3MIJ");
  assert.equal(bridge.sourceToken, "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA");
  assert.equal(bridge.transmitter, transmitter);
  assert.equal(bridge.recipient, flyer);
  assert.equal(BigInt(bridge.amount), g + f);
  assert.deepEqual([bridge.sourceDomain, bridge.destinationDomain, bridge.fee], [27,6,"0"]);
  assert.deepEqual(Object.keys(transactions), Object.keys(steps));
  assert.deepEqual(record.issued.map(BigInt), units);
  assert.equal(cap, BigInt(parameters.cap));
  assert.equal(cap, BigInt(record.released));
  const wad = 10n ** 18n, floor = BigInt(parameters.floorFactor);
  const roundUp = n => (n + wad - 1n) / wad;
  const premium = units.reduce((sum, amount, i) => sum + amount * (BigInt(parameters.factors[i]) - floor), 0n);
  assert.deepEqual(record.owedAtConfirmation.map(BigInt), [0n, cap, roundUp(cap * (floor - wad)), roundUp(premium)]);
  assert.equal(valueDate * 1000n, BigInt(Date.parse(transactions.flyer.timestamp)));
  assert.equal(maturity - valueDate, BigInt(plan.termDays) * 86400n);
  const results = await Promise.all([
    verifyPeer("PublicNode", "https://base-sepolia-rpc.publicnode.com"),
    verifyPeer("Base", "https://sepolia.base.org"),
  ]);
  const peers = results.map(r => r.peer);
  assert.equal(results[0].escrow, results[1].escrow);
  return { ...record, peers, escrowAtConfirmation: results[0].escrow, feeETH: formatEther(BigInt(record.feeTotalWei)),
    finality: finality(peers, transactions.confirm.block), checkedAt: new Date().toISOString() };
}

if (import.meta.main) console.log(json(await verifyIssuance()));
