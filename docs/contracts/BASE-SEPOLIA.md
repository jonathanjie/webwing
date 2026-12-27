# WebWing on Base Sepolia

[View the pool](https://base-sepolia.blockscout.com/address/0x2a504452e781A2ED5F9E07196bC2cA793238cfea) · [Deployment transaction](https://base-sepolia.blockscout.com/tx/0xe8e01848a6a1f369be32c9f7270be6b71062317cdf6cbdfc62c2f590452aa474) · [Verified source](https://repo.sourcify.dev/84532/0x2a504452e781A2ED5F9E07196bC2cA793238cfea) · [Deployment record](../../deployments/testnet/84532.json)

**Base Sepolia is WebWing's primary contract testnet. Do not send real assets.** This deployment uses Circle's six-decimal [test USDC](https://base-sepolia.blockscout.com/address/0x036CbD53842c5426634e7929541eC2318f3dCF7e) on chain `84532`. The existing interface calls the cash asset `usdt`. The token address and symbol identify test USDC for this deployment.

The [public site](https://webwing.jon-marinachain.chatgpt.site/) is a separate, wallet-free simulation. Its sample USDT figures do not describe on-chain balances. The testnet record stays outside the site's network list. The earlier [Tempo Moderato rehearsal](TEMPO-TESTNET.md) has its own pool and roles.

Use the [testnet lab guide](TESTNET-LAB.md) for a read-only console and disposable local wallets. The lab models obligations in USDC units and reconciles cash transfers against pool events. The dollar value of those units can change.

## Public issuance and settlement

**Cohort 1 reached its cap, issued all three classes and entered the Active stage on 27 December 2026. Subscriptions are closed.** The [confirmation](https://base-sepolia.blockscout.com/tx/0xbf2e0357d5d187cb4ce202c3580a82bfe7ba6cd47b0f4afaf0d01cfd1a6417bb) is in [block 77,282,994](https://base-sepolia.blockscout.com/block/77282994). At that block the pool had released all 350,000 test USDC, with zero in escrow and zero repayment deposits. The original pool and token contracts are unchanged. No further subscription funding is needed.

| Class | Accepted test USDC | Units issued | Subscription |
| --- | ---: | ---: | --- |
| Kite | 1,000 | 1,000 | [Original deposit](#first-public-subscription) |
| Glider | 49,000 | 49,000 | [Exact approval](https://base-sepolia.blockscout.com/tx/0x7b68b7a040ddf0feade4e539c42895a7fb42642589cb40e953c7d1eda175a13b) · [Subscription](https://base-sepolia.blockscout.com/tx/0xb8f57d58e987c269d33d513003e0baff087c864f8349d9638242a405191a1697) |
| Flyer | 300,000 | 300,000 | [Exact approval](https://base-sepolia.blockscout.com/tx/0xf6decf062a6a64aaf32ac15fc65ca0835750ae699d187f147b6281b350275f51) · [Subscription and lock](https://base-sepolia.blockscout.com/tx/0x0527a6c1ebe3a1c4747e29a002fc1d458d897caf5be8e6f3b0fb7d6a8b5fa305) |
| **Total** | **350,000** | **350,000** | All three allowances were zero at confirmation. |

### Source of the additional 349,000

A single [Stellar testnet account](https://horizon-testnet.stellar.org/accounts/GCEMTOHUI7QE3SU7TQY5P6AU4A3QZUYWRQQ6ZPZGQ433RF72Z3LI3MIJ) used [Friendbot test lumens](https://developers.stellar.org/docs/tools/lab/account#fund-account) for 22 exact-output trades on the Stellar testnet exchange. The account acquired 349,000 Circle test USDC, [approved the exact amount](https://horizon-testnet.stellar.org/transactions/6fe46a4a177f14cebb1c63dbc236cd95205aa6226d47a114a58854424c51195f) and [burned it on Stellar testnet](https://horizon-testnet.stellar.org/transactions/31a7b8f0cdf7609423be7cab7d308c2df51b00bcc3348cbbaceabab63a8dd601) through Circle CCTP V2. Circle attested the transfer from domain 27 to domain 6. The [Base Sepolia mint](https://base-sepolia.blockscout.com/tx/0x661929c72c95bc7c7b2f567431ce37c4b0be78bf23e1f924c4ce47dfb3444933) credited the Flyer subscriber in full. The protocol fee was zero. The subscriber [transferred 49,000 to Glider](https://base-sepolia.blockscout.com/tx/0xb639e541bad8657c63d989199605bef58e30a6095c386350d9657be6e6b73c7f) and retained 300,000 for its own subscription.

Stellar uses seven decimal places. The same 349,000 test USDC is `3490000000000` in Stellar units and `349000000000` in CCTP and Base units. The [receipt record](../../deployments/testnet/84532/settlement.json) includes the origin transactions, Circle nonce and all eleven Base transactions from the bridge to confirmation. Their combined Base fees were 0.000008737456587926 test ETH. Stellar charges network fees separately in test XLM. Stellar testnet history may be removed at a network reset.

### Issuance and cash movement

| Step | Evidence on Base Sepolia |
| --- | --- |
| [Issue the tokens](https://base-sepolia.blockscout.com/tx/0x0282f09c91b82ba4cd72179fa6cbe0a0aa6dcad83848b0af92b47df9cd7d03c5) | The operator issued all three positions while the pool held the full 350,000 test USDC. |
| [Propose release](https://base-sepolia.blockscout.com/tx/0x36da305a2607e6aa743cfac3c051712fafb954dd240df2d9a6c5ebe8d841a8bf) | The operator proposed the full amount under proposal 1. |
| [Approve proposal 1](https://base-sepolia.blockscout.com/tx/0x2b71523e6f627dfe98a353433f5a9b4fa60196753c225a0d590ebb4990e112c1) | A separate authoriser address approved the proposal. |
| [Execute release](https://base-sepolia.blockscout.com/tx/0x2555fe113bb7929a2e0e623c8e0bbc72b7eb12ab76457ea90d13ca88bc83e14f) | The operator released 350,000 to the [fixed recipient](https://base-sepolia.blockscout.com/address/0x4d1bc3b8660561E50ecD87aDB679c9Aa4316dDc2). Its balance rose from zero to 350,000 and the pool balance fell from 350,000 to zero. |
| [Confirm settlement](https://base-sepolia.blockscout.com/tx/0xbf2e0357d5d187cb4ce202c3580a82bfe7ba6cd47b0f4afaf0d01cfd1a6417bb) | The administrator confirmed the term at 13:34:27 UTC, after reconciling the released amount. |

The value date is the actual lock time, **27 December 2026 at 13:33:32 UTC**. The 182-day test term ends on **27 June 2027 at 13:33:32 UTC**. The contract recorded obligations in test USDC units. The test signers share one workspace. These receipts do not establish independent custody, real-world asset settlement or production readiness.

| Recorded at confirmation | Test USDC owed | Repayment deposits |
| --- | ---: | ---: |
| Recovery costs | 0 | 0 |
| Principal | 350,000 | 0 |
| Floor return | 12,042.815148 | 0 |
| Additional return | 17,445.546058 | 0 |
| **Total** | **379,488.361206** | **0** |

### Verify the confirmed state

With Node 24 and `npm ci`, these commands require only public reads. The [settlement verifier](../../scripts/testnet/issuance.mjs) checks the original Base Sepolia receipts through Base and PublicNode, including the CCTP message, call inputs, event order, transaction senders, fees, historical balances and confirmation state. It compares the funding schedule with the deployed payment factors. It reports the lower confirmation level shared by both providers. Current balances may change after the confirmation block.

```sh
node scripts/testnet/issuance.mjs
node scripts/testnet/console.mjs --settlement --receipt
```

The console opens on **Settlement**. **Export CSV** saves the eleven transactions shown. Choose **View six setup receipts** to switch the list and export. **Receipt** shows the first 1,000 subscription. **Ledger** shows current repayment funding.

The [confirmed cohort tests](../../deploy/settlement/SettledCohort.t.sol) first read the actual confirmation state. Two isolated copies then advance to maturity locally. The principal-only copy returns the original 350,000 and keeps all positions outstanding. The fully funded copy adds 29,488.361206 synthetic test USDC to the recipient, pays the three holders 379,488.361204 in total, burns all units and records a rounding surplus of 0.000002. These simulations make no deposits, payments or burns on Base Sepolia.

```sh
git submodule update --init --recursive
FOUNDRY_TEST=deploy/settlement forge test --network base \
  --fork-url https://base-sepolia-rpc.publicnode.com --fork-block-number 77282994 \
  --match-contract SettledCohortTest -vv
```

## First public subscription

At **11:55:21 UTC on 27 December 2026**, the pool accepted exactly **1,000 test USDC** from a [dedicated test subscriber](https://base-sepolia.blockscout.com/address/0xC7AD2B539743d09e53c9c00836EDeB81cd43Cd1c). The subscriber, eligibility administrator and deployer used three different addresses in the test workspace. The registry recorded a synthetic reference with no personal data.

| Public Base Sepolia transaction | Result |
| --- | --- |
| [Acquire test USDC](https://base-sepolia.blockscout.com/tx/0x76fffe2bce45e04cb2a4517bbb9e4a531b5791832941c8ec359be53d2d1f639e) | Uniswap v3 exchanged 0.003786490687724626 faucet ETH for exactly 1,000 Circle test USDC, delivered to the subscriber. |
| [Fund eligibility administrator](https://base-sepolia.blockscout.com/tx/0x9a10330c14e96645c42d68b3ce0d34ca871ba11e9b59baef7042221df52323cb) | The administrator received 0.00001 test ETH for gas. |
| [Fund subscriber](https://base-sepolia.blockscout.com/tx/0x68c3f8134a3498d1bf21954e58a1669ec438ffb3d4ca28057a9c9644515181b3) | The subscriber received 0.00001 test ETH for gas. |
| [Grant test eligibility](https://base-sepolia.blockscout.com/tx/0x0abc4e93baa13d0886648949227673cbf74bb8d0e791dd671b4521527c106048) | The subscriber's eligibility expires at the subscription deadline. |
| [Approve the pool](https://base-sepolia.blockscout.com/tx/0x9844f81b32443b3ee5011ab757bfd25a93385480e0c8d6b8977accc059afd0c4) | The subscriber approved exactly 1,000 test USDC. |
| [Subscribe](https://base-sepolia.blockscout.com/tx/0x32f8eaa0f739966a1aef846b41f862d09cb69f4f9236a1e77327f2c2721a2e95) | `subscribe(1000000000, false)` accepted the full amount and consumed the approval. |

At [block 77,253,262](https://base-sepolia.blockscout.com/block/77253262) the pool held all 1,000 test USDC in escrow. The subscriber qualified for Kite with zero unused allowance. No tokens had been issued and no cash had been released. Funding was 349,000 short of the target. Fees across all six transactions totaled 0.000002636123058597 test ETH. The two gas transfers stayed within the test wallets.

### Verify the receipt

From the repository root after `npm ci`, run these read-only commands with Node 24. No signer is required.

```sh
node scripts/testnet/receipt.mjs
node scripts/testnet/console.mjs --receipt
```

The [receipt checker](../../scripts/testnet/receipt.mjs) compares the [fixed record](../../deployments/testnet/84532/first-subscription.json) against both Base and PublicNode. It checks the transaction inputs, inclusion blocks, token and pool events, historical balances, fees and unused allowance. It reports the confirmation level shared by both providers. The console's **Receipt** tab shows the historical subscription. **Overview** shows the pool as of the displayed snapshot.

### Replay the investor interface

The public subscription went through the contracts directly. The [browser test](../../deploy/subscription/WalletReplay.test.mjs) starts a local Anvil fork at the eligibility block, 77,253,233. It checks the destination and exact input of both wallet calls against the public approval and subscription. It also checks the Kite position, portfolio and activity. The replay needs historical RPC reads and uses a simulated local wallet. It sends no public transaction and requires no signing key or additional funds.

Install Anvil 1.11.0 and Chromium for Playwright (`npx playwright install chromium`, or point `CHROMIUM_PATH` to an installed Chromium). Set `REHEARSAL_SHOTS` to a local directory to save the four replay views.

```sh
node --test deploy/subscription/WalletReplay.test.mjs
```

### Rehearse a refund locally

The public cohort reached its target, so the missed-target refund does not apply. This exercise replays the earlier state as if the remaining subscriptions never arrived. The following [fork tests](../../deploy/subscription/FirstSubscription.t.sol) start with the accepted public position and no synthetic balances. They check a full refund at the deadline and in a separate run 90 days later, after eligibility expires. The tests make no public transactions.

```sh
FOUNDRY_TEST=deploy/subscription forge test --network base \
  --fork-url https://base-sepolia-rpc.publicnode.com --fork-block-number 77253262 \
  --match-contract FirstSubscriptionTest -vv
```

## Settlement setup and funding

The [setup receipts](../../deployments/testnet/84532/settlement-setup.json) cover two subscribers and the three settlement roles. At [block 77,272,395](https://base-sepolia.blockscout.com/block/77272395) on 27 December 2026, the pool had accepted **1,000 of 350,000 Circle test USDC**. It held that amount in escrow, with no issuance or release. The five new gas transfers totaled 0.00005 test ETH. All six setup transactions together cost 0.000001090464405242 test ETH in fees.

| Public transaction | Verified effect |
| --- | --- |
| [Flyer gas](https://base-sepolia.blockscout.com/tx/0xe5edc11fbd7f3c6619e84395a4d3fb3e5a14190f04db3bae30bf3bddcf8bbcca) | 0.00001 test ETH to the subscriber designated to receive test USDC |
| [Glider gas](https://base-sepolia.blockscout.com/tx/0x6b9884536ffbb8562b24bac77998ae8e1532b494f48107fed7973a889344ea51) | 0.00001 test ETH to the second additional subscriber |
| [Operator gas](https://base-sepolia.blockscout.com/tx/0x7cf07d3e330a6a881cee28ac11af0bd3359a5a29c4cc58dc22bc75f845bb7bb0) | 0.00001 test ETH for issuance, proposal and execution |
| [Authoriser gas](https://base-sepolia.blockscout.com/tx/0x71697e79a7068ea2e50860c0d38a59a1f4562a48e616eeea802bfc7ce5c4b905) | 0.00001 test ETH for approval |
| [Administrator gas](https://base-sepolia.blockscout.com/tx/0x6f8b49bf2375aebc95cda04a6c2035158d3f33b3f67fb3a67aefe887cd62025a) | 0.00001 test ETH for confirmation |
| [Eligibility](https://base-sepolia.blockscout.com/tx/0x58781a6a68c7336be7a3a8f48ee5f867394b2ff2f7ae8761e8df5adfab337ebd) | Two synthetic subscriber references, expiring at 16:00 UTC on 10 January 2027 |

### Review the historical setup

The [setup checker](../../scripts/testnet/settlement.mjs) verifies gas and eligibility on both providers. Run `node scripts/testnet/settlement.mjs` to compare the three current holders, balances and approvals. The pool reached its target, so `remaining` is zero and `setup.needed` is null. A direct token transfer to a pool never creates a subscription.

### Rehearse the original plan locally

The [fork test](../../deploy/settlement/Settlement.t.sol) starts with the actual first deposit and all three eligible wallets at block 77,272,395. Only the missing 349,000 test USDC is added locally. No private key or public write is involved. With Forge 1.11.0 and the pinned submodule installed, run the tests from the repository root. The optional [trace checker](../../deploy/settlement/check-trace.mjs) compares the ten top-level calls, senders, contract inputs, transfers, issuance and settlement events with the plan.

```sh
git submodule update --init --recursive
FOUNDRY_TEST=deploy/settlement forge test --network base \
  --fork-url https://base-sepolia-rpc.publicnode.com --fork-block-number 77272395 \
  --match-contract SettlementTest -vv
FOUNDRY_TEST=deploy/settlement forge test --network base \
  --fork-url https://base-sepolia-rpc.publicnode.com --fork-block-number 77272395 \
  --match-contract SettlementTest --match-test testIssueReleaseAndConfirm -vvvv --json \
  | node deploy/settlement/check-trace.mjs
```

| Rehearsal step | Expected result |
| --- | --- |
| Allocate the test cash | The funded wallet transfers 49,000 to Glider and retains 300,000 for Flyer. |
| Subscribe twice | Each subscriber approves its exact amount and opts out of partial acceptance. Unused approvals return to zero. |
| Issue | The operator mints 1,000 Kite, 49,000 Glider and 300,000 Flyer. The pool still holds 350,000. |
| Release | The operator proposes the full amount. The authoriser approves the same proposal. The operator executes it. The [fixed recipient](https://base-sepolia.blockscout.com/address/0x4d1bc3b8660561E50ecD87aDB679c9Aa4316dDc2) receives 350,000. |
| Confirm | The administrator confirms after the recipient balance is reconciled. The local example uses the lock-in timestamp and a 182-day term. The pool is active with no repayment deposits. |

The table describes a simulation. The [public run](#public-issuance-and-settlement) used its own lock time and proposal ID. For an interactive reconstruction, use the [local rehearsal guide](TESTNET-LAB.md#review-the-settlement-plan).

## What was deployed

The pool was created on 27 December 2026 at 10:19:13 UTC in block `77224423`. Four transactions deployed the library, timelock, eligibility registry and pool. The pool created Kite, Glider and Flyer in its constructor. All four transactions succeeded. They used 11,681,327 execution gas and cost 0.000070088987538364 test ETH in total, including data fees.

| Contract | Address and verified source | Creation block and transaction |
| --- | --- | ---: |
| CohortPool | [`0x2a504452e781A2ED5F9E07196bC2cA793238cfea`](https://repo.sourcify.dev/84532/0x2a504452e781A2ED5F9E07196bC2cA793238cfea) | [77224423](https://base-sepolia.blockscout.com/tx/0xe8e01848a6a1f369be32c9f7270be6b71062317cdf6cbdfc62c2f590452aa474) |
| Kite | [`0xa4DBFC384fCa3505f470A3bc8eC3283e896f249E`](https://repo.sourcify.dev/84532/0xa4DBFC384fCa3505f470A3bc8eC3283e896f249E) | [77224423](https://base-sepolia.blockscout.com/tx/0xe8e01848a6a1f369be32c9f7270be6b71062317cdf6cbdfc62c2f590452aa474) |
| Glider | [`0x67f2d4428D3146C4E5B0129D5f826A85978cB827`](https://repo.sourcify.dev/84532/0x67f2d4428D3146C4E5B0129D5f826A85978cB827) | [77224423](https://base-sepolia.blockscout.com/tx/0xe8e01848a6a1f369be32c9f7270be6b71062317cdf6cbdfc62c2f590452aa474) |
| Flyer | [`0x47765Ac7B104a731e3A0D3eE5634437617A46A95`](https://repo.sourcify.dev/84532/0x47765Ac7B104a731e3A0D3eE5634437617A46A95) | [77224423](https://base-sepolia.blockscout.com/tx/0xe8e01848a6a1f369be32c9f7270be6b71062317cdf6cbdfc62c2f590452aa474) |
| EligibilityRegistry | [`0xd0461D21a747B79721Ccf4A5d3ad1C0E5444295E`](https://repo.sourcify.dev/84532/0xd0461D21a747B79721Ccf4A5d3ad1C0E5444295E) | [77224408](https://base-sepolia.blockscout.com/tx/0x390e4922170423ea96544df28c0e67276674f0e656c0b2155d3ae83f5d9013fb) |
| CohortTimelock | [`0x7cABAF42232c32C428753e8ED4A1f1bA6c5a6D5b`](https://repo.sourcify.dev/84532/0x7cABAF42232c32C428753e8ED4A1f1bA6c5a6D5b) | [77224393](https://base-sepolia.blockscout.com/tx/0xdcdfffdb788429c61bcbfdf8694ea0883da14064aa9e61821c59c0f8218d18e3) |
| PoolControls | [`0x9789DD61B753cC76884d8f0697D01F57221465e6`](https://repo.sourcify.dev/84532/0x9789DD61B753cC76884d8f0697D01F57221465e6) | [77224379](https://base-sepolia.blockscout.com/tx/0xbd81443ef0e7fed9afb9ace8a7ddcdc876f74e3b450d26a84e8c098abbe60194) |

The deployment used the [original contracts](https://github.com/jonathanjie/webwing/tree/f446bb253a09778cc05ff50bb8933df1fa17cdd4/contracts/src) and [Foundry deployment script](https://github.com/jonathanjie/webwing/tree/f446bb253a09778cc05ff50bb8933df1fa17cdd4/contracts/script/Deploy.s.sol) without a constructor patch. Solidity 0.8.28 targeted Cancun with one optimizer run and no IR pipeline. Foundry linked PoolControls after compilation. Sourcify reports exact matches for the creation and runtime code at all seven addresses. Blockscout also marks all seven contracts as fully verified.

## Conditions at deployment

- No wallet had eligibility. The pool held zero test USDC, accepted no subscriptions and issued no tokens. The on-chain stage was `Subscribing`. Only eligible addresses can subscribe.
- The test cap is 350,000 USDC and the minimum is 1,000 USDC. The scheduled subscription deadline was 10 January 2027 at 16:00 UTC. The settlement deadline was set to 24 January 2027 at 16:00 UTC, with a 30-day confirmation grace period after full release. The public run completed both steps early.
- The timelock administers the pool and registry, holds the resolver role and has a 48-hour minimum delay. The deployer has no admin role. The test roles use distinct disposable wallets in one workspace. They do not provide independent custody or multisignature controls.
- A fresh test deployment address received [0.01 faucet ETH](https://base-sepolia.blockscout.com/tx/0xdb0cc79ec7621843076999e34b2fa9529a5eec88cf51a9a3a016e3e91a0b0669). The faucet also sent 10 test EQTY to that address. The contracts have no use for EQTY.
- The sanctions oracle is disabled for this rehearsal. Do not put real assets, private identity records or production signing keys on this testnet. Source matching and functional checks do not constitute a security audit. The [mainnet checklist](MAINNET-CHECKLIST.md) remains separate.

## Verify without a wallet

Use Node 24, Git and a checkout containing the [deployment source revision](https://github.com/jonathanjie/webwing/tree/f446bb253a09778cc05ff50bb8933df1fa17cdd4). Install dependencies with `npm ci`. The first command reads Base Sepolia. The second rebuilds locally from the pinned source using native `solc` 0.8.28 on the path or installed by Foundry. If needed, set `SOLC` to the binary path.

```sh
node scripts/check-testnet.mjs 84532
node scripts/rebuild-testnet.mjs 84532
```

The RPC check verifies the chain, receipts, inputs, seven code hashes, pool and class bindings, timing, initial roles and balances. It prints a separate current snapshot. The rebuild reproduces all constructor inputs and addresses. The [JSON record](../../deployments/testnet/84532.json) includes full input and runtime hashes. Each class token lists its creation code hash and its parent transaction.

## Replay the four test scenarios

For high-volume tests, see the [local stress results and reproduction steps](STRESS-TESTS.md). The stress suite reads a pinned snapshot once and runs the workload offline.

Use Foundry 1.11.0 with the pinned forge-std submodule. These tests run on a local fork of the deployment block. They need no private keys and cannot broadcast transactions.

```sh
git submodule update --init --recursive
FOUNDRY_TEST=deploy/testnet forge test --network base \
  --fork-url https://sepolia.base.org --fork-block-number 77224423 \
  --match-contract CohortForkTest -vv
```

The [fork suite](../../deploy/testnet/CohortFork.t.sol) uses the deployed contracts and Circle's test USDC implementation. It sets a synthetic USDC balance for the funding account only on the fork. It covers a missed target and refund, a transfer to another eligible holder followed by failed settlement, two partial repayments of principal, and full repayment at maturity for all three classes. Public balances remain unchanged.
