/** Read-only deployment checks. Requires Node 24 and the pinned viem dependency. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createPublicClient, erc20Abi, getAddress, getContractAddress, http, keccak256, parseAbi, toHex, zeroAddress, zeroHash,
} from "viem";
import { baseSepolia, tempoModerato } from "viem/chains";
import { cohortPoolAbi, eligibilityRegistryAbi, poolTokenAbi } from "../site/src/app/chain/abi.ts";

const chain = [baseSepolia, tempoModerato].find(c => c.id === Number(process.argv[2]));
assert(chain, "Specify a testnet chain ID (84532 or 42431)");
const onBase = chain.id === baseSepolia.id;
const record = JSON.parse(readFileSync(new URL(`../deployments/testnet/${chain.id}.json`, import.meta.url)));
const { contracts, parameters: p, deployer, poolBlock, chainId } = record;
const roles = p.roles;
const pool = contracts.CohortPool.address;
const timelock = contracts.CohortTimelock.address;
const registry = contracts.EligibilityRegistry.address;
const classes = ["Kite", "Glider", "Flyer"];
const blockNumber = BigInt(poolBlock);
const client = createPublicClient({ chain, transport: http(undefined, { batch: { batchSize: 12 } }) });
const roleId = name => name === "DEFAULT_ADMIN" ? zeroHash : keccak256(toHex(name + "_ROLE"));
const timelockAbi = parseAbi([
  "function getMinDelay() view returns (uint256)",
  "function hasRole(bytes32,address) view returns (bool)",
]);
const read = (address, abi) => (functionName, args = [], at = blockNumber) =>
  client.readContract({ address, abi, functionName, args, blockNumber: at });
const cohort = read(pool, cohortPoolAbi);
const lock = read(timelock, timelockAbi);
const admission = read(registry, eligibilityRegistryAbi);
const asset = read(p.usdt, erc20Abi);

assert.equal(record.testnet && chain.testnet, true);
assert.equal(chainId, chain.id);
assert.equal(await client.getChainId(), chainId);
// Base's public node prunes early history. Check a reference block as well as the chain ID.
const anchor = record.referenceBlock ?? { number: 0, hash: record.genesisHash };
assert.equal((await client.getBlock({ blockNumber: BigInt(anchor.number) })).hash, anchor.hash);
const block = await client.getBlock({ blockNumber });
assert.equal(Number(block.timestamp) * 1000, Date.parse(record.poolTimestamp));
assert.equal(contracts.CohortPool.block, poolBlock);
assert.equal(Object.keys(contracts).length, 7);
assert.equal(new Set(Object.values(contracts).map(c => c.address.toLowerCase())).size, 7);

for (const [name, contract] of Object.entries(contracts)) {
  const { address, runtimeHash } = contract;
  const child = onBase && classes.includes(name);
  if (child) {
    assert.equal(contract.createdBy, pool);
    assert.equal(contract.transaction, contracts.CohortPool.transaction);
    assert.equal(contract.block, poolBlock);
    assert.equal(getContractAddress({ from: pool, nonce: BigInt(classes.indexOf(name) + 1) }), address);
    assert.equal(keccak256(await client.getCode({ address, blockNumber })), runtimeHash);
    console.log(`${name}  ${address}  pool creation address and code OK`);
    continue;
  }
  const { transaction: hash, inputHash, gasUsed } = contract;
  const [tx, receipt, code] = await Promise.all([
    client.getTransaction({ hash }), client.getTransactionReceipt({ hash }),
    client.getCode({ address, blockNumber }),
  ]);
  assert.equal(tx.chainId, chainId);
  assert.equal(getAddress(tx.from), deployer);
  assert.equal(tx.value, 0n);
  assert.equal(keccak256(tx.input), inputHash);
  assert.equal(receipt.blockNumber, BigInt(contract.block));
  assert.equal(receipt.status, "success");
  assert.equal(receipt.gasUsed, BigInt(gasUsed));
  if (name === "PoolControls") {
    assert.equal(tx.to.toLowerCase(), "0x4e59b44847b379578588920ca78fbf26c0b4956c");
  } else {
    assert.equal(tx.to, null);
    assert.equal(getAddress(receipt.contractAddress), address);
  }
  assert.equal(keccak256(code), runtimeHash);
  console.log(`${name}  ${address}  receipt, input and code OK`);
}

const info = await cohort("poolInfo");
assert.equal(getAddress(info.registry), registry);
assert.equal(getAddress(info.usdt), getAddress(p.usdt));
assert.equal(getAddress(p.usdt), onBase
  ? "0x036CbD53842c5426634e7929541eC2318f3dCF7e" : "0x20C0000000000000000000000000000000000000");
assert.equal(p.assetSymbol, onBase ? "USDC" : "PathUSD");
assert.equal(await asset("symbol"), p.assetSymbol);
assert.equal(await asset("decimals"), 6);
assert.equal(await asset("balanceOf", [pool]), 0n);
assert.equal(info.stage, 0);
for (const key of ["cap", "minimum", "floorFactor", "deadline", "latestSettlementTime"])
  assert.equal(info[key], BigInt(p[key]), key);
for (const key of ["tierFloors", "factors"]) assert.deepEqual(info[key], p[key].map(BigInt));
for (const key of ["totalAccepted", "totalMinted", "released", "lockedInAt", "surplus"])
  assert.equal(info[key], 0n, key);
assert.equal(await cohort("confirmationGrace"), BigInt(p.confirmationGrace));
assert.equal(await admission("sanctionsList"), zeroAddress);
assert.equal(await lock("getMinDelay"), 172800n);
assert.equal(p.timelockDelay, 172800);
const grants = await client.getContractEvents({
  address: registry, abi: eligibilityRegistryAbi, eventName: "EligibilitySet",
  fromBlock: BigInt(contracts.EligibilityRegistry.block), toBlock: blockNumber,
});
assert.equal(grants.length, 0);
async function checkRoles(reader, expected) {
  await Promise.all(Object.entries(expected).map(async ([role, wallet]) => {
    assert.equal(await reader("hasRole", [roleId(role), wallet]), true, role);
  }));
  assert.equal(await reader("hasRole", [zeroHash, deployer]), false);
}
await checkRoles(cohort, {
  DEFAULT_ADMIN: timelock, RESOLVER: timelock, OPERATOR: roles.operator, AUTHORISER: roles.authoriser,
  ADMINISTRATOR: roles.administrator, GUARDIAN: roles.guardian, RATIFIER: roles.ratifier,
  RECOVERY_ADMIN: roles.recoveryAdmin, RECOVERY_APPROVER: roles.recoveryApprover,
});
await checkRoles(admission, { DEFAULT_ADMIN: timelock, ELIGIBILITY: roles.eligibilityAdmin });
await checkRoles(lock, {
  DEFAULT_ADMIN: timelock, PROPOSER: roles.timelockProposers[0], EXECUTOR: roles.timelockProposers[0],
  CANCELLER: roles.timelockCancellers[0],
});
const checkDomain = async (reader, name, address) => {
  const [, actual, version, id, target] = await reader("eip712Domain");
  assert.deepEqual([actual, version, id, getAddress(target)], [name, "1", BigInt(chainId), address]);
};
await checkDomain(cohort, "WebWing CohortPool", pool);
for (const [i, label] of classes.entries()) {
  const address = contracts[label].address;
  const token = read(address, poolTokenAbi);
  const name = p.tokenNamePrefix + " " + label;
  assert.equal(getAddress(info.tokens[i]), address);
  const [owner, cls, decimals, issued, tokenName, symbol] = await Promise.all(
    ["pool", "cls", "decimals", "totalSupply", "name", "symbol"].map(fn => token(fn)),
  );
  assert.deepEqual([getAddress(owner), cls, decimals, issued, tokenName, symbol],
    [pool, i, 6, 0n, name, p.tokenSymbolPrefix + "-" + label.toUpperCase()]);
  await checkDomain(token, name, address);
}
console.log(`Block ${poolBlock} verified. Initial balances, roles, eligibility, 48h delay, terms and token links OK.`);
const head = await client.getBlockNumber();
const [now, balance] = await Promise.all([cohort("poolInfo", [], head), asset("balanceOf", [pool], head)]);
console.log(`Current block ${head}. Stage ${now.stage}, accepted ${now.totalAccepted}, minted ${now.totalMinted}, balance ${balance} (test ${p.assetSymbol} base units).`);
