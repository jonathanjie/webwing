/** No signing, personal records or wallet connection. A read is pinned to one Base Sepolia block. */
import { createPublicClient, decodeEventLog, erc20Abi, getAbiItem, http, isAddressEqual, keccak256, parseAbi, toHex, zeroAddress, zeroHash } from "viem";
import { baseSepolia } from "viem/chains";
import { cohortPoolAbi, eligibilityRegistryAbi, poolTokenAbi } from "../../site/src/app/chain/abi.ts";
import record from "../../deployments/testnet/84532.json" with { type: "json" };
import { actions, aggregate, cashMatches, classes, reconcile } from "./ledger.mjs";

const { contracts, parameters: terms } = record;
const pool = contracts.CohortPool.address;
const registry = contracts.EligibilityRegistry.address;
const timelock = contracts.CohortTimelock.address;
const transfer = getAbiItem({ abi: erc20Abi, name: "Transfer" });
const ac = parseAbi([
  "function hasRole(bytes32,address) view returns (bool)",
  "function getMinDelay() view returns (uint256)",
  "event RoleGranted(bytes32 indexed role, address indexed account, address indexed sender)",
  "event RoleRevoked(bytes32 indexed role, address indexed account, address indexed sender)",
  "event CallScheduled(bytes32 indexed id, uint256 indexed index, address target, uint256 value, bytes data, bytes32 predecessor, uint256 delay)",
  "event CallExecuted(bytes32 indexed id, uint256 indexed index, address target, uint256 value, bytes data)",
  "event Cancelled(bytes32 indexed id)",
  "event CallSalt(bytes32 indexed id, bytes32 salt)",
  "event MinDelayChange(uint256 oldDuration, uint256 newDuration)",
]);
const abi = { CohortPool: cohortPoolAbi, EligibilityRegistry: eligibilityRegistryAbi, CohortTimelock: ac,
  ...Object.fromEntries(classes.map(name => [name, poolTokenAbi])) };
const sources = Object.keys(abi).map(name => ({ ...contracts[name], name }));
const firstBlock = BigInt(Math.min(...sources.map(s => s.block)));
const names = new Map(sources.map(s => [s.address.toLowerCase(), s]));
const roleId = role => role ? keccak256(toHex(role + "_ROLE")) : zeroHash;
const { roles } = terms;
const assignments = [
  [pool, "", timelock], [pool, "RESOLVER", timelock],
  [pool, "OPERATOR", roles.operator], [pool, "AUTHORISER", roles.authoriser],
  [pool, "ADMINISTRATOR", roles.administrator], [pool, "GUARDIAN", roles.guardian],
  [pool, "RATIFIER", roles.ratifier], [pool, "RECOVERY_ADMIN", roles.recoveryAdmin],
  [pool, "RECOVERY_APPROVER", roles.recoveryApprover],
  [registry, "", timelock], [registry, "ELIGIBILITY", roles.eligibilityAdmin],
  [timelock, "", timelock],
  ...roles.timelockProposers.flatMap(a => [[timelock, "PROPOSER", a], [timelock, "EXECUTOR", a]]),
  ...roles.timelockCancellers.map(a => [timelock, "CANCELLER", a]),
];

function ensure(ok, message) {
  if (!ok) throw new Error(message);
}

// Require the known deployment markers on a full scan. Cross-check the resulting totals against state.
export async function history(client, fromBlock, toBlock, range = 40000n, local = false) {
  const entries = [];
  const grants = new Set();
  let last = -1n, index = -1;
  if (fromBlock > toBlock || range <= 0n) throw new Error("Invalid event range");
  for (let start = fromBlock; start <= toBlock; start += range) {
    const end = start + range - 1n < toBlock ? start + range - 1n : toBlock;
    const bounds = { fromBlock: start, toBlock: end };
    const [logs, incoming, outgoing] = await Promise.all([
      client.getLogs({ address: sources.map(s => s.address), ...bounds }),
      ...["to","from"].map(side => client.getLogs({ address: terms.usdt, event: transfer,
        strict: true, args: { [side]: pool }, ...bounds })),
    ]);
    for (const log of logs) {
      ensure(!log.removed && log.blockNumber >= start && log.blockNumber <= end && log.blockHash && log.transactionHash,
        "Unconfirmed or inconsistent event history");
      ensure(log.blockNumber > last || (log.blockNumber === last && log.logIndex > index), "Duplicate or unordered events");
      last = log.blockNumber;
      index = log.logIndex;
      const source = names.get(log.address.toLowerCase());
      ensure(source, "Unexpected event source");
      const { eventName: name, args } = decodeEventLog({ abi: abi[source.name], data: log.data, topics: log.topics });
      const setup = !local && BigInt(source.block) === log.blockNumber && log.transactionHash === source.transaction;
      if (setup && name === "RoleGranted") grants.add(source.name);
      if (setup || name === "Approval" || name === "CallSalt") continue;
      if (name === "Transfer" && (args.from === zeroAddress || args.to === zeroAddress)) continue;
      entries.push({ name, args, source: source.name, block: log.blockNumber, hash: log.transactionHash, index });
    }
    const seen = new Set();
    for (const log of [...incoming, ...outgoing]) {
      ensure(!log.removed && log.blockNumber >= start && log.blockNumber <= end && log.blockHash && log.transactionHash,
        "Unconfirmed or inconsistent USDC event history");
      const { from, to, value } = log.args;
      ensure(isAddressEqual(log.address, terms.usdt) && (isAddressEqual(from, pool) || isAddressEqual(to, pool)),
        "Unexpected USDC event source");
      if (isAddressEqual(from, to) || value === 0n) continue;
      const id = log.blockNumber + ":" + log.logIndex;
      ensure(!seen.has(id), "Duplicate USDC transfer");
      seen.add(id);
      entries.push({ name: "CashTransfer", args: log.args, hash: log.transactionHash });
    }
  }
  if (!local && fromBlock === firstBlock) ensure(
    ["CohortTimelock","EligibilityRegistry","CohortPool"].every(name => grants.has(name)),
    "RPC omitted expected deployment events");
  return entries;
}

