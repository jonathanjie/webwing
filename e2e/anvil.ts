import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';

export async function startAnvil(port = 0) {
  // Port zero lets the OS choose a free port without a probe/bind race.
  const child = spawn('/opt/homebrew/bin/anvil', [
    '--host', '127.0.0.1', '--port', String(port), '--chain-id', '31337',
    '--accounts', '16', '--allow-origin', 'http://127.0.0.1:4181',
  ], { stdio: ['ignore', 'pipe', 'inherit'] });
  const closed = once(child, 'close');
  const lines = createInterface({ input: child.stdout });
  const stop = async () => {
    child.kill('SIGTERM');
    await closed;
  };
  let timer: NodeJS.Timeout | undefined;
  try {
    const url = await Promise.race([
      new Promise<string>(resolve => {
        lines.on('line', line => {
          const match = line.match(/Listening on 127\.0\.0\.1:(\d+)/);
          if (match) resolve(`http://127.0.0.1:${match[1]}`);
        });
      }),
      closed.then(([code, signal]) => { throw new Error(`Anvil exited: ${code ?? signal}`); }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Anvil startup timed out')), 10000);
      }),
    ]);
    let id = 0;
    async function rpc(method: string, params: unknown[] = []) {
      const response = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error(`${method}: HTTP ${response.status}`);
      const { error, result } = await response.json();
      if (error) throw Object.assign(new Error(error.message), error);
      return result;
    }
    if (await rpc('eth_chainId') !== '0x7a69') throw new Error('Unexpected Anvil chain ID');
    return {
      url, stop, rpc,
      accounts: (): Promise<string[]> => rpc('eth_accounts'),
      snapshot: (): Promise<string> => rpc('evm_snapshot'),
      revert: (snapshotId: string): Promise<boolean> => rpc('evm_revert', [snapshotId]),
      async increaseTime(seconds: number) {
        await rpc('evm_increaseTime', [seconds]);
        await rpc('evm_mine');
      },
    };
  } catch (error) {
    await stop();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
