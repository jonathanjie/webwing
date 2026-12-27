import test from "node:test";
import assert from "node:assert/strict";
import { aggregate, cashMatches, deadlines, reconcile } from "../../scripts/testnet/ledger.mjs";
import { history, snapshot } from "../../scripts/testnet/read.mjs";

const terms = { settlementRecipient: "recipient", reconciliationAddress: "reconciliation" };
const info = {
  stage: 2, deadline: 150000n, latestSettlementTime: 280000n, cap: 100n,
  totalAccepted: 100n, totalMinted: 100n, released: 0n, supply: [60n,40n,0n],
  owed: [0n,0n,0n,0n], funded: [0n,0n,0n,0n], surplus: 0n,
};
const state = {
  info, supply: info.supply, usdc: 100n, timestamp: 120000n, pauses: [], grace: 2592000n,
  book: aggregate([
    { name: "Subscribed", args: { amount: 100n } },
    { name: "TokensMinted", args: { cls: 0, amount: 60n } },
    { name: "TokensMinted", args: { cls: 1, amount: 40n } },
  ], terms),
};
const issues = values => reconcile({ ...state, ...values }).alerts.map(item => item.id);

test("a cash variance of either sign cannot be counted as escrow or holder funding", () => {
  assert.deepEqual(issues({}), []);
  for (const diff of [1n,-1n]) {
    const r = reconcile({ ...state, usdc: 100n + diff });
    assert.equal(r.status, "Review now");
    assert.equal(r.cash.difference, diff);
    assert.equal(r.cash.escrow, 100n);
    assert.equal(r.cash.reserve, 0n);
    assert.equal(r.cash.surplus, 0n);
  }
});

test("an accurate grand total does not mask a different class balance", () => {
  const r = reconcile({ ...state, supply: [59n,41n,0n] });
  assert.deepEqual(r.checks.filter(x => !x.ok).map(x => x.label), ["Class token supplies"]);
});

test("unissued balances, pauses, queued actions and control exceptions remain visible together", () => {
  const r = reconcile({ ...state, pauses: ["Transfers"], controls: [{ label: "Configuration", ok: false }],
    book: { ...state.book, scheduled: 1, minted:[60n,0n,0n] }, supply: [60n,0n,0n],
    info: { ...info, supply: [60n,0n,0n], totalMinted: 60n } });
  assert.equal(r.unissued, 40n);
  assert.equal(r.status, "Review now");
  assert.deepEqual(r.alerts.map(a => a.id), ["issuance","governance-queued","paused-transfers","check-1"]);
});

test("separate timing alerts at release cutoff, confirmation grace and maturity", () => {
  const last = info.latestSettlementTime, end = last + state.grace;
  assert.deepEqual(issues({ timestamp:last-86401n }), []);
  assert.deepEqual(issues({ timestamp:last-86400n }), ["release-due"]);
  const all = { ...info, released: 100n };
  const alerts = (row, time) => deadlines(row, time, state.grace).alerts.map(a=>a.id);
  assert.deepEqual(alerts(all, last-1n), ["confirmation-due"]);
  assert.deepEqual(alerts(all, last), ["confirmation-late"]);
  assert.deepEqual(alerts(all, end-86400n), ["confirmation-late","grace-ending"]);
  assert.deepEqual(alerts(all, end), ["confirmation-late","grace-ending"]);
  assert.deepEqual(alerts({ ...all, stage:3, owed:[0n,100n,0n,0n] }, end+1n), ["settlement-failed"]);
  assert.deepEqual(alerts({ ...all, stage:4, maturity:end }, end-1n), ["maturity-due"]);
});

test("confirm each release and surplus destination against the deployment record", () => {
  const events = [
    { name:"ReleaseProposed", args:{ id:1n, amount:100n } },
    { name:"ReleaseApproved", args:{ id:1n } },
    { name:"ReleaseExecuted", args:{ id:1n, amount:100n, recipient:terms.settlementRecipient } },
    { name:"SurplusSwept", args:{ to:terms.reconciliationAddress, amount:1n } },
  ];
  assert.equal(aggregate(events,terms).destinationMatches,true);
  assert.equal(aggregate(events.slice(2),terms).destinationMatches,false);
  assert.equal(aggregate(events,{ ...terms, settlementRecipient:"different" }).destinationMatches,false);
  assert.equal(aggregate(events,{ ...terms, reconciliationAddress:"different" }).destinationMatches,false);
});

