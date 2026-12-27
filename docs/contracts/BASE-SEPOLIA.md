# WebWing on Base Sepolia

[View the pool](https://base-sepolia.blockscout.com/address/0x2a504452e781A2ED5F9E07196bC2cA793238cfea) · [Deployment transaction](https://base-sepolia.blockscout.com/tx/0xe8e01848a6a1f369be32c9f7270be6b71062317cdf6cbdfc62c2f590452aa474) · [Verified source](https://repo.sourcify.dev/84532/0x2a504452e781A2ED5F9E07196bC2cA793238cfea) · [Deployment record](../../deployments/testnet/84532.json)

**Base Sepolia is WebWing's primary contract testnet. Do not send real assets.** This deployment uses Circle's six-decimal [test USDC](https://base-sepolia.blockscout.com/address/0x036CbD53842c5426634e7929541eC2318f3dCF7e) on chain `84532`. The existing interface calls the cash asset `usdt`. The token address and symbol identify test USDC for this deployment.

The [public site](https://webwing.jon-marinachain.chatgpt.site/) is a separate, wallet-free simulation. Its sample USDT figures do not describe on-chain balances. The testnet record stays outside the site's network list. The earlier [Tempo Moderato rehearsal](TEMPO-TESTNET.md) has its own pool and roles.

Use the [testnet lab guide](TESTNET-LAB.md) for a read-only console and disposable local wallets. The lab models obligations in USDC units and reconciles cash transfers against pool events. The dollar value of those units can change.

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
- The test cap is 350,000 USDC and the minimum is 1,000 USDC. The subscription deadline is **10 January 2027 at 16:00 UTC**. If the cap is missed, the pool enters the refund stage. The settlement deadline is 24 January 2027 at 16:00 UTC, with a 30-day confirmation grace period if the full amount is released.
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
