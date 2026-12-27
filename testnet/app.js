// Browser-side rendering for a fixed testnet snapshot or a manually refreshed loopback session.
(() => {
  const el = id => document.getElementById(id);
  const { base, rehearsals, lab, server } = JSON.parse(el("measurements").textContent);
  const byId = new Map(rehearsals.map(r => [r.id, r]));
  const beforeRelease = ["funding", "locked", "paused", "released"];
  const settlementSteps = rehearsals.filter(r=>r.settlement).map(r=>r.id);
  const paths = {
    ...(settlementSteps.length ? {"Cohort 1 settlement":settlementSteps} : {}),
    "Full repayment": [...beforeRelease, "active", "maturing", "instalment", "trade", "funded", "paid", "scheduled", "resolved"],
    "Missed target": ["funding", "closing", "missed", "refunds"],
    "Partial release": [...beforeRelease, "release-due", "failure", "partial", "recovered"],
    "Unconfirmed settlement": [...beforeRelease, "due", "grace", "last", "expired"],
  };
  const format = new Intl.NumberFormat("en-US");
  const date = new Intl.DateTimeFormat("en-GB", { day:"numeric", month:"short", year:"numeric", timeZone:"UTC" });
  function time(seconds, exact = false) {
    const d = new Date(Number(seconds) * 1000);
    return date.format(d) + " · " + d.toISOString().slice(11, exact ? 19 : 16) + " UTC";
  }
  function money(value) {
    const n = BigInt(value);
    const abs = n < 0n ? -n : n;
    const fraction = String(abs % 1000000n).padStart(6,"0");
    return (n < 0n ? "−" : "") + format.format(abs / 1000000n) + "." +
      (fraction.endsWith("0000") ? fraction.slice(0,2) : fraction);
  }
  const number = x => format.format(BigInt(x));
  const total = list => list.reduce((n,x) => n + BigInt(x), 0n);
  const short = hash => hash.slice(0,8) + "…" + hash.slice(-6);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const explorer = (path, label) => `<a href="https://base-sepolia.blockscout.com/${esc(path)}" target="_blank" rel="noopener noreferrer" title="${esc(path.split("/").at(-1))}">${esc(label)}<svg class="outbound" aria-hidden="true" viewBox="0 0 12 12"><path d="M2 10 10 2M3 2h7v7"/></svg></a>`;
  const soft = str => `<span class="note">${esc(str)}</span>`;
  const row = (label, value, cls = "") => `<div class="row ${cls}"><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
  const panel = (title, body, side = "") => `<section class="panel"><div class="heading"><h2>${esc(title)}</h2>${side}</div>${body}</section>`;
  const grid = (left,right) => `<div class="grid"><div class="stack">${left}</div><div class="stack">${right}</div></div>`;
  const unit = '<span class="mono">TEST USDC</span>';
  const heading = (title, detail) => `<div class="panel callout"><div class="eyebrow">${esc(title)}</div>${detail}</div>`;
  const branch = () => paths[el("path").value];
  let live = base;
  let session = lab;
  let local = !base;
  let view = base?.setup ? "setup" : base?.receipt ? "receipt" : "summary";
  let refreshError = "";
  const current = () => session || (local ? byId.get(el("scenario").value) : live);

  function balance(s) {
    const c = s.cash;
    return panel("Cash reconciliation", `<dl>
      ${row("Escrow", money(c.escrow))}
      ${row("Reserved for holders", money(c.reserve))}
      ${row("Unpaid recovery costs", money(c.unpaidCosts))}
      ${row("Recorded surplus", money(c.surplus))}
      ${row("Ledger balance", money(c.expected), "total")}
      ${row("USDC in the pool", money(c.usdc))}
      ${row("Difference", money(c.difference), BigInt(c.difference) === 0n ? "good" : "bad")}
      </dl>`, unit);
  }
  const labels = ["Kite","Glider","Flyer"];
  function issuance(s) {
    return panel("Token issuance", `<table>
      <thead><tr><th>Class</th><th>Issued</th><th>Outstanding</th></tr></thead>
      <tbody>${labels.map((name,i)=>`<tr><td>${name}</td><td>${money(s.book.minted[i])}</td><td>${money(s.supply[i])}</td></tr>`).join("")}
      <tr class="total"><td>Total</td><td>${money(s.info.totalMinted)}</td><td>${money(total(s.supply))}</td></tr></tbody>
      </table><p class="hint">${money(s.unissued)} accepted units still await issuance. Paid and burned units remain in the issued total.</p>`, '<span class="mono">UNITS</span>');
  }
  function dates(s) {
    const x = s.info;
    const items = [["Subscription close",x.deadline],["Settlement deadline",x.latestSettlementTime]];
    if (s.confirmationCutoff) items.push(["Confirmation cutoff",s.confirmationCutoff]);
    if (+x.valueDate) items.push(["Value date",x.valueDate],["Maturity",x.maturity]);
    const next = s.next ? `<div class="keydate"><strong>${time(s.next.at)}</strong><span>${esc(s.next.name)} · next deadline</span></div>` : "";
    const list = items.filter(([name]) => name !== s.next?.name);
    return panel("Key dates", next + `<dl>${list.map(([name, t]) => row(name,time(t))).join("")}</dl>`);
  }

  const descriptions = {
    funding:"Two test subscribers have funded the pool. Subscriptions remain open until the deadline or full funding.",
    closing:"The remaining room cannot be counted as subscribed. At the deadline this pool will switch to refunds.",
    missed:"The target was missed. Holders can individually claim the USDC they deposited.",
    refunds:"Both test subscribers received the full amount originally accepted. Escrow is empty.",
    locked:"The pool hit its cap. All three classes now need to be issued before the administrator can confirm settlement.",
    paused:"The guardian paused releases and the ratifier extended the pause. Escrow stays in the pool.",
    released:"The operator released 140,000 test USDC after separate approval. The rest remains in escrow.",
    "release-due":"The remaining release has not occurred. One second later the pool will enter failed settlement.",
    failure:"Only the unreleased 210,000 test USDC is immediately available. The ledger records the change even before the first recovery transaction.",
    partial:"All three holders collected 60% of principal. The remaining 40% depends on recovery.",
    recovered:"The remaining 140,000 arrived 90 days later. All holders recovered principal, with no investment return.",
    due:"The full amount has left escrow. The administrator still needs to confirm the purchase and dates.",
    grace:"The full amount was released. The administrator can still confirm within the 30-day grace period.",
    last:"This is the final eligible second for confirmation. After this boundary the principal-only rules apply.",
    expired:"The entire subscription was released. The pool now owes principal only and has no funds to pay it.",
    active:"The administrator confirmed full settlement for a 182-day term. The recorded payment schedule does not represent cash received.",
    maturing:"One hour remains. Reconcile the issuer payment with the administrator before recording any deposits.",
    instalment:"The first deposit funds 1,250 in recovery costs and 40% of principal. The cost recipient has yet to withdraw.",
    trade:"The seller received 6,000 in accrued principal after transferring 5,000 Kite units. Future payments on those units belong to the buyer.",
    funded:"The remaining repayment has arrived. A deliberate 10 USDC excess is recorded separately as surplus.",
    paid:"Four holders received their full calculated payments. A rounding remainder of 0.000002 joins the 10 USDC excess.",
    scheduled:"The reconciliation address received all surplus. One resolution was cancelled and its replacement entered the 48-hour timelock.",
    resolved:"The timelock executed resolution after the full delay. All tokens are burned and the pool has no remaining cash.",
  };
  function note(s) {
    if (session) return heading("Local wallet lab", `<div class="headline">${s.checks.filter(c=>c.ok).length} of ${s.checks.length} checks passed</div>
      <p>These figures reflect the test wallets in your current session. Refresh after each action to see its effect on the pool.</p>
      <p>Resetting the lab restores the opening balances. Save a CSV first if you need a record.</p>`);
    if (s.settlement) {
      const r = s.settlement;
      return heading("Local settlement rehearsal", `<div class="headline">${esc(s.title)}</div><p>${esc(r.detail)}</p>`) +
        panel("Test wallets",`<table>
        <thead><tr><th>Class</th><th>Balance</th><th>Approval</th></tr></thead>
        <tbody><tr><td>Glider</td><td>${money(r.gliderCash)}</td><td>${money(r.gliderApproval)}</td></tr>
        <tr><td>Flyer</td><td>${money(r.flyerCash)}</td><td>${money(r.flyerApproval)}</td></tr></tbody></table>
        <dl>${row("Settlement recipient",money(r.recipient),"total")}</dl>
        <p class="hint">Simulated test USDC only. No public transactions.</p>`,unit);
    }
    if (s.local) return heading("Local rehearsal", `<div class="headline">${esc(s.title)}</div><p>${esc(descriptions[s.id])}</p>`);
    return heading("Base Sepolia · Read only", `<div class="headline">${s.checks.filter(c=>c.ok).length} of ${s.checks.length} checks passed</div>
      <p>Base and PublicNode agreed on the pool and USDC balance at block <b>${number(s.height)}</b>. This snapshot can change as later blocks arrive.</p>
      <p>Only eligible test wallets can subscribe. The minimum is <b>${money(s.info.minimum)} test USDC</b>.</p>`);
  }
  function summary(s) {
    const x = s.info;
    const rounded = Number((BigInt(x.totalAccepted) * 10000n + BigInt(x.cap)/2n) / BigInt(x.cap)) / 100;
    const percent = BigInt(x.totalAccepted) < BigInt(x.cap) ? Math.min(99.99,rounded) : 100;
    const metric = (key, val, detail) => `<div class="metric"><span class="eyebrow">${key}</span><div class="number">${val}</div><div class="hint">${detail}</div></div>`;
    const main = `<div class="panel metrics">${metric("Accepted · test USDC",
      `<div class="amounts">${money(x.totalAccepted)} ${soft(percent + "% of target")}</div>`,
      `<div class="track"><span style="width:${Math.max(0,Math.min(100,percent))}%"></span></div><div style="margin-top:6px">Target ${money(x.cap)}</div>`)}
      ${metric("Pool balance",money(s.cash.usdc),"Test USDC held on chain")}
      ${metric("Paid to holders",money(s.book.paid),number(s.book.counts.Claimed ?? 0)+" claims · excludes refunds")}</div>`;
    return main + grid(balance(s)+issuance(s), s.settlement ? note(s)+dates(s) : dates(s)+note(s));
  }

  const lines = [
    ["Subscriptions","subscribed",1],["Refunds","refunded",-1],["Released for settlement","released",-1],
    ["Redemption deposits","deposited",1],["Recovery costs paid","costs",-1],["Payments to holders","paid",-1],["Surplus transferred","swept",-1],
  ];
  const tranches = ["Recovery costs","Principal","Floor return","Additional return"];
  function ledger(s) {
    const movement = panel("Cash movements", `<dl>${lines.map(([label,key,sign])=>
      row(label,money(BigInt(s.book[key])*BigInt(sign)))).join("")}${row("Net cash",money(s.cash.expected),"total")}</dl>`,unit);
    const schedule = panel("Payment order", `<table>
      <thead><tr><th>Priority</th><th>Owed</th><th>Funded</th><th class="narrowHide">Remaining</th></tr></thead>
      <tbody>${tranches.map((label,i)=>`<tr><td>${label}</td><td>${money(s.info.owed[i])}</td><td>${money(s.info.funded[i])}</td>
        <td class="narrowHide">${money(s.outstanding[i])}</td></tr>`).join("")}</tbody></table>
      <p class="hint">${money(total(s.outstanding))} test USDC remains unfunded. Funding includes cash already withdrawn by recipients.</p>`,unit);
    return grid(movement+schedule,balance(s)+note(s));
  }
  function activity(s) {
    if (!s.recent.length) return grid(panel("Activity", `<p class="note">No pool operations were recorded between deployment and block ${number(s.height)}. Expected roles are verified under Checks.</p>`),note(s));
    const rows = s.recent.map(event => {
      const description = event.name.replace(/([a-z])([A-Z])/g,"$1 $2").toLowerCase();
      const name = description.charAt(0).toUpperCase() + description.slice(1);
      const amount = event.amount != null ? money(event.amount) + (event.name === "TokensMinted" || event.name === "Transfer" ? " units" : " USDC") : event.action || "—";
      const ref = s.local ? short(event.hash) : explorer("tx/"+event.hash,short(event.hash));
      return `<tr><td>${esc(name)}<small>${esc(event.source)} · ${number(event.block)}</small></td>
        <td>${esc(amount)}</td><td class="narrowHide"><span class="mono">${ref}</span></td></tr>`;
    }).join("");
    return panel("Activity", `<p class="note">${s.local ? "Local receipts are specific to this rehearsal." : "Public receipts open in Base Sepolia Blockscout."}
      Showing the latest ${s.recent.length} operational events. Deployment and token approvals are excluded.</p>
      <table class="history"><thead><tr><th>Event and block</th><th>Amount or action</th><th class="narrowHide">Receipt</th></tr></thead><tbody>${rows}</tbody></table>`);
  }
  function controls(s) {
    const checks = panel("Reconciliation checks", `<dl>${s.checks.map(({label,ok})=>row(label,
      `<strong class="${ok?"good":"bad"}">${ok?"Passed":"Review"}</strong>`,"check")).join("")}</dl>
      <p class="hint">These checks cover on-chain records. They cannot confirm custody, legal ownership or signer independence.</p>`);
    const origin = panel("Source record", `<dl>
      ${row("Chain",s.local ? "Local Anvil · 31337" : "Base Sepolia · 84532")}
      ${row("Cash asset","Test USDC · 6 decimals")}
      ${row("Source block", number(s.deploymentBlock))}
      ${row("Observed block", number(s.height))}
      ${row("USDC transfers",number(s.book.cashTransfers))}
      ${row("Governance delay", Number(s.delay)/3600+" hours")}
      ${row("Scheduled operations",number(s.book.scheduled))}
      ${row("Confirmation grace",Number(s.grace)/86400+" days")}
      ${row("Pauses",esc(s.pauses.join(", ")) || "None")}
      ${row("Sanctions oracle",s.screening ? "Configured" : "Off for this test")}
      </dl><p class="hint">Pool address</p><div class="address">${s.local ? esc(s.pool) : explorer("address/"+s.pool,s.pool)}</div>
      <p class="hint">Block hash</p><div class="address">${esc(s.hash)}</div>`);
    return grid(checks,origin+note(s));
  }

  const steps = [
    ["swap","Acquire test USDC"],
    ["adminGas","Fund administrator gas"],
    ["subscriberGas","Fund subscriber gas"],
    ["eligibility","Set test eligibility"],
    ["approve","Approve exact amount"],
    ["subscribe","Subscribe to escrow"],
  ];
  function historyList(items,r) {
    return `<ol class="receiptTrail">${items.map(([id,label],i)=>{
      const item=r.transactions[id];
      return `<li><span class="mono">${String(i+1).padStart(2,"0")}</span>
        <div>${label}<small>Block ${number(item.block)}</small></div>
        <span class="mono">${explorer("tx/"+item.hash,short(item.hash))}</span></li>`;
    }).join("")}</ol>`;
  }

  const setupSteps = [
    ["subscriber02Gas","Flyer subscriber gas"], ["subscriber03Gas","Glider subscriber gas"],
    ["operatorGas","Operator gas"], ["authoriserGas","Authoriser gas"],
    ["administratorGas","Administrator gas"], ["testEligibility","Enable both subscribers"],
  ];

const executionSteps = [
    ["bridge","Receive test USDC on Base"], ["split","Fund Glider wallet"],
    ["approveGlider","Approve Glider amount"], ["glider","Subscribe Glider"],
    ["approveFlyer","Approve Flyer amount"], ["flyer","Subscribe Flyer and lock"],
    ["issue","Issue all three classes"], ["propose","Propose release"],
    ["approve","Approve release"], ["release","Release test USDC"], ["confirm","Confirm settlement"],
  ];
  let preparation = false;
  function settled(s) {
    const r = s.execution;
    const history = preparation ? s.setup : r;
    const status = { included:"Included", safe:"Safe", finalized:"Finalized" }[history.finality];
    const badge = `<span class="mono good">✓ ${esc(status)}</span>`;
    const block = r.transactions.confirm.block;
    const confirmation = panel("Settlement confirmed",`
      <div class="receiptSum">${money(r.released)} <small>test USDC released</small></div>
      <p class="note">${explorer("block/"+block,"Block "+number(block))} · ${time(Date.parse(r.transactions.confirm.timestamp)/1000,true)}</p>
      <dl>${row("Recipient",explorer("address/"+r.recipient,short(r.recipient)))}
          ${row("Escrow after release",money(r.escrowAtConfirmation)+" USDC")}
          ${row("Value date",time(r.valueDate,true))}
          ${row("Maturity",time(r.maturity,true))}
      </dl>`,`<span class="mono">PROPOSAL ${number(r.proposal)} · ${number((BigInt(r.maturity)-BigInt(r.valueDate))/86400n)} DAYS</span>`);
    const allocations = panel("Issued positions",`<table class="holders">
      <thead><tr><th>Class</th><th>Subscriber</th><th>Test USDC</th><th>Units issued</th></tr></thead>
      <tbody>${s.setup.holders.map((h,i)=>`<tr>
        <td>${explorer("address/"+s.info.tokens[i],labels[i])}</td>
        <td data-field="Subscriber">${explorer("address/"+h.address,short(h.address))}</td>
        <td data-field="Test USDC">${money(h.accepted)}</td>
        <td data-field="Units issued">${money(r.issued[i])}</td>
      </tr>`).join("")}</tbody></table>
      <p class="hint">The first subscriber deposited ${money(r.issued[0])} test USDC. Circle CCTP delivered the remaining ${money(r.bridge.amount)} from Stellar testnet. All three USDC allowances were zero at confirmation.</p>`);
    const payment = panel("Repayment schedule",`<dl>
        ${row("Principal",money(r.owedAtConfirmation[1]))}
        ${row("Floor and additional returns",money(total(r.owedAtConfirmation.slice(2))))}
        ${row("Total at confirmation",money(total(r.owedAtConfirmation)),"total")}
        ${row("Repayment deposits to date",money(s.book.deposited))}
        ${row("Paid to holders",money(s.book.paid))}
      </dl><p class="hint">The release paid the settlement recipient. The Ledger tab tracks subsequent deposits and holder payments.</p>`,unit);
    const trail = panel(preparation ? "Setup receipts" : "Settlement receipts",
      historyList(preparation ? setupSteps : executionSteps,history)+`
        <p class="hint">Base and PublicNode verified ${preparation ? "all six" : "all eleven"} receipts. Network fees totaled ${esc(history.feeETH)} test ETH.</p>
        <button type="button" id="toggleReceipts">${preparation ? "← Back to settlement receipts" : "View six setup receipts →"}</button>`,badge);
    const replay = settlementSteps.length ? '<button type="button" class="openReplay" id="replayIssue">Rehearse issuance locally →</button>' : "";
    return grid(confirmation+allocations+payment,trail+replay);
  }

  function setup(s) {
    if (s.execution) return settled(s);
    const r = s.setup;
    const gap = r.needed == null ? null : BigInt(r.needed);
    const amount = gap == null ? "" : `<div class="receiptSum">${money(gap)} <small>test USDC needed</small></div>`;
    const details = gap == null
      ? `<p class="hint">Check the latest pool record before taking any action. The funding estimate is unavailable.</p>`
      : gap === 0n ? `<p class="hint">Check the wallet balances and subscription amounts before approval.</p>`
      : `<div class="fundingAddress"><div class="eyebrow">Test subscriber · Base Sepolia only</div>
        <div class="address">${explorer("address/"+r.fundingWallet,r.fundingWallet)}</div>
        <p class="hint">Use ${explorer("address/"+r.asset,"Circle test USDC")} only. Recheck the balance before funding.
        Sending USDC directly to the pool does not create a subscription.</p></div>`;
    const need = panel("Funding status",`
      ${amount}<p class="note">${esc(r.status)}</p>
      <dl>${row("Pool target",money(s.info.cap))}
      ${row("Accepted by the pool",money(s.info.totalAccepted))}
      ${row("In escrow",money(s.cash.escrow))}
      ${row("Subscription close",time(s.info.deadline))}</dl>${details}`,unit);
    const allocation = panel("Subscriber balances",`<table class="holders">
      <thead><tr><th>Plan</th><th>In wallet</th><th>Accepted</th><th>Target</th></tr></thead>
      <tbody>${r.holders.map((h,i)=>`<tr><td>${explorer("address/"+h.address,labels[i])}</td><td data-field="In wallet">${money(h.cash)}</td><td data-field="Accepted">${money(h.accepted)}</td><td data-field="Target">${money(r.expected[i])}</td></tr>`).join("")}</tbody>
    </table><p class="hint">The target column shows the plan for each class. Only accepted subscriptions count toward the pool target.</p>`,unit);
    const final = { included:"Included",safe:"Safe",finalized:"Finalized" }[r.finality];
    const badge = `<span class="mono good">✓ ${esc(final)}</span>`;
    const trail = panel("Setup transactions",historyList(setupSteps,r)+`<p class="hint">Each wallet received ${esc(r.gasEach)} test ETH.
      Total fees were ${esc(r.feeETH)} test ETH. Base and PublicNode agreed on all six receipts.</p>`,badge);
    const stage = panel("Issuance and settlement",`<dl>
      ${row("Tokens issued",money(s.info.totalMinted))}
      ${row("USDC released",money(s.info.released))}
      ${row("Settlement recipient",explorer("address/"+r.recipient,short(r.recipient)))}
      ${row("Confirmed",BigInt(s.info.maturity)===0n ? "No" : "Yes")}
      </dl><p class="hint">${BigInt(s.info.maturity)===0n ? "Full subscription enables issuance. Settlement requires a separate proposal, approval, release and confirmation." : "Maturity falls on "+ time(s.info.maturity)+"."}</p>`);
    const drill = settlementSteps.length ? '<button type="button" class="openReplay" id="replayIssue">Rehearse issuance locally →</button>' : "";
    return grid(need+allocation,trail+stage+drill);
  }

  function receipt(s) {
    const r = s.receipt;
    const tx = r.transactions.subscribe;
    const asTime = iso => time(Date.parse(iso)/1000,true);
    const state = { included:"Included", safe:"Safe", finalized:"Finalized" }[r.finality];
    const name = r.finality === "finalized" ? "Finalized on Base Sepolia" : r.finality === "safe"
      ? "Safe on Base Sepolia · Awaiting finality" : "Included on Base Sepolia · Awaiting confirmation";
    const badge = `<span class="mono good">✓ ${esc(state)}</span>`;
    const ref = (a,label) => explorer("address/"+a,label || short(a));
    const order = panel("Subscription receipt", `
      <div class="receiptSum">${money(r.amount)} <small>test USDC</small></div>
      <p class="note">Accepted in full · ${asTime(tx.timestamp)}</p>
      <dl>
        ${row("Subscription block",explorer("block/"+tx.block,number(tx.block)))}
        ${row("Test subscriber",ref(r.subscriber))}
        ${row("Pool",ref(r.pool,"SkyWeb · Cohort 1"))}
        ${row("Class at acceptance",esc(r.classAtSubscription))}
        ${row("Cash asset",ref(r.asset,"Circle test USDC"))}
      </dl>
      <p class="hint">${esc(name)}. All six receipts and the balances at subscription matched across Base and PublicNode. Checked ${asTime(r.checkedAt)}.</p>`,badge);
    const after = panel("At acceptance",`<dl>
        ${row("Held in escrow",money(r.atReceipt.escrow)+" USDC","total")}
        ${row("Released",money(r.atReceipt.released)+" USDC")}
        ${row("Unused approval",money(r.atReceipt.allowance)+" USDC")}
        ${row("Subscriber balance",money(r.atReceipt.subscriberCash)+" USDC")}
        ${row("Pool tokens minted",number(r.atReceipt.minted))}
      </dl>
      <p class="hint">${BigInt(s.info.totalAccepted)===BigInt(s.info.cap) ? "The pool subsequently reached its target on "+time(s.info.lockedInAt,true)+". These balances show only the first deposit." : "Issuance requires the full "+money(s.info.cap)+" test USDC target. If the pool misses its target, the subscriber can claim a refund at the deadline."}</p>`);
    const trail = panel("Transaction history", historyList(steps,r)+
      '<p class="hint">Each link opens the public receipt in Base Sepolia Blockscout.</p>');
    const cost = panel("Test ETH used",`<dl>
      ${row("USDC swap",esc(r.spentETH))}
      ${row("Network fees",esc(r.feeETH))}
      </dl><p class="hint">The swap used faucet ETH on Base Sepolia. The fees cover all six transactions, including the two gas transfers.</p>`);
    return grid(order+after,trail+cost);
  }
  function exportRows(label, height, rows) {
    const url = URL.createObjectURL(new Blob([rows.map(r=>r.join(",")).join("\r\n")+"\r\n"],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");
    a.href=url;a.download="webwing-"+label+"-"+height+".csv";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  }

  const views = { setup, receipt, summary, cash:ledger, events:activity, checks:controls };
  function render() {
    const s = current();
    const showReceipt = !local && !!s.receipt;
    const showSetup = !local && !!s.setup;
    if (view !== "setup" || !showSetup) preparation = false;
    el("views").querySelector("[data-view=setup]").textContent = s.execution ? "Settlement" : "Funding";
    el("views").querySelector("[data-view=setup]").hidden = !showSetup;
    el("views").querySelector("[data-view=receipt]").hidden = !showReceipt;
    el("views").classList.toggle("hasReceipt",showReceipt || showSetup);
    el("views").classList.toggle("bothRecords",showReceipt && showSetup);
    if ((!showReceipt && view === "receipt") || (!showSetup && view === "setup")) view = "summary";
    const scope = session ? "Local wallet lab · Synthetic test USDC" : local ? "Local rehearsal · Synthetic test USDC" : "Base Sepolia · Testnet snapshot";
    el("scope").textContent = scope;
    el("stage").textContent = s.stage;
    el("timestamp").textContent = (local ? "Simulated " : "As of ") + time(s.timestamp,true);
    el("drill").hidden = !local || !!session;
    el("refresh").hidden = (local && !session) || !server;
    el("error").hidden = (local && !session) || !refreshError;
    el("error").textContent = refreshError;
    document.querySelectorAll("[data-source]").forEach(b => {
      b.setAttribute("aria-pressed",String(b.dataset.source === (local ? "local" : "base")));
      b.hidden = b.dataset.source === "base" ? !live : !rehearsals.length;
    });
    document.querySelector(".modes").hidden = !!session;
    document.querySelectorAll("[data-view]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.view===view)));
    if (local && !session) {
      const i = branch().indexOf(s.id);
      el("step").textContent = (i+1) + " of " + branch().length;
      el("back").disabled = i === 0;
      el("next").disabled = i === branch().length-1;
    }
    const ref = local ? "Local block " + number(s.height) : explorer("block/"+s.height,"Block "+number(s.height));
    const tone = s.alerts.some(a=>a.severity==="urgent")?"urgent":s.alerts.length?"warning":"";
    const flag = s.alerts.length ? s.alerts.length + (s.alerts.length===1?" alert":" alerts") : s.checks.length+" checks passed";
    el("context").innerHTML = `<span class="mono">${ref} · ${local ? "LOCAL DATA" : "CHAIN 84532"}</span>
      <button type="button" class="${tone}" id="jump">${tone ? "!" : "✓"} ${flag} →</button>`;
    el("jump").onclick = () => el("views").querySelector('[data-view="checks"]').click();
    el("alerts").innerHTML = s.alerts.map(a=>`<p class="${a.severity==="urgent" ? "urgent":""}">${esc(a.message)}</p>`).join("");
    el("view").innerHTML = views[view](s);
    const toggle = el("toggleReceipts");
    if (toggle) toggle.onclick = () => {
      preparation = !preparation;
      render();
      const first = el("view").querySelector(".receiptTrail a");
      first.focus();
      first.scrollIntoView({ block:"center" });
    };
    const start = el("replayIssue");
    if (start) start.onclick=()=>{
      el("path").selectedIndex=0;
      fill();
      local=true;
      view="summary";
      render();
      el("scenario").focus();
      el("drill").scrollIntoView({block:"start"});
    };
    el("feedback").textContent = scope + ". " + (s.title || s.stage) + ". " + flag;
  }

  function fill(selected) {
    const options = branch().map((id,i)=>new Option((i+1)+" · "+byId.get(id).title,id));
    el("scenario").replaceChildren(...options);
    el("scenario").value = selected || branch()[0];
  }
  if (byId.size) {
    for (const label of Object.keys(paths)) el("path").append(new Option(label,label));
    fill(settlementSteps[0] || "instalment");
  }
  document.querySelectorAll("[data-source]").forEach(b=>b.onclick=()=>{
    const previous = local;
    local = b.dataset.source==="local";
    if (previous && !local && live?.setup) view="setup";
    render();
  });
  document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{view=b.dataset.view;render()});
  el("path").onchange=()=>{fill();render()};
  el("scenario").onchange=render;
  for (const [button,step] of [["back",-1],["next",1]]) {
    el(button).onclick=()=>{el("scenario").selectedIndex+=step; render()};
  }
  el("download").onclick=()=>{
    const s = current();
    if (view === "setup" && s.execution && !preparation) {
      const rows = [["chain_id","step","block","time_utc","transaction","fee_wei","finality"]];
      for (const [key,label] of executionSteps) {
        const t = s.execution.transactions[key];
        rows.push([s.chainId,label,t.block,t.timestamp,t.hash,t.feeWei,s.execution.finality]);
      }
      return exportRows("settlement",s.execution.transactions.confirm.block,rows);
    }
    if (view === "setup") {
      const rows = [["chain_id","step","block","time_utc","transaction","fee_wei","gas_funding_wei","finality"]];
      const r = s.setup;
      for (const [id,label] of setupSteps) {
        const t = r.transactions[id];
        rows.push([r.chainId,label,t.block,t.timestamp,t.hash,t.feeWei,id==="testEligibility"?"0":r.gasPerWalletWei,r.finality]);
      }
      return exportRows("settlement-setup",r.transactions.testEligibility.block,rows);
    }
    if (view === "receipt") {
      const r = s.receipt;
      const rows = [["chain_id","step","block","time_utc","transaction","fee_wei","test_usdc_received","test_usdc_approved","test_usdc_subscribed","finality"]];
      const units = money(r.amount).replaceAll(",","");
      for (const [step,title] of steps) {
        const v = r.transactions[step];
        rows.push([r.chainId,title,v.block,v.timestamp,v.hash,v.feeWei,step==="swap"?units:"",step==="approve"?units:"",step==="subscribe"?units:"",r.finality]);
      }
      return exportRows("first-subscription",r.transactions.subscribe.block,rows);
    }
    const label = session ? "wallet-lab" : local ? s.id : "base-sepolia";
    const rows = [["scenario","chain_id","block","time_utc","item","test_usdc"]];
    function line(name, v) {
      rows.push([label,s.chainId,s.height,new Date(Number(s.timestamp)*1000).toISOString(),name,money(v).replaceAll(",","").replace("−","-")]);
    }
    lines.forEach(([title,key,sign])=>line(title,BigInt(s.book[key])*BigInt(sign)));
    if (s.settlement) {
      line("Glider wallet",s.settlement.gliderCash);
      line("Flyer wallet",s.settlement.flyerCash);
      line("Glider approval",s.settlement.gliderApproval);
      line("Flyer approval",s.settlement.flyerApproval);
      line("Settlement recipient",s.settlement.recipient);
    }
    line("Net cash",s.cash.expected);
    line("Pool balance",s.cash.usdc);
    line("Difference",s.cash.difference);
    tranches.forEach((t,i)=>{line(t+" owed",s.info.owed[i]);line(t+" funded",s.info.funded[i])});
    exportRows(label,s.height,rows);
  };
  el("refresh").onclick=async()=>{
    const b = el("refresh");
    b.disabled=true;b.textContent="Checking…";
    try {
      const response=await fetch(session ? "/__replay/report" : "/snapshot",{cache:"no-store",redirect:"error"});
      if (!response.ok) throw Error();
      const data=await response.json();
      if (!data.checks?.length || data.pool!==current().pool) throw Error();
      if (!session && live?.receipt && live.receipt.transactions.subscribe.hash!==data.receipt?.transactions.subscribe.hash) throw Error();
      if (!session && live?.execution &&
        live.execution.transactions.confirm.hash!==data.execution?.transactions?.confirm?.hash) throw Error();
      if (!session && live?.setup && (live.setup.fundingWallet!==data.setup?.fundingWallet ||
        live.setup.transactions.testEligibility.hash!==data.setup?.transactions?.testEligibility?.hash)) throw Error();
      if (session) {
        // A reset intentionally rewinds this local chain.
        if (data.chainId!==31337 || !data.local) throw Error();
        session=data;
      } else {
        if (data.chainId!==84532 || data.local || Number(data.height)<Number(live.height)) throw Error();
        live=data;
      }
      refreshError="";
    } catch {
      refreshError="Refresh failed. The previous snapshot is still shown. Check its time before using the figures.";
    } finally { b.disabled=false;b.textContent="↻ Refresh";render() }
  };
  render();
})();
