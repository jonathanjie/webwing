import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { encodeFunctionData, decodeFunctionResult } from 'viem';
import { cohortPoolAbi, poolTokenAbi, usdtAbi } from '../site/src/app/chain/abi.ts';
import { startHarness, appUrl } from '../scripts/e2e.mjs';
import { installProvider, selectAccount } from './provider.ts';

let anvil, browser, accounts;
const cleanup = [];
after(async () => {
  for (const close of cleanup.reverse()) await close();
});
before(async () => {
  anvil = await startHarness({ after: close => cleanup.push(close) });
  accounts = await anvil.accounts();
  assert.equal(accounts.length, 16);
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  cleanup.push(() => browser.close());
});
export const units = n => BigInt(n) * 1000000n;
export const amounts = [30000, 10000, 100000, 210000];
export async function fixture(t) {
  const snapshot = await anvil.snapshot();
  const page = await browser.newPage();
  t.after(async () => {
    try { await page.close(); } finally { assert.equal(await anvil.revert(snapshot), true); }
  });
  page.setDefaultTimeout(9000);
  await installProvider(page, anvil.url, accounts);
  assert.equal((await page.goto(appUrl)).status(), 200);
  const d = anvil.deployment;
  function abi(to) { return to === d.pool ? cohortPoolAbi : to === d.usdt ? usdtAbi : poolTokenAbi; }
  async function tx(from, to, functionName, args = []) {
    const data = encodeFunctionData({ abi: abi(to), functionName, args });
    const hash = await anvil.rpc('eth_sendTransaction', [{ from, to, data }]);
    // Returning a hash does not mean that Anvil has finished producing a block.
    let receipt;
    for (let attempt = 0; attempt < 100; attempt++) {
      receipt = await anvil.rpc('eth_getTransactionReceipt', [hash]);
      if (receipt) break;
      await delay(50);
    }
    assert.ok(receipt, `No receipt for ${functionName} on Anvil`);
    assert.equal(receipt.status, '0x1', functionName);
    return receipt;
  }
  async function read(to, functionName, args = []) {
    const call = { abi: abi(to), functionName, args };
    const data = await anvil.rpc('eth_call', [{ to, data: encodeFunctionData(call) }, 'latest']);
    return decodeFunctionResult({ ...call, data });
  }
  async function subscribe(i, amount) {
    await tx(accounts[i], d.usdt, 'approve', [d.pool, units(amount)]);
    await tx(accounts[i], d.pool, 'subscribe', [units(amount), false]);
  }
  async function fill() {
    for (const [i, amount] of amounts.entries()) await subscribe(i + 9, amount);
  }
  const mint = () => tx(accounts[0], d.pool, 'mintTokens', [accounts.slice(9, 13)]);
  async function fund(full) {
    await fill(); await mint();
    const { cap, lockedInAt } = await read(d.pool, 'poolInfo');
    const { operator, authoriser, administrator } = d.roles;
    await tx(operator, d.pool, 'proposeRelease', [cap]);
    await tx(authoriser, d.pool, 'approveRelease', [1n]);
    await tx(operator, d.pool, 'executeRelease', [1n]);
    const maturity = lockedInAt + 182n * 86400n;
    await tx(administrator, d.pool, 'confirmSettlement', [lockedInAt, maturity]);
    await anvil.rpc('evm_setNextBlockTimestamp', [Number(maturity)]);
    await anvil.rpc('evm_mine');
    const { owed, floorFactor, factors } = await read(d.pool, 'poolInfo');
    const deposit = owed[1] + owed[2] + (full ? owed[3] : 0n);
    await tx(accounts[10], d.usdt, 'approve', [d.pool, deposit]);
    await tx(accounts[10], d.pool, 'depositRedemption', [deposit]);
    return units(amounts[0]) * (full ? factors[1] : floorFactor) / (10n ** 18n);
  }
  async function connect(i = 9) {
    await selectAccount(page, accounts[i]);
    await page.locator('[data-wallet]').click();
  }
  const navigate = route => page.locator(`[data-route="${route}"]:visible`).first().click();
  const text = value => page.getByText(value, { exact: true }).first().waitFor();
  return { page, accounts, anvil, d, read, tx, connect, navigate, text, subscribe, fill, mint, fund };
}
