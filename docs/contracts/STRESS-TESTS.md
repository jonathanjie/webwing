# WebWing stress test report

**27 December 2026 · [Base Sepolia pool](BASE-SEPOLIA.md) · Block 77,224,423 · Local execution**

Start with **64 holders per mint transaction** on the current test configuration. The largest observed 64-holder call used 5,832,001 gas, 34.8% of the transaction limit. Issuing to the whole cohort at once failed in both full-size examples. No tokens were issued by a failed call.

All 14 stress tests passed both on freshly compiled contracts and on a local replay of the deployment. The existing 18 contract suites and four [deployment fork scenarios](BASE-SEPOLIA.md#replay-the-four-test-scenarios) also passed. Three separate transaction runs completed 4,417 successful local transactions, including 1,602 individual claims. Every payout matched the expected amount to six decimals. Public RPC use was read-only. All test funding was synthetic.

## Issuance and claims

Each run filled the same 350,000 test USDC target. Kite subscribers contributed 1,000 each. The mixed cohort also included one Glider at 25,000 and one Flyer at 100,000, both in the first batch.

| First-time recipients in one call | All Kite, gas used | Mixed classes, gas used |
| ---: | ---: | ---: |
| 32 | 2,940,579 | 3,028,046 |
| **64** | **5,744,534** | **5,832,001** |
| 128 | 11,354,171 | 11,441,638 |
| 160 | 14,159,865 | 14,247,332 |
| 188 | 16,615,319 | 16,702,786 |
| 189 | 16,703,022 | Failed |
| 190 | Failed | Failed |
| Entire list | Failed (350 holders) | Failed (227 holders) |

Each measurement started from the same unissued state within its cohort. Failed samples consumed over 98% of the 16,777,216 gas budget and left `totalMinted` at zero. The harness restored the initial state after each sample. The 4,417 count excludes these measurement trials. Even the last successful samples left less than 0.5% headroom. Class mix, prior issuance, calldata and chain rules can change the result.

| Full local run | Mint calls | Claims per block | Funded | Paid | Rounding surplus |
| --- | ---: | --- | ---: | ---: | ---: |
| 350 Kite | 6 | 350 | 370,405.183550 | 370,405.183400 | 0.000150 |
| 225 Kite, 1 Glider, 1 Flyer | 4 | 227 | 373,554.936146 | 373,554.936048 | 0.000098 |
| One Flyer seller and 1,024 buyers | 1 | 491, 491, 43 | 380,197.317193 | 380,197.316608 | 0.000585 |

Amounts are test USDC. Each row covers a separate run. The script checked each individual balance, zero remaining token supply, the pool's recorded surplus and the total cash balance. For the third row the seller transferred all units after 40% of principal had been funded. The seller received 140,000 and each buyer received 234.567692. A separate test paid the seller last, after reconciliation of the rounding surplus.

Claims were queued before mining on an otherwise empty local chain. The 350-holder wave consumed 101,496,052 gas, 84.6% of the 120,000,000 block budget. The 1,025-payee wave needed three blocks. These numbers measure EVM execution under the selected [Base limits](https://docs.base.org/specifications/transactions/throughput-and-limits). Public inclusion time, competition, data fees, network throughput and RPC reliability remain unmeasured.

## Closing and payment scenarios

- **Last-second orders.** With 2,500.000001 remaining, four new subscribers and one existing holder requested more than the remaining capacity. Of all 120 orderings, 104 filled the pool. In 16 the remaining 500 was below the minimum for a new holder. Every missed close refunded in full. These counts describe this exact set of orders. They do not predict the probability of a failed close.
- **Capacity and retries.** All 350 minimum subscriptions issued exactly once despite individual claims and repeated pages. A separate cohort closed 0.000001 short and returned 349,999.999999 to 349 holders in reverse order. Another run interleaved 1,000 top-ups and accepted just 0.000001 of the last request.
- **Cash flows.** Across 1,024 deposits and 545 claims on three schedules, funding of 378,108.127111 reconciled to 378,108.127109 paid and 0.000002 surplus. Separate tests crossed cost, principal, floor and premium boundaries by one micro-unit. Each setup ran 65,536 seeded trials varying the repayment fraction and amount transferred between holders. Both runs used the same seed.
- **Dates and recovery.** Sixteen calendars covered both value-date endpoints, terms of 181 through 184 days and two confirmation dates. Other runs covered eligibility renewal, refunds after 180 days, partial release with recovery after 90 days and principal-only recovery after a year.

## Team procedure

1. Use confirmed `poolInfo().totalAccepted` and stage at closing. Pending requests can exceed the remaining room without filling the pool. For a missed close, reconcile each refund against its accepted amount.
2. For a locked cohort, estimate each `mintTokens` call with the actual list. Start with 64 or fewer and shrink the list if needed. Check the receipt and `holderInfo` before resuming after an interruption. Account for holders who already used `claimTokens`. Reconcile `totalMinted` with `totalAccepted` and class supplies at completion.
3. At redemption, track receipts per wallet across blocks. Account separately for accrued payments to former holders, remaining balances and surplus. A zero token balance can coexist with a payment still due.

## Reproduce the results

Use Node 24, Forge and Anvil 1.11.0, and Solidity 0.8.28. From the repository root, run the compiled fixture first. No keys or wallet configuration are required.

```sh
git submodule update --init --recursive
npm ci
FOUNDRY_TEST=deploy/stress WEBWING_REPLAY=false forge test \
  --fuzz-seed 0x84532 --fuzz-runs 65536 -vv
```

The [capture test](../../deploy/capture/BaseState.t.sol) reads the deployment block, checks seven runtime hashes against the [manifest](../../deployments/testnet/84532.json) and exports the contract state used by these scenarios. It sets a synthetic balance for one local funding account. This is a partial state export. Keep it in the ignored folder.

```sh
mkdir -p deployments/.stress
FOUNDRY_TEST=deploy/capture forge test --network base \
  --fork-url https://sepolia.base.org --fork-block-number 77224423 \
  --match-contract BaseStateTest -vv
```

The [functional tests](../../deploy/stress) and [transaction benchmarks](../../scripts/stress-batches.mjs) can now run offline. The benchmark starts and stops its own loopback-only Anvil instance on chain 31337 using Osaka rules. It emits JSON with every batch sample, gas statistics, claim block sizes and cash balances in millionths of test USDC. Gas totals in the Forge tests cover many operations within a test and should never be used as single-transaction estimates.

```sh
FOUNDRY_TEST=deploy/stress WEBWING_REPLAY=true forge test --offline \
  --fuzz-seed 0x84532 --fuzz-runs 65536 -vv
node scripts/stress-batches.mjs > deployments/.stress/kite.json
node scripts/stress-batches.mjs --mixed > deployments/.stress/mixed.json
node scripts/stress-batches.mjs --secondary > deployments/.stress/secondary.json
```

These results cover functional behavior and local capacity. Independent security review, a live lifecycle rehearsal and the remaining [launch checks](MAINNET-CHECKLIST.md) are still required before accepting real funds.
