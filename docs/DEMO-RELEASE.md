# Public demo release

The public build is a browser-local simulation. The signing interface and network client belong only to local development. The release does not change production contracts, investor eligibility, custody, signer permissions or a treasury.

## What to sync

The GitHub source for the web application is `site/`, `package.json`, `package-lock.json`, `tsconfig.json` and `vite.config.ts`. Mirror these inputs into the existing ChatGPT Site. Preserve the Site's own hosting manifest, repository and access settings. It also needs the two v0.5 Markdown sources and the paper export and demo test scripts to reproduce those checks. Keep contract and development network materials in GitHub.

Use a clean GitHub commit and the same Node and npm versions. Record that commit in the Site source commit message. Build each checkout separately. Compare every output file by relative path and SHA-256. Store the mapping from GitHub commit to Site source commit, hosted version, build manifest and verification results in the release record.

## Acceptance checks

1. Run `npm ci`, `npm run build` and `npm run test:demo`. Repeat the static build with the local devnet setting to verify that public files remain offline. Review the visible notice before a wallet or amount action, the scenario date and the simulated recipient.
2. Check 320, 390, 768 and 1440 CSS pixels. Try touch, keyboard, reduced motion, the alternate funding paths, reset and the recovery calculator. Check the guide with JavaScript disabled. Compare the four repayment examples for 10,000 USDT. Confirm the funding percentage agrees between the homepage and pool, and that the six-month returns match the guide.
3. Open both current PDFs. Confirm the model uses calendar months, fees and currency are described as assumptions and the loss example is visible. Both v0.4 URLs should show retirement notices.
4. Verify a saved version against the build and the existing public Site after publishing. Check the delivered HTML, referenced assets and PDF bytes. Record and investigate any host transformation.
5. Before promotion, obtain independent copy, legal and product review. Ask first-time readers whether money can move and record the answers. Software tests alone cannot establish comprehension or legal clearance.

## If the demo needs to come down

Pause promotion and have the release owner publish the standalone [information page](../site/public/demo-only.html) at the affected entry points. It has no script, form, tracking or outbound action. Verify the served result from the public URL and record the incident. Do not restore an older version that could suggest a live subscription window. Resume after the intended demo and its downloads have been independently rechecked.
