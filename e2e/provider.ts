import type { Page } from 'playwright';

type Controls = { selectAccount(address: string): void; reportChain(id: string): void };
type TestWindow = Window & { e2eWallet: Controls };

export async function installProvider(page: Page, url: string, accounts: string[]) {
  if (!accounts.length) throw new Error('No Anvil accounts available');
  await page.addInitScript(({ url, accounts }) => {
    // Do not expose the unlocked test wallet to external pages or frames.
    if (location.origin !== 'http://127.0.0.1:4181' || window !== window.top) return;
    let account = accounts[0];
    let chainId = '0x7a69';
    let id = 0;
    type Listener = (value: unknown) => void;
    const listeners = new Map<string, Set<Listener>>();
    const emit = (event: string, value: unknown) => listeners.get(event)?.forEach(fn => fn(value));
    const controls: Controls = {
      selectAccount(address) {
        const next = accounts.find(a => a.toLowerCase() === address.toLowerCase());
        if (!next) throw new Error('Unknown Anvil account');
        if (next === account) return;
        account = next;
        emit('accountsChanged', [next]);
      },
      reportChain(id) {
        const next = `0x${BigInt(id).toString(16)}`;
        if (next === chainId) return;
        chainId = next;
        emit('chainChanged', next);
      },
    };
    const provider = {
      on(event: string, fn: Listener) {
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event)!.add(fn);
        return provider;
      },
      removeListener(event: string, fn: Listener) {
        listeners.get(event)?.delete(fn);
        return provider;
      },
      async request({ method, params = [] }: { method: string; params?: unknown[] }) {
        if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [account];
        if (method === 'eth_chainId') return chainId;
        if (method === 'wallet_switchEthereumChain') {
          const target = (params[0] as {chainId?: string})?.chainId;
          if (target?.toLowerCase() !== '0x7a69') throw Object.assign(new Error('Unknown chain'), { code: 4902 });
          controls.reportChain(target);
          return null;
        }
        const response = await fetch(url, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
        });
        if (!response.ok) throw new Error(`${method}: HTTP ${response.status}`);
        const { result, error } = await response.json();
        if (error) throw Object.assign(new Error(error.message), error);
        return result;
      },
    };
    const info = Object.freeze({
      uuid: crypto.randomUUID(), name: 'E2E Wallet', rdns: 'dev.webwing.e2e',
      icon: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" fill="blue"/></svg>'),
    });
    Object.assign(window, { ethereum: provider, e2eWallet: controls });
    const detail = Object.freeze({ info, provider });
    const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }));
    window.addEventListener('eip6963:requestProvider', announce);
    announce();
  }, { url, accounts });
}

export const selectAccount = (page: Page, address: string) =>
  page.evaluate(a => (window as TestWindow).e2eWallet.selectAccount(a), address);
export const reportChain = (page: Page, chainId: string) =>
  page.evaluate(id => (window as TestWindow).e2eWallet.reportChain(id), chainId);
