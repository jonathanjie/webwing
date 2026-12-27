/** Read-only Base Sepolia check. All balances refer to specific blocks in the first subscription. */
import assert from "node:assert/strict";
import {
  createPublicClient, decodeFunctionData, erc20Abi, formatEther, getAddress,
  http, isAddressEqual, parseAbi, parseEventLogs,
} from "viem";
import { baseSepolia } from "viem/chains";
import { cohortPoolAbi, eligibilityRegistryAbi } from "../../site/src/app/chain/abi.ts";
import deployment from "../../deployments/testnet/84532.json" with { type: "json" };
import record from "../../deployments/testnet/84532/first-subscription.json" with { type: "json" };

const { subscriber, asset, pool, funding, transactions } = record;
const { deployer, parameters, contracts } = deployment;
const registry = contracts.EligibilityRegistry.address;
const admin = parameters.roles.eligibilityAdmin;
const amount = BigInt(record.amount);
const gas = BigInt(funding.gasPerAccountWei);
const route = parseAbi([
  "function multicall(uint256,bytes[]) payable returns (bytes[])",
  "function exactOutputSingle((address,address,uint24,address,uint256,uint256,uint160)) payable returns (uint256)",
  "function refundETH() payable",
  "event Swap(address indexed sender,address indexed recipient,int256 amount0,int256 amount1,uint160 sqrtPriceX96,uint128 liquidity,int24 tick)",
]);
const parties = {
  swap: [deployer, funding.router, BigInt(funding.limitWei)],
  adminGas: [deployer, admin, gas],
  subscriberGas: [deployer, subscriber, gas],
  eligibility: [admin, registry, 0n],
  approve: [subscriber, asset, 0n],
  subscribe: [subscriber, pool, 0n],
};

function event(logs, address, abi, eventName) {
  const matches = parseEventLogs({
    logs: logs.filter(l => isAddressEqual(l.address, address)), abi, eventName, strict: true,
  });
  assert.equal(matches.length, 1, eventName);
  return matches[0].args;
}

export function checkStep(step, tx, receipt) {
  const expected = transactions[step];
  assert.equal(tx.chainId, baseSepolia.id);
  assert.equal(tx.hash, expected.hash);
  assert.equal(receipt.transactionHash, expected.hash);
  assert.equal(receipt.status, "success");
  for (const item of [receipt, tx]) {
    assert.equal(item.blockNumber, BigInt(expected.block));
    assert.equal(item.blockHash, expected.blockHash);
    assert.deepEqual([getAddress(item.from), getAddress(item.to)], parties[step].slice(0, 2));
  }
  assert.equal(tx.value, parties[step][2]);
  const fee = receipt.gasUsed * receipt.effectiveGasPrice + receipt.l1Fee;
  assert.equal(fee, BigInt(expected.feeWei));
  const { logs } = receipt;
  const input = abi => decodeFunctionData({ abi, data: tx.input });
  switch (step) {
    case "swap": {
      const { functionName, args: [deadline, calls] } = input(route);
      assert.equal(functionName, "multicall");
      assert(Number(deadline) * 1000 >= Date.parse(expected.timestamp));
      assert.equal(calls.length, 2);
      const exchange = decodeFunctionData({ abi: route, data: calls[0] });
      assert.equal(exchange.functionName, "exactOutputSingle");
      assert.deepEqual(exchange.args[0], [funding.wrappedETH, asset, funding.feeTier, subscriber, amount, tx.value, 0n]);
      assert.equal(decodeFunctionData({ abi: route, data: calls[1] }).functionName, "refundETH");
      const fill = event(logs, funding.pair, route, "Swap");
      assert.equal(fill.sender, funding.router);
      assert.equal(fill.recipient, subscriber);
      assert.equal(fill.amount0, -amount);
      assert.equal(fill.amount1, BigInt(funding.spentWei));
      assert(fill.amount1 > 0n && fill.amount1 <= tx.value);
      assert.deepEqual(event(logs, asset, erc20Abi, "Transfer"), { from: funding.pair, to: subscriber, value: amount });
      break;
    }
    case "adminGas":
    case "subscriberGas":
      assert.equal(tx.input, "0x");
      break;
    case "eligibility": {
      const call = input(eligibilityRegistryAbi);
      const { wallet, expiry, ref } = event(logs, registry, eligibilityRegistryAbi, "EligibilitySet");
      assert.equal(call.functionName, "setEligibility");
      assert.deepEqual(call.args, [wallet, expiry, ref]);
      assert.equal(wallet, subscriber);
      assert.equal(expiry, BigInt(parameters.deadline));
      break;
    }
    case "approve":
      assert.deepEqual(input(erc20Abi), { functionName: "approve", args: [pool, amount] });
      assert.deepEqual(event(logs, asset, erc20Abi, "Approval"), { owner: subscriber, spender: pool, value: amount });
      break;
    case "subscribe":
      assert.deepEqual(input(cohortPoolAbi), { functionName: "subscribe", args: [amount, false] });
      assert.deepEqual(event(logs, asset, erc20Abi, "Transfer"), { from: subscriber, to: pool, value: amount });
      assert.deepEqual(event(logs, pool, cohortPoolAbi, "Subscribed"), {
        holder: subscriber, amount, holderTotal: amount, poolTotal: amount,
      });
      break;
  }
  return fee;
}

