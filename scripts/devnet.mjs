import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

const root = fileURLToPath(new URL('../', import.meta.url));
const defaultUrl = 'http://127.0.0.1:8545';
// The public Anvil fixture key for account zero. Never accept a caller's private key.
const fixtureKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';

async function rpc(url, method) {
  const response = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error',
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: [] }),
    signal: AbortSignal.timeout(3000),
  });
  const { result, error } = await response.json();
  if (!response.ok || error) throw new Error(`${method}: ${error?.message ?? response.status}`);
  return result;
}

export async function deployToAnvil(url) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url)) throw new Error('Expected a loopback Anvil URL');
  const [client, chain, accounts, info] = await Promise.all(
    ['web3_clientVersion', 'eth_chainId', 'eth_accounts', 'anvil_nodeInfo'].map(method => rpc(url, method)),
  );
  if (!/^anvil/i.test(client) || chain !== '0x7a69' || info.forkConfig?.forkUrl ||
      accounts[0]?.toLowerCase() !== '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266') {
    throw new Error('Expected an unforked Anvil chain 31337 with default accounts');
  }
  // Build the concrete contracts first: the script loads their creation bytecode from artifacts.
  for (const args of [
    ['build', 'contracts/src/CohortPool.sol', 'contracts/src/EligibilityRegistry.sol'],
    ['script', 'contracts/script/Devnet.s.sol:Devnet', '--rpc-url', url, '--broadcast', '--private-key', fixtureKey],
  ]) {
    // Keep draining Anvil's stdout while Forge is sending the fixture transactions.
    const child = spawn('forge', args, { cwd: root, stdio: 'inherit' });
    const [code, signal] = await once(child, 'close');
    if (code !== 0) throw new Error(`forge ${args[0]} failed (${code ?? signal})`);
  }
  const deployment = JSON.parse(await readFile(`${root}deployments/31337.json`, 'utf8'));
  console.log(JSON.stringify(deployment, null, 2));
  return deployment;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--no-anvil') return deployToAnvil(defaultUrl);
  if (args.length) throw new Error('Usage: node scripts/devnet.mjs [--no-anvil]');

  const child = spawn('anvil', [
    '--host', '127.0.0.1', '--port', '8545', '--chain-id', '31337', '--accounts', '16',
  ], { stdio: ['ignore', 'pipe', 'inherit'] });
  const closed = once(child, 'close');
  const stop = () => child.kill('SIGTERM');
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  const lines = createInterface({ input: child.stdout });
  let timer;
  try {
    // Only the child that bound the port can print this line. Ignore the fixture keys in its banner.
    await Promise.race([
      new Promise(resolve => lines.on('line', line => {
        if (line.includes('Listening on 127.0.0.1:8545')) resolve();
      })),
      closed.then(() => { throw new Error('Anvil exited during startup'); }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Anvil startup timed out')), 10000); }),
    ]);
    clearTimeout(timer);
    await deployToAnvil(defaultUrl);
    console.log(`Anvil is running at ${defaultUrl}. Press Ctrl-C to stop.`);
    const [code, signal] = await closed;
    if (code && !signal) throw new Error(`Anvil exited with status ${code}`);
  } finally {
    clearTimeout(timer);
    lines.close();
    stop();
    await closed;
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  }
}

if (import.meta.main) await main();
