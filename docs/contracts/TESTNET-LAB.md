# WebWing testnet lab

Use the lab to practise subscriptions and payments with **test USDC**. A principal amount of 1,000 means 1,000 USDC units. The dollar value can change. Recoveries depend on available funds and can be zero.

| Task | Environment | What changes |
| --- | --- | --- |
| Read the [deployed pool](BASE-SEPOLIA.md) | Base Sepolia, chain 84532 | Public reads only |
| Try the investor app | Disposable Anvil, chain 31337 | Local test wallets, balances and simulated time |
| Review four outcomes | Another disposable Anvil instance | 23 recorded checkpoints, independent of the interactive lab |

The [public demo](https://webwing.jon-marinachain.chatgpt.site/) remains a separate wallet-free example with fictional USDT. The existing contract field `usdt` identifies the cash asset. The deployment record binds it to Circle's six-decimal test USDC on Base Sepolia. No step here needs a seed phrase, a wallet extension, a faucet or a production account.

## Open the read-only console

From the repository root, use Node 24 and npm. These commands read the public testnet and save a self-contained file at `work/WebWing-Testnet.html`.

```sh
npm ci
node scripts/testnet/console.mjs
```

Open that file in a browser. A saved file shows a dated snapshot. For a local page with a manual **Refresh** button, run `node scripts/testnet/console.mjs --serve` and use the loopback URL printed in the terminal. Refreshes within 20 seconds can share a result. There is no background monitoring or notification service. For JSON, run `node scripts/testnet/read.mjs`.

To review the [first public subscription](BASE-SEPOLIA.md#first-public-subscription), run `node scripts/testnet/console.mjs --receipt`. The **Receipt** tab links all six public transactions. **Export CSV** on this tab saves the transaction hashes, fees in wei and the test USDC amounts for each step. Add `--receipt` to `--mode both` for a combined file after the local capture. The stand-alone receipt check is `node scripts/testnet/receipt.mjs`.

The reader compares the block hash, pool data and USDC balance between Base and PublicNode at two blocks behind the lower head. The block must be recent and can still change. The event scan starts at deployment and uses a provider with sufficient history. The reader rechecks the last block hash before reusing events. If a refresh fails, the viewer retains the previous timestamp and displays a warning. Check the timestamp and any alerts before using a figure.

**Checks** covers seven WebWing runtime hashes, asset and contract bindings, expected roles, dates, payment factors, governance delay, issued balances, receipts and reserves. Every nonzero USDC movement into or out of the pool is matched to an operation by transaction, sender, recipient, amount and count. An unexpected transfer requires review even when the closing balance agrees. **Activity** shows up to 40 recent operational events. **Ledger** shows payments in priority order. **Export CSV** exports the displayed block.

The public subscription deadline is **10 January 2027 at 16:00 UTC**. An unfilled pool switches to refunds. A recorded obligation and the cash available to pay it can differ. Review any alert separately from the accounting checks.

## Capture the deployment for local exercises

Install Forge and Anvil from Foundry 1.11.0 and make them available on your PATH. Run this once after `npm ci`. Repeat the capture if the file was created before the timelock roles were added.

```sh
git submodule update --init --recursive
mkdir -p deployments/.stress
FOUNDRY_TEST=deploy/capture forge test --network base \
  --fork-url https://sepolia.base.org --fork-block-number 77224423 \
  --match-contract BaseStateTest -vv
```

The capture reads the deployment block and checks the WebWing contracts and test USDC. It gives a local funding account a synthetic balance of 1,000,000 test USDC on the fork. Keep the generated `deployments/.stress/84532.json` out of version control. The lab uses the captured state and deployed code with a simulated clock. It starts from deployment, regardless of the public pool's current stage. Subsequent exercises run locally.

## Review the settlement plan

After the capture above, run this command to put the live snapshot and offline examples in one file.

```sh
node scripts/testnet/console.mjs --settlement --receipt --mode both
```

**Settlement** opens the [confirmed Base Sepolia record](BASE-SEPOLIA.md#public-issuance-and-settlement). The three subscribers received 350,000 units and the designated settlement recipient received 350,000 test USDC. Use **Export CSV** to save the eleven receipts from the bridge through confirmation. **View six setup receipts** switches the table and CSV export to the gas and eligibility transactions. **Receipt** is the earlier 1,000 subscription. The schedule shows amounts owed at confirmation and separates them from deposits and claims.

Choose **Rehearse issuance locally** to open **Cohort 1 settlement**. The eleven checkpoints reconstruct the first subscription, add synthetic funds locally and replay the ten subsequent calls. Compare **Overview** and **Ledger** before and after release. Only execution moves the cash. The administrator confirms the term in a separate transaction.

The simulator runs locally with the deployed code and an example clock. Its dates, transfers and token balances are simulations. Choose **Base Sepolia** to return to the dated public snapshot. The other four scenarios retain the original 23 checkpoints and use different illustrative allocations.

## Try the investor app

```sh
node scripts/testnet/lab.mjs
```

Go to [the local app](http://127.0.0.1:4184/app/). The **Local USDC rehearsal** toolbar identifies the disposable environment. Use only its built-in accounts. **Help → Inspect current ledger** opens a second tab for this session. Refresh the ledger after each step. **Reset** restores the initial accounts, balances and clock. Stop the lab with Ctrl+C when finished. The server and the temporary chain are limited to loopback.

1. Start as **Subscriber** with 150,000 test USDC. The Kite holder and Anchor have already subscribed 215,000 together. The target is 350,000 and the minimum first subscription is 1,000.
2. Subscribe 25,000. Check for 125,000 in the wallet, 240,000 accepted by the pool and three USDC transfers in **Checks**. Choose **Fill target**, then **Claim pool tokens** to receive 25,000 Glider units.
3. Choose **Confirm settlement**. In **Portfolio**, send 100 units to the Recipient address listed under **Help**. Your remaining balance is 24,900 units.
4. Choose **Fund 40% of principal**, then **Claim payment**. Your share is 9,960 test USDC. Choose **Fund remaining amount** and claim again. Switch to **Recipient** and collect the payment attached to the 100 units.

Try two other outcomes after **Reset**.

- Subscribe 1,000.000001 and **Close below target**. Claim the exact refund and verify the restored 150,000 wallet balance.
- Request 150,000 with partial acceptance enabled. The pool accepts its remaining 135,000 and leaves zero allowance. Choose **Fail after 40% release** and claim 81,000. Funding the remainder enables another 54,000 claim. The wallet returns to 150,000 without a return on principal.

**Clear approval** removes an unused token allowance. Switching accounts or completing a subscription clears the draft amount and consent choices. When the wallet is empty, the app shows the accepted position, remaining approval and available room in the pool. The **Ineligible** account lets you check how the app explains restricted participation.

Try sending units **after** a partial payment. The seller keeps the amount funded before the transfer. The recipient receives only later payments on those units. A wallet can hold several classes. The app submits the form for the selected class, and switching accounts clears unfinished transfers. For reconciliation, add the wallet's fractional amounts across classes before rounding down to six decimals.

## Replay all outcomes

```sh
mkdir -p work
node scripts/testnet/rehearse.mjs > work/rehearsal.json
node scripts/testnet/console.mjs --mode local --output work/local.html
node scripts/testnet/console.mjs --mode both --output work/combined.html
```

Use **Local rehearsal** in the combined file. Choose an outcome and move through its checkpoints. Outcomes share opening states. Each run is independent of the wallet lab. The `both` option also makes public read requests.

| Outcome | What to verify |
| --- | --- |
| Full repayment | A 182-day term, recovery costs, a transfer after partial funding, final payments, rounding, surplus and a cancelled and reissued resolution after a 48-hour delay |
| Missed target | The final open second, the deadline and both full refunds |
| Partial release | 210,000 remains available after a 40% release. The final 140,000 arrives 90 days later in this exercise |
| Unconfirmed settlement | Full release, 30 days of confirmation grace and an unfunded principal obligation after expiry |

In the full repayment exercise, 380,481.753537 test USDC deposited for redemption equals 379,221.753535 paid to holders plus 1,250.000000 in costs and 10.000002 transferred for reconciliation. The final pool balance and outstanding token supply are both zero. This is a synthetic example.

## Run the checks

Stop the interactive lab to free port 4184. Install Chromium with `npx playwright install chromium` or set `CHROMIUM_PATH` to an existing executable. The following tests use the local capture and do not require a public wallet.

```sh
node --test test/testnet/*.test.mjs
```

To test a saved combined report, prefix the command with `WEBWING_REPORT=work/combined.html`. Set `REHEARSAL_SHOTS` to a local screenshot directory if desired. See also the [volume exercises](STRESS-TESTS.md) and [deployed-code fork tests](BASE-SEPOLIA.md).

One machine plays all local roles. The testnet sanctions oracle is disabled. These functional checks cannot establish independent custody, legal rights, signer separation, audit assurance or readiness to accept real funds.
