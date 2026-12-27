# WebWing

[Explore the public demo](https://webwing.jon-marinachain.chatgpt.site/) · [Compare four repayment examples](https://webwing.jon-marinachain.chatgpt.site/how-it-works/) · [Try a sample pool](https://webwing.jon-marinachain.chatgpt.site/app/) · [Read the guide](https://webwing.jon-marinachain.chatgpt.site/guide/)

WebWing models how a project financing pool could work. The SkyWeb example follows a subscription from escrow to a refund or a possible payment at maturity. **Investments are closed.** The public demo uses a fictional balance, fixed example dates and a simulated recipient. Never send money or connect a real wallet to use it.

## Build and test the public demo

Use Node 24, npm and Chromium. The test runner uses Playwright's Chromium by default. Set `CHROMIUM_PATH` to use an existing Chromium installation instead.

```sh
npm ci
npx playwright install chromium
npm run build
npm run test:demo
```

- `npm run dev` serves the source on http://127.0.0.1:4180/ by default.
- `npm run build` type-checks and builds the four pages under `site/` into `dist/`. Static builds use the simulation even if a local devnet variable is set.
- `npm run test:demo` uses the compiled files, checks the responsive layout, aircraft animation and reduced-motion view, compares four repayment outcomes, and runs the six demo stages without a server, wallet or blockchain. Set `DEMO_SCREENSHOTS` to a local directory to capture the screens.
- [Release notes](docs/DEMO-RELEASE.md) describe the files shared with ChatGPT Sites, verification steps and the static fallback.
- [Design language](DESIGN-LANGUAGE.md) covers the aircraft drawings, typography, colour, financial tables and risk disclosures. The original concept draft is archived at the end.

## Demo assumptions

The first sample cohort has a 350,000 USDT target, a six-month term and three illustrative annual rates. The calendar-month model assumes one token per accepted USDT at inception with no conversion costs. The 7% APY example models one funding level. It establishes no minimum payment. Principal can be lost in full.

Read the [v0.5 white paper](docs/whitepaper/WebWing_White_Paper_v0.5.md) and [v0.5 litepaper](docs/whitepaper/WebWing_Litepaper_v0.5.md). Run `npm run papers:demo` after editing their sources, then review the PDFs under `site/public/papers/` before rebuilding. The older v0.4 files under `outputs/whitepaper/` and `docs/whitepaper/` are historical records. Their public download URLs now lead to retirement notices.

## Public contract testnet

The [Base Sepolia deployment](docs/contracts/BASE-SEPOLIA.md) uses test USDC on chain 84532. [View the pool](https://base-sepolia.blockscout.com/address/0x2a504452e781A2ED5F9E07196bC2cA793238cfea) or [inspect the verified source](https://repo.sourcify.dev/84532/0x2a504452e781A2ED5F9E07196bC2cA793238cfea). Do not send real assets. The wallet-free public demo and the earlier [Tempo Moderato rehearsal](docs/contracts/TEMPO-TESTNET.md) remain separate.

The [first public subscription](docs/contracts/BASE-SEPOLIA.md#first-public-subscription) and two further subscriptions filled the original 350,000 test USDC pool. The operator issued 1,000 Kite, 49,000 Glider and 300,000 Flyer. The administrator [confirmed settlement](docs/contracts/BASE-SEPOLIA.md#public-issuance-and-settlement) on 27 December 2026. Subscriptions closed. The 182-day term ends on 27 June 2027 at 13:33:32 UTC. The release went to the designated settlement recipient. Holder repayment is a later step.

After `npm ci`, run `node scripts/testnet/console.mjs --settlement --receipt` to review public receipts and `node scripts/testnet/issuance.mjs` for the read-only verification record.

Use the [USDC wallet lab and testnet console](docs/contracts/TESTNET-LAB.md) to inspect the deployed pool, practise subscriptions with local accounts or step through 23 repayment and refund checkpoints. After `npm ci`, run `node scripts/testnet/console.mjs` to save a read-only Base Sepolia snapshot.

The [stress test report and instructions](docs/contracts/STRESS-TESTS.md) cover the subscription deadline, batch issuance, transfer accounting and simultaneous claims. Start rehearsal batches at 64 holders and estimate each call before issuing.

## Local contract development

The contract sources are under `contracts/src`. Tests use Foundry, OpenZeppelin 5.6.1 from npm and the pinned forge-std submodule.

```sh
git submodule update --init --recursive
npm run test:contracts
npm run test:e2e
```

- Install Forge, Anvil and Cast on your PATH. Local end-to-end scenarios use Anvil, mock assets and a test wallet. They write a local development manifest to `deployments/31337.json`. Run them in a disposable checkout to preserve an existing local manifest.
- For interactive local testing, run `npm run devnet` and, in another terminal, `VITE_WEBWING_NETWORK=devnet npm run dev`. Use only the local test accounts and mock assets.
- Run `npm run gen:abi` after changing a contract interface.

[Architecture](docs/contracts/contracts-at-a-glance.svg) · [Specification](docs/contracts/SPEC.md) · [Owner decisions](docs/contracts/OWNER-DECISIONS.md) · [Mainnet checklist](docs/contracts/MAINNET-CHECKLIST.md)

The example mainnet configuration contains placeholders and historical dates. No capital should be accepted on the strength of a successful build, functional review or passing test suite. Real participation depends on executed terms, verification of custody and operating controls, independent audit closure, testnet rehearsal and written approval.
