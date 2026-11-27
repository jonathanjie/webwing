import test from 'node:test';
import { fixture, amounts } from './fixture.mjs';
import { selectAccount } from './provider.ts';

test('Four investors fill the cap and see their minted classes', async t => {
  const { page, connect, text, fill, mint, navigate, accounts } = await fixture(t);
  await fill(); await connect(); await text('Locked in'); await mint(); await navigate('portfolio');
  for (const [i, cls] of ['Glider','Kite','Flyer','Flyer'].entries()) {
    await selectAccount(page, accounts[9+i]);
    const card = page.locator('section').filter({has:page.getByRole('heading',{name:cls,exact:true})});
    await card.getByText(`Tokens: ${amounts[i].toLocaleString('en-US')}`, {exact:true}).waitFor();
  }
});
