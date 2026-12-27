/** Local-only, cold transaction measurements on the serialized Base testnet fixture. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createPublicClient, encodeFunctionData, erc20Abi, getAddress, http, keccak256, toHex,
} from "viem";
import { cohortPoolAbi, eligibilityRegistryAbi } from "../site/src/app/chain/abi.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = file => JSON.parse(readFileSync(join(root, file)));
const record = read("deployments/testnet/84532.json");
const { parameters: p, deployer: source, contracts } = record;
const { operator, authoriser, administrator, eligibilityAdmin } = p.roles;
const pool = contracts.CohortPool.address;
const registry = contracts.EligibilityRegistry.address;
const cash = p.usdt;
const cap = BigInt(p.cap);
const minimum = BigInt(p.minimum);
const names = ["Kite", "Glider", "Flyer"];
const flag = process.argv[2];
const mixed = flag === "--mixed";
const secondary = flag === "--secondary";
assert.equal(process.argv.length, mixed || secondary ? 3 : 2,
  "Usage: node scripts/stress-batches.mjs [--mixed | --secondary]");
// Put all three classes in the first page, where minting first initializes their supplies.
const tiers = secondary ? [2] : mixed ? [2, 1, ...Array(225).fill(0)] : Array(350).fill(0);
const count = tiers.length;
const amounts = secondary ? [cap] : tiers.map(tier => BigInt(p.tierFloors[tier]));
const holdings = names.map((_, i) => tiers.filter(t => t === i).length);
const subtotal = n => amounts.slice(0, n).reduce((a, b) => a + b, 0n);
const txLimit = 2 ** 24;
const blockLimit = 120_000_000;
const pageSize = 64;
const deposited = 1_000_000_000_000n;
const payees = Array.from({ length: secondary ? 1025 : count }, (_, i) =>
  getAddress("0x" + keccak256(toHex(`WebWing local load holder ${i}`)).slice(-40)));
const holders = payees.slice(0, count);
const localId = 31337;
assert.equal(record.chainId, 84532);
assert.equal(minimum, BigInt(p.tierFloors[0]));
assert.equal(subtotal(count), cap);
const alloc = read("deployments/.stress/84532.json");
for (const { address, runtimeHash } of Object.values(contracts)) {
  assert.equal(keccak256(alloc[address.toLowerCase()].code), runtimeHash, address);
}
for (const address of [source, ...payees, eligibilityAdmin, operator, authoriser, administrator]) {
  assert(!alloc[address.toLowerCase()]);
  alloc[address.toLowerCase()] = { balance: toHex(10n ** 20n) };
}
const genesis = {
  config: { chainId: localId }, timestamp: toHex(Date.parse(record.poolTimestamp) / 1000),
  baseFeePerGas: "0x0", gasLimit: toHex(blockLimit), alloc,
};
const folder = mkdtempSync(join(tmpdir(), "webwing-gas-"));
const path = join(folder, "genesis.json");
writeFileSync(path, JSON.stringify(genesis), { mode: 0o600 });
const node = spawn("anvil", [
  "--host", "127.0.0.1", "--port", "0", "--no-cors", "--accounts", "0", "--auto-impersonate",
  "--chain-id", String(localId), "--gas-limit", String(blockLimit), "--hardfork", "osaka",
  "--enable-tx-gas-limit", "--init", path,
], { stdio: ["ignore", "pipe", "pipe"], env: { PATH: process.env.PATH, HOME: folder, NO_COLOR: "1" } });
const stop = () => node.kill("SIGTERM");
process.once("exit", stop);
function ready() {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Local Anvil startup timeout")), 15000);
    let output = "";
    const inspect = chunk => {
      output += chunk.toString();
      const host = output.match(/Listening on (127\.0\.0\.1:\d+)\s/);
      if (host) {
        clearTimeout(timeout);
        node.stdout.off("data", inspect);
        resolve("http://" + host[1]);
      }
    };
    node.stdout.on("data", inspect);
    node.stderr.on("data", text => process.stderr.write(text));
    node.once("error", reject);
    node.once("exit", () => { clearTimeout(timeout); reject(new Error("Local Anvil exited before startup")); });
  });
}

async function exercise(endpoint) {
  // The endpoint always comes from this script's ephemeral loopback child, never an environment variable.
  const client = createPublicClient({ transport: http(endpoint, {
    retryCount: 0, fetchOptions: { redirect: "error" },
  }) });
  const rpc = (method, ...params) => client.request({ method, params });
  const version = await rpc("web3_clientVersion");
  assert.match(version, /^anvil\//i);
  assert.equal(await client.getChainId(), localId);
  const env = await rpc("anvil_nodeInfo");
  assert.equal(env.hardFork, "Osaka");
  assert.equal(Number(env.environment.gasLimit), blockLimit);
  const readCall = (address, abi, functionName, args = []) =>
    client.readContract({ address, abi, functionName, args });
  const balance = address => readCall(cash, erc20Abi, "balanceOf", [address]);
  const info = () => readCall(pool, cohortPoolAbi, "poolInfo");
  const abiFor = to => to === pool ? cohortPoolAbi : to === registry ? eligibilityRegistryAbi : erc20Abi;
  const samples = new Map();
  function submit(from, to, fn, args, gas = 800_000) {
    const data = encodeFunctionData({ abi: abiFor(to), functionName: fn, args });
    return rpc("eth_sendTransaction", {
      from, to, data, gas: toHex(gas), gasPrice: toHex(1_000_000_000), chainId: toHex(localId),
    });
  }
  async function recordReceipt(hash, fn, probe = false) {
    const receipt = await client.waitForTransactionReceipt({
      hash, pollingInterval: 5, timeout: 15000, checkReplacement: false,
    });
    const used = Number(receipt.gasUsed);
    if (probe) return { gasUsed: used, success: receipt.status === "success" };
    assert.equal(receipt.status, "success", fn);
    if (!samples.has(fn)) samples.set(fn, []);
    samples.get(fn).push(used);
  }
  const send = async (from, to, fn, args, gas, probe) =>
    recordReceipt(await submit(from, to, fn, args, gas), to === contracts.Flyer.address ? "flyerTransfer" : fn, probe);
  assert.equal(await balance(source), deposited);
  assert.equal(await balance(pool), 0n);
  assert.equal((await info()).totalAccepted, 0n);
  for (let i = 0; i < payees.length; i += pageSize) {
    const page = payees.slice(i, i + pageSize);
    await send(eligibilityAdmin, registry, "setEligibilityBatch",
      [page, page.map(() => p.latestSettlementTime + 365 * 86400), page.map(a => keccak256(a))], txLimit);
  }
  for (const [i, holder] of holders.entries()) {
    await send(source, cash, "transfer", [holder, amounts[i]]);
    await send(holder, cash, "approve", [pool, amounts[i]]);
    await send(holder, pool, "subscribe", [amounts[i], false]);
  }
  assert.equal(await balance(pool), cap);
  const locked = await info();
  assert.equal(locked.totalAccepted, cap);
  assert.equal(locked.stage, 2);

  // Measure each size on a fresh, fully subscribed cohort with no tokens yet issued.
  const batches = [];
  const sizes = [1, 16, 32, 64, 96, 128, 160, 180, 185, 186, 187, 188, 189, 190, 191, 192, 224, 256];
  for (const size of [...sizes.filter(n => n < count), count]) {
    const state = await rpc("evm_snapshot");
    const result = await send(source, pool, "mintTokens", [holders.slice(0, size)], txLimit, true);
    if (!result.success) assert(result.gasUsed > txLimit * 0.98, "Unexpected failure below the gas budget");
    assert.equal((await info()).totalMinted, result.success ? subtotal(size) : 0n);
    assert(await rpc("evm_revert", state));
    batches.push({ size, ...result });
  }
  assert.equal((await info()).totalMinted, 0n);
  for (let i = 0; i < count; i += pageSize) {
    await send(source, pool, "mintTokens", [holders.slice(i, i + pageSize)], txLimit);
    assert.equal((await info()).totalMinted, subtotal(i + pageSize));
  }
  for (const [i, name] of names.entries()) {
    assert.equal(await readCall(contracts[name].address, erc20Abi, "totalSupply"),
      amounts.reduce((sum, value, j) => sum + (tiers[j] === i ? value : 0n), 0n));
  }
  await send(operator, pool, "proposeRelease", [cap]);
  await send(authoriser, pool, "approveRelease", [1n]);
  await send(operator, pool, "executeRelease", [1n]);
  assert.equal(await balance(p.settlementRecipient), cap);
  const maturity = locked.lockedInAt + 182n * 86400n;
  await send(administrator, pool, "confirmSettlement", [locked.lockedInAt, maturity]);
  const owed = (await info()).owed.reduce((a, b) => a + b);
  await rpc("evm_setNextBlockTimestamp", Number(maturity));
  await send(source, cash, "approve", [pool, owed]);
  const wad = 10n ** 18n;
  const perHolder = names.map((_, i) => BigInt(p.tierFloors[i]) * BigInt(p.factors[i]) / wad);
  const expected = tiers.map(i => perHolder[i]);
  const classes = Object.fromEntries(names.flatMap((name, i) =>
    holdings[i] ? [[name, { holders: holdings[i], microUSDCPerHolder: perHolder[i] }]] : []));
  if (secondary) {
    const buyers = payees.slice(1);
    const lot = cap / BigInt(buyers.length);
    assert.equal(lot * BigInt(buyers.length), cap);
    const first = cap * 2n / 5n;
    await send(source, pool, "depositRedemption", [first]);
    const each = lot * (BigInt(p.factors[2]) - 2n * wad / 5n) / wad;
    expected[0] = first;
    for (const buyer of buyers) {
      await send(holders[0], contracts.Flyer.address, "transfer", [buyer, lot]);
      expected.push(each);
    }
    classes.Flyer = { holders: 1, microUSDCToSeller: first, buyers: buyers.length, microUSDCPerBuyer: each };
    await send(source, pool, "depositRedemption", [owed - first]);
  } else {
    await send(source, pool, "depositRedemption", [owed]);
  }
  // Queue the entire redemption cohort before producing any blocks on the isolated node.
  await rpc("evm_setAutomine", false);
  const pending = new Set();
  for (const who of payees) pending.add(await submit(who, pool, "claim", []));
  assert.equal(pending.size, payees.length);
  const claimBlocks = [];
  while (pending.size > 0) {
    await rpc("evm_mine");
    const block = await rpc("eth_getBlockByNumber", "latest", false);
    assert(block.transactions.length > 0, "Local claims queue stalled");
    for (const hash of block.transactions) {
      assert(pending.delete(hash));
      await recordReceipt(hash, "claim");
    }
    claimBlocks.push({ count: block.transactions.length, gasUsed: Number(block.gasUsed) });
  }
  assert.equal(claimBlocks.reduce((sum, b) => sum + b.gasUsed, 0),
    samples.get("claim").reduce((a, b) => a + b));
  let paid = 0n;
  for (const [i, who] of payees.entries()) {
    const received = await balance(who);
    assert.equal(received, expected[i]);
    paid += received;
  }
  const residual = await balance(pool);
  for (const name of names)
    assert.equal(await readCall(contracts[name].address, erc20Abi, "totalSupply"), 0n);
  assert.equal(paid + residual, owed);
  assert.equal((await info()).surplus, residual);
  assert(residual <= BigInt(payees.length + 1));
  assert.equal(await balance(source) + cap + paid + residual, deposited);
  const stats = {};
  for (const [fn, costs] of samples) {
    costs.sort((a, b) => a - b);
    const percentile = q => costs[Math.ceil(costs.length * q) - 1];
    stats[fn] = { count: costs.length, min: costs[0], median: percentile(0.5), p95: percentile(0.95), max: costs.at(-1) };
  }
  return {
    sourceChain: record.chainId, sourceBlock: record.poolBlock, localChain: localId, version,
    hardfork: env.hardFork, txLimit, blockLimit, pageSize, count, classes, batches, claimBlocks,
    lifecycleTransactions: [...samples.values()].reduce((n, x) => n + x.length, 0), stats,
    microUSDC: { owed, paid, residual },
  };
}

try {
  const result = await exercise(await ready());
  console.log(JSON.stringify(result, (_, v) => typeof v === "bigint" ? v.toString() : v, 2));
} finally {
  if (node.pid && node.exitCode === null && !node.signalCode) {
    const closed = once(node, "close");
    stop();
    await closed;
  }
  process.off("exit", stop);
  rmSync(folder, { recursive: true, force: true });
}
