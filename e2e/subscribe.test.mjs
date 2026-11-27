import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, units } from './fixture.mjs';

test('Subscription shows the accepted amount and Glider position', async t => {
  const { page, connect, text, navigate, read, d, accounts } = await fixture(t);
  await connect();
  await page.getByLabel('Amount in USDT').fill('30000');
  await page.getByLabel(/I accept/).check();
  await page.getByRole('button', {name:'Subscribe', exact:true}).click();
  await text('Accepted: 30,000 USDT');
  assert.equal(await read(d.pool, 'accepted', [accounts[9]]), units(30000));
  await navigate('portfolio');
  await page.getByRole('heading', { name: 'Your pool tokens' }).waitFor();
  const position = await page.locator('main').innerText();
  assert.match(position, /30,000/);
  assert.match(position, /Glider/i); // the heading is uppercased by CSS
});
