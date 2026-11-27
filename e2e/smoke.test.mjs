import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture } from './fixture.mjs';
import { reportChain, selectAccount } from './provider.ts';

test('Chromium discovers the wallet and uses the local Anvil chain', async t => {
  const { anvil, accounts, page } = await fixture(t);
  const request = (method, params = []) => page.evaluate(args => window.ethereum.request(args), { method, params });
  assert.equal(await request('eth_chainId'), '0x7a69');
  const discovery = await page.evaluate(() => {
    let announcement;
    window.addEventListener('eip6963:announceProvider', ({ detail }) => {
      announcement = [detail.info.name, detail.info.rdns, detail.provider === window.ethereum];
    }, { once: true });
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    return announcement;
  });
  assert.deepEqual(discovery, ['E2E Wallet', 'dev.webwing.e2e', true]);
  await page.evaluate(() => {
    window.walletEvents = [];
    for (const name of ['accountsChanged', 'chainChanged']) {
      window.ethereum.on(name, value => window.walletEvents.push([name, value]));
    }
  });
  await selectAccount(page, accounts[1]);
  assert.deepEqual(await request('eth_requestAccounts'), [accounts[1]]);
  await reportChain(page, '0x1');
  assert.equal(await request('eth_chainId'), '0x1');
  const unknownChain = await page.evaluate(async () => {
    try { await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x2' }] }); }
    catch (error) { return error.code; }
  });
  assert.equal(unknownChain, 4902);
  await request('wallet_switchEthereumChain', [{ chainId: '0x7a69' }]);
  assert.deepEqual(await page.evaluate(() => window.walletEvents), [
    ['accountsChanged', [accounts[1]]], ['chainChanged', '0x1'], ['chainChanged', '0x7a69'],
  ]);
  const snapshot = await anvil.snapshot();
  const block = await request('eth_blockNumber');
  await anvil.increaseTime(60);
  assert.equal(BigInt(await request('eth_blockNumber')), BigInt(block) + 1n);
  const hash = await request('eth_sendTransaction', [{ from: accounts[1], to: accounts[0], value: '0x1' }]);
  assert.equal((await anvil.rpc('eth_getTransactionReceipt', [hash])).status, '0x1');
  assert.equal(await anvil.revert(snapshot), true);
  assert.equal(await request('eth_blockNumber'), block);
});
