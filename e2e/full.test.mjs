import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';

test('full redemption credits the exact wallet payment', async t => {
  const { page, accounts, connect, text, fund, navigate, read, d } = await fixture(t);
  const expected = await fund(true);
  const balance = () => read(d.usdt,'balanceOf',[accounts[9]]);
  const before = await balance();
  await connect(); await text('Full payment funded');
  await page.getByRole('button',{name:'Claim payment'}).click();
  // Behaviour, not copy: the claim button goes away once the claim is mined.
  await page.getByRole('button',{name:'Claim payment'}).waitFor({ state: 'detached', timeout: 15000 });
  assert.equal(await balance() - before, expected);
  await navigate('activity'); await text('Payment claimed');
});
