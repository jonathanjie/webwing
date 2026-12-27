# WebWing on Tempo Moderato

[Pool on Tempo Explorer](https://tempo.com/explorer/address/0x6Fa1Ac2F1b025c8a2Dd56a869c858Ffbb58925EC/?chain=testnet) · [Creation transaction](https://tempo.com/explorer/tx/0xa376ff71e49b64221ccb39984eca183c80c63157ba90d09221c7a9324f503b3f/?chain=testnet) · [Verified source](https://repo.sourcify.dev/42431/0x6Fa1Ac2F1b025c8a2Dd56a869c858Ffbb58925EC) · [Deployment record](../../deployments/testnet/42431.json)

**Test assets only. Do not send funds to these addresses.** WebWing deployed the pool on 27 December 2026 at 09:51:44 UTC, block `51019071` of Tempo Moderato (chain `42431`). Seven transactions succeeded. The contracts use six-decimal faucet-issued **PathUSD** at `0x20C0000000000000000000000000000000000000`. The existing contract field `usdt` stores this test asset's address.

The [public demo](https://webwing.jon-marinachain.chatgpt.site/) remains a wallet-free simulation. This record lives under `deployments/testnet/`, outside the app's network list. The demo's USDT examples and the testnet pool have separate balances and timelines.

## Deployment record

| Contract | Address and verified source | Deployment block |
| --- | --- | ---: |
| CohortPool | [`0x6Fa1Ac2F1b025c8a2Dd56a869c858Ffbb58925EC`](https://repo.sourcify.dev/42431/0x6Fa1Ac2F1b025c8a2Dd56a869c858Ffbb58925EC) | 51019071 |
| CohortTimelock | [`0xED4ae26fDf39618dC527580A586308297eCb15D9`](https://repo.sourcify.dev/42431/0xED4ae26fDf39618dC527580A586308297eCb15D9) | 51019048 |
| EligibilityRegistry | [`0xdBeB19109b1F50f2eB2Ba1FC138D64b0c2A8ada2`](https://repo.sourcify.dev/42431/0xdBeB19109b1F50f2eB2Ba1FC138D64b0c2A8ada2) | 51019052 |
| Kite | [`0x787cB8690dCA150b0be1368E09db9AadC0ac5721`](https://repo.sourcify.dev/42431/0x787cB8690dCA150b0be1368E09db9AadC0ac5721) | 51019057 |
| Glider | [`0x71E03350d605B4b5b282FdEB1aF0a28a11Ba4BFB`](https://repo.sourcify.dev/42431/0x71E03350d605B4b5b282FdEB1aF0a28a11Ba4BFB) | 51019061 |
| Flyer | [`0xB87Fa43deC48dB0d51129DAaB715555651ed9F88`](https://repo.sourcify.dev/42431/0xB87Fa43deC48dB0d51129DAaB715555651ed9F88) | 51019066 |
| PoolControls | [`0x9789DD61B753cC76884d8f0697D01F57221465e6`](https://repo.sourcify.dev/42431/0x9789DD61B753cC76884d8f0697D01F57221465e6) | 51019043 |

- The registry started empty. The pool held zero PathUSD, accepted zero subscriptions and minted no class tokens at deployment.
- Test parameters set a cap of 350,000 and a minimum of 1,000 test PathUSD. The subscription deadline is 10 January 2027 at 16:00 UTC. If the cap is missed, the pool enters the refund stage. The settlement deadline is 24 January 2027 at 16:00 UTC, with a 30-day confirmation grace period after a full release.
- The timelock administers the registry and pool and holds the resolver role. Its minimum delay is 48 hours. The deployer has no admin role. The test roles use distinct disposable addresses controlled in one workspace. They do not provide independent custody or multisignature approval.
- The sanctions oracle is disabled. No production credentials, KYC data or real assets belong on this deployment. Keep [mainnet approval](MAINNET-CHECKLIST.md) separate. These tests do not constitute a security audit or a public investment launch.

## How the contracts were built

[Source commit `bb769bb`](https://github.com/jonathanjie/webwing/tree/bb769bbb079dac6e533dc309d605cc72b21cc4d7) uses Solidity 0.8.28, Cancun, one optimizer run and no IR pipeline. The original pool constructor creates all three class tokens. That transaction exceeds [Tempo's 30 million gas limit](https://tempo.com/docs/evm-differences). On Moderato the final pool transaction used 28,344,927 gas after the tokens were created separately.

The [testnet constructor patch](../../deploy/tempo-moderato/constructors.patch) applies only to a temporary build. Each token points to the pool's predicted CREATE address. The pool checks the chain, token controller, class index, decimals, zero supply, name and symbol before accepting the three addresses. The build check compares the executable instructions excluding Solidity metadata, the public ABI excluding constructors, and library and immutable offsets against the original contracts. The canonical contracts and deployment script remain unchanged.

Sourcify reports exact creation and runtime matches for all seven addresses. Tempo's verifier reports six exact runtime matches and a runtime match for CohortPool. For that verifier the library address had to be supplied at compile time, which changes Solidity metadata. The deployed build links PoolControls after compilation. The offline rebuild below reproduces that sequence and compares the full input hashes including the original metadata.

## Reproduce the checks

Run from a checkout containing the source commit above. Use Node 24, Git and `npm ci`. None of these checks requires a wallet, private key or broadcast.

```sh
node scripts/check-moderato.mjs
node scripts/rebuild-moderato.mjs
```

The first command reads receipts, code and deployment state from [Tempo's testnet RPC](https://rpc.moderato.tempo.xyz), checks the initial role assignments and token bindings, then prints the current stage and balances in base units. Set `NODE_USE_ENV_PROXY=1` if your network requires an environment proxy. The second command runs offline. It needs native `solc` 0.8.28 on the path or installed by Foundry. Set `SOLC` to the binary path if necessary.

For the four lifecycle tests use Foundry 1.11.0 and the pinned forge-std submodule. Foundry 1.7.1 produced a local PathUSD policy error on this fork.

```sh
git submodule update --init --recursive
FOUNDRY_TEST=deploy/tempo-moderato forge test --network tempo \
  --fork-url https://rpc.moderato.tempo.xyz --fork-block-number 51019071 \
  --match-contract ModeratoForkTest -vv
```

The [fork tests](../../deploy/tempo-moderato/ModeratoFork.t.sol) run locally against the deployed pool and the chain's PathUSD implementation. They exercise an underfilled refund, a class transfer followed by failed settlement, two instalments of principal, and full settlement through maturity and claims for all three classes. Time advances only on the local fork. The public pool stays untouched.
