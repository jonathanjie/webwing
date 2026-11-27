# Static analysis

Tool: Slither 0.11.6, medium and high detectors, mocks, tests, scripts and libraries excluded. Raw output: [slither-medium-high.txt](slither-medium-high.txt). Triage by the final reviewer (Fable), 27 Nov 2026; rerun after the fix round, same 12 results less the recovery ordering warning plus one more equality check in `claim`. Rerun after every contract change.

| Detector | Count | Verdict | Reason |
|---|---|---|---|
| reentrancy-no-eth, reentrancy-balance | 2 (both in `claim`) | False positive | The external calls go only to the pool's own tokens (no callbacks) or the fixed USDT address. Every entry point is `nonReentrant`. The earlier `executeRecovery` result is gone: its state writes now come before `recoveryTransfer`. |
| incorrect-equality | 6 | False positive | Exact comparisons of stored counters (cap reached, tranche full, stage checks). No value can be pushed in from outside to break them, because the pool uses internal counters, never `balanceOf(this)`. |
| uninitialized-local | 3 | False positive | Locals start at 0 by design and are set on the paths that use them. |
| weak-prng | 1 | False positive | `remainder %= WAD` is fixed-point remainder maths, not randomness. |

Result: no exploitable Slither finding. The defects found by review are listed in [REVIEW.md](REVIEW.md) and fixed in the contract fix round.
