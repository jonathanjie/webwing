import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { startAnvil } from '../e2e/anvil.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
export const appUrl = 'http://127.0.0.1:4181/app/';

export async function deployDevnet(anvil) {
  const { deployToAnvil } = await import('./devnet.mjs');
  return deployToAnvil(anvil.url);
}

// Register cleanup as each resource starts, including when the next step fails.
export async function startHarness(t) {
  // The devnet app also reads this standard loopback port through viem.
  const anvil = await startAnvil(8545);
  t.after(() => anvil.stop());
  const deployment = await deployDevnet(anvil);
  process.env.VITE_WEBWING_NETWORK = 'devnet';
  const vite = await createServer({
    configFile: `${root}vite.config.ts`,
    server: { host: '127.0.0.1', port: 4181, strictPort: true },
  });
  t.after(() => vite.close());
  await vite.listen();
  return { ...anvil, deployment };
}

if (import.meta.main) {
  const result = spawnSync(process.execPath, [
    '--test', '--test-isolation=none', '--test-concurrency=1', 'e2e/**/*.test.{mjs,ts}',
  ], { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