test("cash matches each transaction, recipient, direction, amount and transfer count", () => {
  const cash = (hash, to, value) => ({ hash, args: { from:"pool", to, value } });
  const claim = (hash, holder, amount) => ({ name:"Claimed", hash, args:{ holder, amount } });
  const events = [claim("a","Alice",10n),claim("a","Alice",10n),claim("b","Bob",20n)];
  const a = cash("a","alice",10n), b = cash("b","bob",20n);
  const matches = transfers => cashMatches(events, transfers, "pool");
  assert(matches([a,b,a]));
  assert(matches([a,b,a,cash("z","other",0n)]));
  assert(!matches([a,b]));
  assert(!matches([a,b,a,a]));
  assert(!matches([a,a,cash("b","alice",20n)]));
  assert(!matches([a,a,cash("a","bob",20n)]));
  assert(!matches([cash("a","alice",9n),cash("a","alice",11n),b]));
  assert(!matches([a,a,{hash:"b",args:{from:"bob",to:"pool",value:20n}}]));
});

test("read boundaries cover every block once and reject incomplete or wrong-chain responses", async () => {
  const intervals = [];
  const client = { getLogs: async ({fromBlock,toBlock,event})=>{ if (!event) intervals.push([fromBlock,toBlock]);return []; } };
  await history(client, 11n, 32n, 10n);
  assert.deepEqual(intervals, [[11n,20n],[21n,30n],[31n,32n]]);
  await assert.rejects(history({getLogs:async()=>[{removed:true}]}, 11n, 11n),/inconsistent/);
  await assert.rejects(snapshot({client:{getChainId:async()=>1},block:{number:1n,hash:"a"}}),/Unexpected chain/);
});

test("event refresh verifies the anchor, retries incomplete pages and discards changed history", async () => {
  const { historyReader } = await import("../../scripts/testnet/read.mjs");
  const { default: record } = await import("../../deployments/testnet/84532.json", { with:{ type:"json" } });
  const { encodeEventTopics, parseAbi, zeroAddress, zeroHash } = await import("viem");
  const abi = parseAbi(["event RoleGranted(bytes32 indexed role,address indexed account,address indexed sender)"]);
  const topics = encodeEventTopics({abi,eventName:"RoleGranted",args:{role:zeroHash,account:zeroAddress,sender:zeroAddress}});
  const setup = ["CohortTimelock","EligibilityRegistry","CohortPool"].map(name=>{
    const c = record.contracts[name];
    return {address:c.address, blockNumber:BigInt(c.block), logIndex:0, blockHash:"confirmed", transactionHash:c.transaction, topics, data:"0x"};
  });
  const start = setup[0].blockNumber;
  const end = BigInt(record.poolBlock);
  const read = historyReader(), queries = [];
  let revision=0;
  const block = number=>({number,hash:"revision-"+revision+"-"+number});
  const peer = truncate=>({range:40000n,client:{
    getBlock:async ({blockNumber})=>block(blockNumber),
    getLogs:async ({fromBlock,toBlock,event})=>{
      if (event) return [];
      queries.push([fromBlock,toBlock]);
      return setup.filter(x=>x.blockNumber>=fromBlock && x.blockNumber<=toBlock).slice(truncate?1:0);
    },
  }});
  await assert.rejects(read([peer(true)],block(end)),/withheld/);
  await read([peer(true),peer(false)],block(end));
  assert.deepEqual(queries,Array(3).fill([start,end]));
  await read([peer(false)],block(end+12n));
  assert.deepEqual(queries.at(-1),[end+1n,end+12n]);
  revision++;
  await read([peer(false)],block(end+18n));
  assert.deepEqual(queries.at(-1),[start,end+18n]);
});
