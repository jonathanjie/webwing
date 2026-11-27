import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';

test('Ineligible investor cannot subscribe', async t => {
  const { page, connect, text } = await fixture(t);
  await connect(13); await text('Not eligible');
  assert.equal(await page.getByRole('button', {name:'Subscribe', exact:true}).count(), 0);
});
