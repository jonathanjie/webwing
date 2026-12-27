/** Ephemeral Anvil replica. The public network is never a transaction destination. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPublicClient, http, keccak256, toHex } from "viem";
import record from "../../deployments/testnet/84532.json" with { type: "json" };

export const localId = 31337;
export const blockLimit = 120_000_000;
export async function withReplica(actors, exercise) {
  assert.equal(record.chainId, 84532);
  const { contracts } = record;
  const url = new URL("../../deployments/.stress/84532.json", import.meta.url);
  if (!existsSync(url)) throw new Error("Missing replica. Follow the deployment capture steps in docs/contracts/TESTNET-LAB.md first.");
  const alloc = JSON.parse(readFileSync(url, "utf8"));
  for (const { address, runtimeHash } of Object.values(contracts)) {
    assert.equal(keccak256(alloc[address.toLowerCase()].code), runtimeHash, address);
  }
  for (const address of new Set(actors)) {
    assert(!alloc[address.toLowerCase()]);
    alloc[address.toLowerCase()] = { balance: toHex(10n ** 20n) };
  }
  const genesis = {
    config: { chainId: localId }, timestamp: toHex(Date.parse(record.poolTimestamp) / 1000),
    baseFeePerGas: "0x0", gasLimit: toHex(blockLimit), alloc,
  };
  const folder = mkdtempSync(join(tmpdir(), "webwing-replay-"));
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

  try {
    const endpoint = await ready();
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
    return await exercise({ client, rpc, version, env });
  } finally {
    if (node.pid && node.exitCode === null && !node.signalCode) {
      const closed = once(node, "close");
      stop();
      await closed;
    }
    process.off("exit", stop);
    rmSync(folder, { recursive: true, force: true });
  }
}
