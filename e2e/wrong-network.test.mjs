import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';
import { reportChain } from './provider.ts';

test('Connect requests a wallet switch from chain 1 to devnet', async t => {
  const { page, connect, text } = await fixture(t);
  await reportChain(page,'0x1');
  await page.evaluate(() => {
    const wallet = window.ethereum;
    const request = wallet.request.bind(wallet);
    window.switchRequests = [];
    wallet.request = args => {
      if (args.method === 'wallet_switchEthereumChain') window.switchRequests.push(args.params);
      return request(args);
    };
  });
  await connect(); await text('Wallet balance: 500,000 USDT');
  assert.deepEqual(await page.evaluate(() => window.switchRequests), [[{chainId:'0x7a69'}]]);
});