async function observe(client, block) {
  const blockNumber = block.number;
  const call = (address, abi, functionName, ...args) =>
    client.readContract({ address, abi, functionName, args, blockNumber });
  const cohort = (...args) => call(pool, cohortPoolAbi, ...args);
  const codes = await Promise.all(Object.values(contracts).map(async c => {
    const code = await client.getCode({ address: c.address, blockNumber });
    return code && keccak256(code) === c.runtimeHash;
  }));
  ensure(codes.length === 7 && codes.every(Boolean), "Deployed WebWing code differs from the Base Sepolia record");
  const [info, grace, delay, sanctions, decimals, symbol, usdc, pausedCash] = await Promise.all([
    cohort("poolInfo"), cohort("confirmationGrace"), call(timelock, ac, "getMinDelay"),
    call(registry, eligibilityRegistryAbi, "sanctionsList"), call(terms.usdt, erc20Abi, "decimals"),
    call(terms.usdt, erc20Abi, "symbol"), call(terms.usdt, erc20Abi, "balanceOf", pool),
    call(terms.usdt, parseAbi(["function paused() view returns (bool)"]), "paused"),
  ]);
  ensure(isAddressEqual(info.usdt, terms.usdt) && isAddressEqual(info.registry, registry) &&
    symbol === "USDC" && decimals === 6 && isAddressEqual(terms.usdt, "0x036CbD53842c5426634e7929541eC2318f3dCF7e") &&
    classes.every((n, i) => isAddressEqual(info.tokens[i], contracts[n].address)), "Cash asset or contract binding mismatch");
  const supply = await Promise.all(info.tokens.map(address => call(address, erc20Abi, "totalSupply")));
  const paused = await Promise.all(actions.map((_, i) => cohort("isPaused", i)));
  const pauses = actions.filter((_, i) => paused[i]);
  if (pausedCash) pauses.push("USDC transfers");
  const checks = await Promise.all(assignments.map(([address, role, who]) => call(address, ac, "hasRole", roleId(role), who)));
  const termsOK = ["cap", "minimum", "deadline", "latestSettlementTime", "floorFactor"].every(k => info[k] === BigInt(terms[k]))
    && ["factors", "tierFloors"].every(k => info[k].every((v, i) => v === BigInt(terms[k][i])))
    && grace === BigInt(terms.confirmationGrace);
  const controls = [
    { label: "Seven runtime hashes and USDC binding", ok: true },
    { label: "Dates, amounts and payment factors", ok: termsOK },
    { label: "Expected roles and registry settings", ok: checks.every(Boolean) && isAddressEqual(sanctions, terms.sanctionsList) },
    { label: "Governance delay", ok: delay === BigInt(terms.timelockDelay) },
  ];
  return { info, grace, delay, supply, pauses, usdc, controls, sanctions };
}

function compactEvent({ name, args, block, hash, index, source }) {
  // Only event type, amounts and receipt references are exported, never eligibility refs or holder lists.
  return { name, block, hash, index, source, amount: args.amount ?? args.credited ?? args.value, action: actions[args.action], until: args.until };
}

