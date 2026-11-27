# Live devnet E2E findings

Run `node scripts/e2e.mjs` to reproduce.

| Scenario | Finding | Status |
|---|---|---|
| `subscribe.test.mjs` | Portfolio did not show an accepted position before minting. | Fixed in `site/src/app/views/live.ts` (accepted position card with its class). The test now matches the class case-insensitively because the heading is uppercased by CSS. |
| `transfer.test.mjs` | A transfer to an ineligible wallet showed a raw custom error (0x3a1c1545). | Fixed in `site/src/app/chain/source.ts`: reverts decode against the pool, token, registry and USDT error ABIs and map NotEligible to plain words. |
