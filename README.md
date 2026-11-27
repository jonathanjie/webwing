# WebWing

WebWing is an onchain marketplace where RWA and Web3 projects raise funds. SkyWeb is the first manager program. Its Cayman Islands fund holds EGX Bonds, issued by EGX Bond LLC. SkyWeb and WebWing are developed by the same team.

## Working materials

- `site/` is the web root: the home page (`index.html`), How It Works (`how-it-works/`), the app's SkyWeb
  pool page (`app/`, demo data and a simulated wallet) and the product guide (`guide/`).
  Vite builds it into `dist/`. Public pages name SkyWeb only, never the bond issuer.
- `DESIGN-LANGUAGE.md` sets the visual and verbal rules: the Flyer, colour, status tags, type, motion.
- `docs/design/concepts/` holds the concept images the design was built from.
- `scripts/capture.mjs` takes review screenshots of the running page.

## Local preview

```sh
npm install
npm run dev      # http://127.0.0.1:4180/
npm run build    # type check, then build into dist/
```

Review hooks: `?t=6` holds the hero clock; `?s=4.5` holds the scroll story in the middle of stage 05.
Publish only the contents of `dist/` if an external host is selected.

## Contracts and live dapp

At a glance: [docs/contracts/contracts-at-a-glance.svg](docs/contracts/contracts-at-a-glance.svg) (PNG beside it).

Spec and records: [docs/contracts/SPEC.md](docs/contracts/SPEC.md) (build spec and decisions), [REVIEW.md](docs/contracts/REVIEW.md), [ANALYSIS.md](docs/contracts/ANALYSIS.md), [OWNER-DECISIONS.md](docs/contracts/OWNER-DECISIONS.md), [MAINNET-CHECKLIST.md](docs/contracts/MAINNET-CHECKLIST.md).

- Contracts: `contracts/src` (CohortPool, PoolToken, EligibilityRegistry; frozen interfaces in `contracts/src/interfaces`). Tools: Foundry (`brew install foundry`), OpenZeppelin 5.6.1 from npm, forge-std in `lib/`.
- `npm run test:contracts` runs the unit, fuzz and invariant tests (`forge test`).
- `npm run devnet` starts a local anvil chain, deploys a mock USDT and the pool, and writes `deployments/31337.json`.
- `VITE_WEBWING_NETWORK=devnet npm run dev` runs the dapp against the devnet. Without the variable the dapp runs on demo data.
- `npm run gen:abi` regenerates `site/src/app/chain/abi.ts` after a contract change.
- `npm run test:e2e` runs the end-to-end scenarios (anvil, devnet deploy, the dapp in Chromium with a test wallet).
- Mainnet params template: `deploy/params/example-mainnet.json`; deploy script `contracts/script/Deploy.s.sol`. Nothing here deploys to a public network.

## Open product terms

The owner set the first pool's terms on 26 Nov 2026: a 350,000 USDT target, a fixed six-month term with no extension, a 12–18 % APY target return in three tiers set by each wallet's total (Kite, Glider, Flyer), paid with the principal at month six, and a 7 % APY floor: "In the event of a black swan, the fund will pay out a 7 % APY payout." The asset is EGX Bonds, issued by EGX Bond LLC, held by the Cayman Islands fund (owner, 27 Nov 2026). Public copy states terms as numbers only. White paper v0.4 (`docs/whitepaper/`, exported to `outputs/whitepaper/`) replaces v0.3, which is withdrawn. Rebuild the PDF and Word files with `node scripts/export-paper.mjs docs/whitepaper/WebWing_White_Paper_v0.4.md outputs/whitepaper`. Fix the floor payout terms in the fund documents. Reconcile these terms with fund expenses and the valuation method for the floor. Confirm collateral, custody, enforcement and investor eligibility before publishing an executable offer.