export async function snapshot({ client, block, local = false, getHistory }) {
  const { number: height, timestamp, hash } = block;
  ensure(hash && height !== null, "Block not available");
  ensure(await client.getChainId() === (local ? 31337 : 84532), "Unexpected chain");
  const state = await observe(client, block);
  const entries = await (getHistory ?? (() => history(client, local ? 0n : firstBlock, height, 40000n, local)))();
  ensure((await client.getBlock({ blockNumber: height })).hash === hash, "Block changed during reconciliation. Refresh.");
  const events = entries.filter(e => e.name !== "CashTransfer");
  const transfers = entries.filter(e => e.name === "CashTransfer");
  const book = aggregate(events, terms);
  book.cashTransfers = transfers.length;
  state.controls.push({ label: "USDC amounts and recipients by transaction", ok: cashMatches(events, transfers, pool) });
  const result = reconcile({ ...state, timestamp, book });
  const sensitive = new Set(["RoleGranted", "RoleRevoked", "RoleAdminChanged", "MinDelayChange"]);
  if (events.some(e => sensitive.has(e.name))) {
    result.alerts.push({ id: "governance-change", severity: "urgent", message: "Review role or delay changes since deployment with the governance log." });
    result.status = "Review now";
  }
  const { info, delay, grace, supply, pauses } = state;
  return {
    local, chainId: local ? 31337 : 84532, deploymentBlock: record.poolBlock, pool,
    height, timestamp, hash, info, delay, grace, supply, pauses, book,
    screening: state.sanctions !== zeroAddress, recent: events.slice(-40).reverse().map(compactEvent), ...result,
  };
}

const providers = [
  { name: "PublicNode", url: "https://base-sepolia-rpc.publicnode.com", range: 40000n },
  { name: "Base", url: "https://sepolia.base.org", range: 200n },
];

// Keep the previous events only inside the running process. A changed anchor requires a fresh scan.
export function historyReader() {
  let previous;
  return async (peers, block) => {
    const height = block.number;
    ensure(height >= firstBlock, "Block predates the testnet deployment");
    let start = firstBlock, earlier = [];
    if (previous && previous.height <= height) {
      const anchor = await peers[0].client.getBlock({ blockNumber: previous.height });
      if (anchor.hash === previous.hash) {
        start = previous.height + 1n;
        earlier = previous.events;
      }
    }
    if (start > height) return earlier;
    for (const p of peers) {
      // Do not run a large fallback sweep on Base's short-range endpoint.
      if (p.range < 1000n && height - start >= p.range * 80n) continue;
      try {
        const events = earlier.concat(await history(p.client, start, height, p.range));
        const end = await p.client.getBlock({ blockNumber: height });
        ensure(end.hash === block.hash, "History endpoint changed blocks");
        previous = { height, hash: block.hash, events };
        return events;
      } catch { /* Try the entire uncommitted interval from the next provider. */ }
    }
    throw new Error("No complete log history was available. Reconciliation withheld.");
  };
}
let readHistory = historyReader();

// Pin the same block on independent public RPCs. Neither client can sign or submit a transaction.
export async function readBase() {
  ensure(record.chainId === 84532 && record.testnet === true, "Only Base Sepolia is supported");
  const peers = await Promise.all(providers.map(async p => {
    const client = createPublicClient({ chain: baseSepolia, batch: { multicall: { batchSize: 8192 } }, transport: http(p.url, {
      retryCount: 1, timeout: 11000, fetchOptions: { redirect: "error" }, batch: { batchSize: 7 },
    }) });
    ensure(await client.getChainId() === record.chainId, "RPC chain mismatch");
    const head = await client.getBlock({ blockTag: "latest" });
    return { ...p, client, head };
  }));
  ensure(peers.length === 2, "Two independent RPCs are required for comparison");
  const height = peers.reduce((h, p) => p.head.number < h ? p.head.number : h, peers[0].head.number) - 2n;
  const blocks = await Promise.all(peers.map(p => p.client.getBlock({ blockNumber: height })));
  ensure(blocks[0].hash && blocks[0].hash === blocks[1].hash, "RPCs disagree on the selected block");
  const age = Math.floor(Date.now() / 1000) - Number(blocks[0].timestamp);
  ensure(age >= -60 && age <= 180, "The common block is stale. Check the RPCs and system time.");
  const getHistory = () => readHistory(peers, blocks[0]);
  const result = await snapshot({ client: peers[0].client, block: blocks[0], getHistory });
  if (result.checks.some(c => !c.ok)) readHistory = historyReader();
  const [peerInfo, peerCash] = await Promise.all([
    peers[1].client.readContract({ address: pool, abi: cohortPoolAbi, functionName: "poolInfo", blockNumber: height }),
    peers[1].client.readContract({ address: terms.usdt, abi: erc20Abi, functionName: "balanceOf", args: [pool], blockNumber: height }),
  ]);
  ensure(json(peerInfo) === json(result.info) && peerCash === result.cash.usdc, "RPCs disagree on the pool or USDC balance");
  return { ...result, sources: peers.map(p => p.name) };
}

export const json = report => JSON.stringify(report, (_, v) => typeof v === "bigint" ? String(v) : v, 2);
if (import.meta.main) console.log(json(await readBase()));
