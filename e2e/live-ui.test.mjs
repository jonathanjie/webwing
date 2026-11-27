import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';

test('Live subscription retains focus across a poll and labels every input', async t => {
  const { page, connect } = await fixture(t);
  await connect();
  const amount = page.getByLabel('Amount in USDT', { exact: true });
  await amount.fill('');
  await amount.pressSequentially('2');
  await page.waitForTimeout(5000);
  assert.equal(await amount.evaluate(input => input === document.activeElement), true);
  await page.keyboard.type('5000');
  assert.equal(await amount.inputValue(), '25000');
  assert.equal(await amount.evaluate(input => input === document.activeElement), true);
  for (const label of ['Accept a partial subscription if the room changes', 'I accept the pool terms and risks.']) {
    assert.equal(await page.getByLabel(label, { exact: true }).count(), 1);
  }
  assert.equal(await page.locator('main input').evaluateAll(inputs => inputs.every(input => Array.from(input.labels ?? []).some(label => label.textContent.trim()) || input.getAttribute('aria-label')?.trim())), true);
});
