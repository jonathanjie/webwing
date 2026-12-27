# Mainnet checklist

Complete the steps in order. Keep evidence for each check. Do not accept live capital until all launch checks pass.

## 1. Legal and fund

- [ ] Obtain counsel's written classification, legal route and required registrations and approvals, including tokenisation approval.
- [ ] Confirm permitted marketing, investor groups and minimums for each country.
- [ ] Approve all [owner decisions](OWNER-DECISIONS.md) and align the code, offering documents, white paper and dapp.
- [ ] Execute the fund documents and fix the fees, floor conditions, conversion rule, recovery costs and payment order.
- [ ] Name the administrator, custodian, distributor and payment provider; obtain written acceptance of their duties.
- [ ] Confirm bond title, custody, investment approval, the liquidity reserve and related-party disclosures.
- [ ] Confirm legal register priority, reconciliation, identity checks, wallet recovery and workout procedures.

## 2. Chain and assets

- [ ] Select the target chain and confirm its chain ID, finality, fees and wallet support.
- [ ] Verify the USDT address with the issuer and confirm onchain that `decimals()` returns 6.
- [ ] Test the target USDT transfer, approval and freeze behavior.
- [ ] Verify the settlement recipient and reconciliation address with the fund and payment provider.
- [ ] Confirm funding and the process for conversion quotes, costs, depeg limits and sponsor contributions.

## 3. Keys and roles

- [ ] Create the 3-of-5 operator Safe, 2-of-3 guardian Safe and governance Safe; record all other role thresholds.
- [ ] Confirm hardware wallets, secure backups and signer replacement procedures.
- [ ] Appoint the independent authoriser and ratifier, administrator, recovery administrator, recovery approver and eligibility administrator.
- [ ] Verify role separation and independence of the people behind the addresses, not only the address pairs.
- [ ] Confirm timelock proposers, independent cancellers, execution permissions and a delay of at least 48 hours.
- [ ] Confirm that the timelock holds both admin and resolver roles and that no deployer has unintended authority.

## 4. Code

- [ ] Freeze Solidity 0.8.28, OpenZeppelin Contracts 5.6.1, compiler settings and dependency locks for the audited build.
- [ ] Obtain an independent audit that covers the pool, tokens, registry, timelock, deployment scripts and their interactions.
- [ ] Resolve audit findings and obtain reviewer confirmation before accepting capital.
- [ ] Run and publish the test suite and results, including unit, fuzz, invariant and dapp end-to-end tests.
- [ ] Run Slither and record clean results or review and document each finding.
- [ ] Check contract sizes with `forge build --sizes` against the target chain limits for runtime and creation code.
- [ ] Prepare reproducible builds and explorer source verification for all deployed contracts; complete verification after deployment.

## 5. Deployment

- [ ] Replace every placeholder in the mainnet parameters file and have two people review all amounts, addresses, roles and UTC dates.
- [ ] Dry run deployment on a fork of the target chain and check the resulting configuration. Repeat the [issuance and claim load tests](STRESS-TESTS.md) with the intended terms, asset and chain limits before choosing an operating batch size.
- [ ] Rehearse the full lifecycle on public testnet, including lock-in, settlement, transfers, maturity, claims and at least one failure and recovery path.
  - [Base Sepolia cohort 1](BASE-SEPOLIA.md#public-issuance-and-settlement) completed public subscription, lock-in, issuance, release and confirmation on 27 December 2026. Its maturity and holder claims have been rehearsed locally. Public transfers of issued units, maturity, claims and the failure and recovery exercise still need separate evidence.
- [ ] Obtain the administrator's written acceptance of the rehearsal and reconciliation results.
- [ ] Authorise and execute mainnet deployment without opening access to investors before the launch gate.
- [ ] Verify deployed source on the explorer and compare deployed bytecode, configuration and role assignments with the reviewed build.
- [ ] Publish the deployment manifest, chain ID, addresses, reviewed source, audit scope and resolved findings.

## 6. Dapp

- [ ] Set the live network configuration and check every address against the verified deployment manifest.
- [ ] Select and test the RPC provider and its fallback, limits and availability.
- [ ] Test wallet connection, network switching, approvals, transfers, refunds and claims with wallets on the target chain.
- [ ] Confirm that the dapp shows live terms and balances, not demo data, and blocks ineligible subscriptions.
- [ ] Monitor contract events and test alerts for releases, pauses, settlement failures, recovery, payments and role changes.
- [ ] Alert when all cash is released but the administrator has not confirmed settlement by the latest settlement time. Set an additional alert before `latestSettlementTime + confirmationGrace`. Verify the deployed grace with the administrator. Confirm by that boundary; afterward anyone can record the principal-only default.
- [ ] Approve and rehearse incident procedures for a USDT depeg, blocked wallet, chain outage, missing bank payment and missed bond payment.

## 7. Go-live and after

- [ ] Obtain final written launch approval from the owner, counsel and administrator; confirm that all earlier checks pass.
- [ ] Publish the final terms series and UTC dates before enabling investor access.
- [ ] Reconcile the legal register, escrow, pool tokens, custody records and payments on a regular schedule.
- [ ] Monitor deadlines, settlement, bond payments and outstanding claims; report incidents to the required parties.
- [ ] Reconcile unclaimed balances and surplus before final legal resolution; keep the required records.

## What code cannot prove

Tests and audits reduce code risk. They do not prove that the EGX Bonds exist, that the offer is lawful or that the investor claim is enforceable. The custodian, counsel and administrator must supply independent evidence. See [white paper, Section 13, Assurance](../whitepaper/WebWing_White_Paper_v0.4.md).

- [ ] **L8:** Keep at least one timelock proposer operational. Verify quorum, signer replacement and scheduling in a rehearsal. A live executor cannot schedule a proposal on its own.
- [ ] **L13:** Confirm the offchain escalation procedure with the USDT issuer. If USDT blocks the pool or pauses transfers, the pool has no onchain fix; removing a WebWing pause does not restore payment.
- [ ] Record the sanctions oracle address (or explicit zero) for this chain. Verify its return shape and availability, and verify the deployed `PoolControls` library and pool link address.
