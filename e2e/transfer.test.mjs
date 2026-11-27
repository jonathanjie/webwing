import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, units } from './fixture.mjs';

test('Transfer credits an eligible recipient and explains an ineligible rejection', async t => {
  const { page, accounts, connect, text, fill, mint, navigate, read, d } = await fixture(t);
  await fill(); await mint(); await connect(); await navigate('portfolio');
  const transfer = async recipient => {
    await page.getByLabel('Recipient address').fill(recipient);
    await page.getByLabel('Tokens',{exact:true}).fill('100');
    await page.getByRole('button',{name:'Transfer',exact:true}).click();
  };
  await transfer(accounts[10]); await text('Tokens: 29,900');
  assert.equal(await read(d.tokens.Glider,'balanceOf',[accounts[10]]), units(100));
  // The balance refresh precedes the transfer form reset. Wait for the reset
  // so completion of the first transfer cannot overwrite the second draft.
  await page.waitForFunction(() => document.querySelector('input[name="to"]')?.value === '');
  await transfer(accounts[13]);
  const error = page.getByRole('alert').filter({ hasText: /\S/ }).first();
  try { await error.waitFor(); } catch { assert.fail(await page.locator('main').innerText()); }
  assert.equal(await read(d.tokens.Glider,'balanceOf',[accounts[13]]), 0n);
  assert.match(await error.innerText(), /not eligible/i);
});