// Check balances where the tokens actually changed hands, including the intervening allowance.
async function position(client, blockNumber, held, approved, accepted) {
  const read = (address, abi, functionName, ...args) => client.readContract({ address, abi, functionName, args, blockNumber });
  const [walletCash, poolCash, allowance, holder, info] = await Promise.all([
    read(asset, erc20Abi, "balanceOf", subscriber), read(asset, erc20Abi, "balanceOf", pool),
    read(asset, erc20Abi, "allowance", subscriber, pool),
    read(pool, cohortPoolAbi, "holderInfo", subscriber), read(pool, cohortPoolAbi, "poolInfo"),
  ]);
  assert.equal(walletCash, held);
  assert.equal(allowance, approved);
  assert.equal(info.usdt, asset);
  assert.equal(info.registry, registry);
  assert.equal(info.stage, 0);
  assert.equal(info.minimum, amount);
  assert.equal(info.totalAccepted, accepted);
  assert.equal(poolCash, accepted);
  assert.equal(holder.accepted, accepted);
  assert.equal(info.totalMinted, 0n);
  assert.equal(info.released, 0n);
  assert.deepEqual(info.supply, [0n, 0n, 0n]);
  if (accepted) {
    assert.equal(holder.cls, 0);
    assert.equal(holder.eligibleUntil, BigInt(record.eligibleUntil));
    assert(holder.eligible && !holder.minted && !holder.frozen);
  }
  return { subscriberCash: String(walletCash), escrow: String(poolCash), allowance: String(allowance),
    minted: String(info.totalMinted), released: String(info.released) };
}

export function finality(peers, height) {
  assert.equal(peers.length, 2);
  for (const tag of ["finalized", "safe"]) {
    if (peers.every(peer => peer[tag] >= height)) return tag;
  }
  return "included";
}

async function verifyPeer(name, url) {
  const client = createPublicClient({
    chain: baseSepolia, batch: { multicall: { batchSize: 8192 } },
    transport: http(url, { retryCount: 1, timeout: 15000, batch: { batchSize: 4 }, fetchOptions: { redirect: "error" } }),
  });
  assert.equal(await client.getChainId(), 84532);
  const fees = new Map([[deployer, 0n], [admin, 0n], [subscriber, 0n]]);
  let last = 0n;
  for (const step of Object.keys(parties)) {
    const { hash, block, blockHash, timestamp } = transactions[step];
    const blockNumber = BigInt(block);
    assert(blockNumber > last);
    const [header, tx, receipt] = await Promise.all([
      client.getBlock({ blockNumber }), client.getTransaction({ hash }), client.getTransactionReceipt({ hash }),
    ]);
    assert.equal(header.number, blockNumber);
    assert.equal(header.hash, blockHash);
    assert.equal(tx.transactionIndex, receipt.transactionIndex);
    assert.equal(header.transactions[receipt.transactionIndex], hash);
    assert.equal(Number(header.timestamp) * 1000, Date.parse(timestamp));
    const fee = checkStep(step, tx, receipt);
    const [owner] = parties[step];
    fees.set(owner, fees.get(owner) + fee);
    last = blockNumber;
  }
  assert.equal([...fees.values()].reduce((a,b) => a+b), BigInt(record.feeTotalWei));
  const before = BigInt(transactions.swap.block) - 1n;
  await position(client, before, 0n, 0n, 0n);
  await position(client, BigInt(transactions.swap.block), amount, 0n, 0n);
  await position(client, BigInt(transactions.approve.block), amount, amount, 0n);
  const atReceipt = await position(client, last, 0n, 0n, amount);
  // Fee totals include the Base L1 fee. The two gas transfers stay within the three test wallets.
  for (const [address, cost] of fees) {
    const [initial, remaining] = await Promise.all([before, last].map(blockNumber => client.getBalance({ address, blockNumber })));
    assert.equal(initial - remaining - cost, address === deployer ? BigInt(funding.spentWei) + 2n * gas : -gas);
  }
  const [finalized, safe, end] = await Promise.all([
    client.getBlock({ blockTag:"finalized" }), client.getBlock({ blockTag:"safe" }), client.getBlock({ blockNumber:last }),
  ]);
  assert.equal(end.hash, transactions.subscribe.blockHash);
  return { name, safe: Number(safe.number), finalized: Number(finalized.number), atReceipt };
}

export async function verifySubscription() {
  assert(record.testnet && deployment.testnet && record.chainId === 84532 && deployment.chainId === record.chainId);
  assert.equal(pool, contracts.CohortPool.address);
  assert.equal(asset, parameters.usdt);
  assert.equal(asset, "0x036CbD53842c5426634e7929541eC2318f3dCF7e");
  assert.equal(record.assetSymbol, "USDC");
  assert.equal(record.decimals, 6);
  assert.equal(record.eligibleUntil, parameters.deadline);
  assert.equal(record.classAtSubscription, "Kite");
  assert.equal(record.partial, false);
  assert.equal(amount, 1_000_000_000n);
  assert.equal(new Set([deployer, admin, subscriber]).size, 3);
  const results = await Promise.all([
    verifyPeer("PublicNode", "https://base-sepolia-rpc.publicnode.com"),
    verifyPeer("Base", "https://sepolia.base.org"),
  ]);
  const { atReceipt } = results[0];
  assert.deepEqual(atReceipt, results[1].atReceipt);
  const peers = results.map(({ name, safe, finalized }) => ({ name, safe, finalized }));
  return {
    ...record, peers, atReceipt, finality: finality(peers, transactions.subscribe.block),
    spentETH: formatEther(BigInt(funding.spentWei)), feeETH: formatEther(BigInt(record.feeTotalWei)),
    checkedAt: new Date().toISOString(),
  };
}

if (import.meta.main) console.log(JSON.stringify(await verifySubscription(), null, 2));
