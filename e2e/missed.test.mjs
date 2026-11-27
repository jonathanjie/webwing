import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, units } from './fixture.mjs';

test('Investor receives the exact missed-cap refund', async t => {
  const { page, accounts, connect, read, d, anvil, subscribe, text } = await fixture(t);
  await subscribe(9, 30000);
  const before = await read(d.usdt,'balanceOf',[accounts[9]]);
  const { deadline } = await read(d.pool,'poolInfo');
  await anvil.rpc('evm_setNextBlockTimestamp',[Number(deadline)+1]); await anvil.rpc('evm_mine');
  await connect(); await text('Target missed');
  await page.getByRole('button',{name:'Claim refund'}).click();
  await text('Accepted: 0 USDT');
  assert.equal(await read(d.usdt,'balanceOf',[accounts[9]]), before + units(30000));
});
