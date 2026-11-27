import { createPublicClient, createWalletClient, custom, http, isAddress, parseUnits, zeroAddress, parseAbiItem, decodeErrorResult, isHex, BaseError, ContractFunctionRevertedError, type Address, type EIP1193Provider, type Hash } from "viem";
import { cohortPoolAbi, poolTokenAbi, eligibilityRegistryAbi, usdtAbi } from "./abi";
import { chain, deployment, rpcUrl } from "./config";
import type { ClassName } from "../data";


const classes = ["Kite", "Glider", "Flyer"] as const;
const client = chain && createPublicClient({ chain, transport: http(rpcUrl) });
const readPool = () => client!.readContract({ address: deployment.pool, abi: cohortPoolAbi, functionName: "poolInfo" });
const readHolder = (address: Address) => client!.readContract({ address: deployment.pool, abi: cohortPoolAbi, functionName: "holderInfo", args: [address] });
let pool: Awaited<ReturnType<typeof readPool>> | undefined;
let holder: Awaited<ReturnType<typeof readHolder>> | undefined;
let balance = 0n;
let timestamp = 0n;
export type LiveActivity = { at: bigint; text: string; amount: bigint; unit: string; tx: Hash; debit: boolean };
let activity: LiveActivity[] = [];
async function readActivity(wallet: Address, fromBlock: bigint, toBlock: bigint): Promise<LiveActivity[]> {
  if (!client) return [];
  const result: (LiveActivity & { block: bigint; index: number })[] = [];
  const events = [
    parseAbiItem("event Subscribed(address indexed holder, uint256 amount, uint256 holderTotal, uint256 poolTotal)"),
    parseAbiItem("event Refunded(address indexed holder, uint256 amount)"),
    parseAbiItem("event TokensMinted(address indexed holder, uint8 indexed cls, uint256 amount)"),
    parseAbiItem("event Claimed(address indexed holder, uint256 amount, uint256 tokensBurned)"),
  ] as const;
  const dates = new Map<bigint, bigint>();
  async function at(block: bigint) {
    if (!dates.has(block)) dates.set(block, (await client!.getBlock({ blockNumber: block })).timestamp);
    return dates.get(block)!;
  }
  for (const event of events) {
    const logs = await client.getLogs({ address: deployment.pool, event, args: { holder: wallet }, fromBlock, toBlock, strict: true });
    for (const log of logs) {
      const mint = log.eventName === "TokensMinted";
      result.push({ at: await at(log.blockNumber), block: log.blockNumber, index: log.logIndex, text: ({ Subscribed: "Subscribed to escrow", Refunded: "Refund from escrow", TokensMinted: "Pool tokens minted", Claimed: "Payment claimed" })[log.eventName], amount: log.args.amount, unit: mint && "cls" in log.args ? classes[log.args.cls] : "USDT", tx: log.transactionHash, debit: log.eventName === "Subscribed" });
    }
  }
  const event = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
  for (const cls of classes) {
    const [sent, received] = await Promise.all([client.getLogs({ address: deployment.tokens[cls], event, args: { from: wallet }, fromBlock, toBlock, strict: true }), client.getLogs({ address: deployment.tokens[cls], event, args: { to: wallet }, fromBlock, toBlock, strict: true })]);
    for (const log of [...sent, ...received]) {
      if (log.args.from === zeroAddress || log.args.to === zeroAddress) continue;
      if (result.some(item => item.tx === log.transactionHash && item.index === log.logIndex)) continue;
      const debit = log.args.from.toLowerCase() === wallet.toLowerCase();
      result.push({ at: await at(log.blockNumber), block: log.blockNumber, index: log.logIndex, text: debit ? "Tokens sent" : "Tokens received", amount: log.args.value, unit: cls, tx: log.transactionHash, debit });
    }
  }
  return result.sort((a,b) => a.block === b.block ? b.index - a.index : a.block > b.block ? -1 : 1);
}
let address: Address | undefined;
let provider: EIP1193Provider | undefined;
let busy = false;
let pending = "";
let actionError = "";
let error = chain ? "" : "No deployment for this network";
let hash: Hash | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(fn => fn());
const providers = new Map<EIP1193Provider, string>();
let choosingWallet = false;
// Calls to a token can revert inside the pool hook or registry, and pool calls
// can revert inside USDT. Decode with all known errors, not just the target ABI.
const errorAbi = [
  ...[...cohortPoolAbi, ...poolTokenAbi, ...eligibilityRegistryAbi, ...usdtAbi].filter(item => item.type === "error"),
  parseAbiItem("error Blocked(address wallet)"),
  parseAbiItem("error InsufficientBalance()"),
  parseAbiItem("error InsufficientAllowance()"),
  parseAbiItem("error ApproveFromNonZero()"),
];
const messages: Record<string, string> = {
  Blocked: "USDT transfers are blocked for this wallet.", InsufficientBalance: "The USDT balance is too low.", InsufficientAllowance: "The USDT allowance is too low.", ApproveFromNonZero: "Reset the USDT allowance to zero first.",
  InvalidConfig: "The pool configuration is invalid.", RolesNotSeparated: "The required roles must be separate.", WrongStage: "This action is not available at this stage.", ActionPaused: "This action is paused.", NotEligible: "This wallet is not eligible.", BelowMinimum: "The amount is below the minimum.", CapExceeded: "The amount exceeds the room left.", ZeroAmount: "Enter an amount above zero.", NothingToRefund: "There is nothing to refund.", NothingToClaim: "There is nothing to claim.", TransferAmountMismatch: "The received amount does not match.", NotAllMinted: "Not all tokens are minted.", InvalidDates: "The dates are invalid.", ReleaseNotApproved: "The release is not approved.", ReleaseAlreadyExecuted: "The release was already executed.", ReleaseExceedsEscrow: "The release exceeds escrow.", NotFullyReleased: "The escrow is not fully released.", RecoveryCostsExceeded: "Recovery costs exceed the limit.", NoPendingRecoveryCosts: "No recovery costs await approval.", OnlyPoolToken: "Only the pool token can do this.", InvalidRecipient: "The recipient is invalid.", WalletFrozen: "This wallet is frozen.", PauseCooldown: "The pause waiting period has not ended.", PauseLimitReached: "The pause limit has been reached.", RecoveryNotFound: "The recovery was not found.", RecoveryNotReady: "The recovery is not ready.", RecoveryExpired: "The recovery has expired.", RecoveryTargetNotEmpty: "The new wallet already has a position.", InvalidSignature: "The signature is invalid.", SignatureExpired: "The signature has expired.", NothingToSweep: "There is no surplus to sweep.",
};
function explain(cause: unknown) {
  if (cause instanceof BaseError) {
    const revert = cause.walk(e => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError && revert.data) return messages[revert.data.errorName] ?? revert.shortMessage;
    // Raw eth_call and wallet RPC errors can carry revert bytes on a nested cause.
    let decoded: ReturnType<typeof decodeErrorResult> | undefined;
    cause.walk(e => {
      if (typeof e !== "object" || e === null) return false;
      const raw = e instanceof ContractFunctionRevertedError ? e.raw : "data" in e ? e.data : undefined;
      const data = typeof raw === "object" && raw !== null && "data" in raw ? raw.data : raw;
      if (typeof data !== "string" || !isHex(data) || data.length < 10) return false;
      try { decoded = decodeErrorResult({ abi: errorAbi, data }); return true; } catch { return false; }
    });
    if (decoded) return messages[decoded.errorName] ?? `The transaction was rejected (${decoded.errorName}).`;
    return cause.shortMessage;
  }
  return cause instanceof Error ? cause.message : "The wallet action failed.";
}
let logWallet: Address | undefined;
let scannedBlock = 0n;
let lastLogPoll = 0;
let scanning = false;
async function pollActivity(wallet: Address, head: bigint) {
  if (scanning || (logWallet === wallet && Date.now() - lastLogPoll < 15_000)) return;
  scanning = true;
  if (logWallet !== wallet) { logWallet = wallet; scannedBlock = BigInt(deployment.blockNumber) - 1n; activity = []; }
  lastLogPoll = Date.now();
  try {
    while (scannedBlock < head && address === wallet) {
      const end = scannedBlock + 5000n < head ? scannedBlock + 5000n : head;
      const items = await readActivity(wallet, scannedBlock + 1n, end);
      if (address !== wallet) break;
      activity = [...items, ...activity]; scannedBlock = end;
    }
  } catch (cause) { if (address === wallet) error = explain(cause); }
  finally { scanning = false; notify(); }
}
async function refresh() {
  if (!client) return;
  const wallet = address;
  try {
    const [nextPool, nextHolder, nextBalance, block] = await Promise.all([
      readPool(), wallet ? readHolder(wallet) : undefined,
      wallet ? client.readContract({ address: deployment.usdt, abi: usdtAbi, functionName: "balanceOf", args: [wallet] }) : 0n,
      client.getBlock(),
    ]);
    if (wallet !== address) return;
    pool = nextPool; holder = nextHolder; balance = nextBalance; timestamp = block.timestamp;
    error = "";
    if (wallet) void pollActivity(wallet, block.number);
  } catch (cause) { error = explain(cause); }
  notify();
}
export function liveStage() {
  switch (pool?.stage) {
    case 1: return "missed";
    case 2: return "locked";
    case 3: return "settlementFailed";
    case 4: return pool.valueDate > timestamp ? "locked" : "term";
    case 5: return pool.funded.every(value => value === 0n) ? "awaitingPayment" : "redemption";
    case 6: return "resolved";
    default: return "subscribing";
  }
}
async function ensureNetwork() {
  if (!provider || !chain) throw new Error("No deployment for this network");
  const expected = `0x${chain.id.toString(16)}`;
  if (await provider.request({ method: "eth_chainId" }) !== expected) await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: expected }] });
}
function start() {
  window.addEventListener("eip6963:announceProvider", event => { const { provider, info } = (event as CustomEvent<{ provider: EIP1193Provider; info: { name: string } }>).detail; providers.set(provider, info.name); notify(); });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  void refresh();
  window.setInterval(() => void refresh(), 4000);
}
async function action(label: string, work: () => Promise<void>) {
  if (pending) return;
  busy = true; pending = label; actionError = ""; error = ""; hash = undefined; notify();
  try { await work(); } catch (cause) { actionError = explain(cause); }
  finally { await refresh(); busy = false; pending = ""; notify(); }
}
async function connect(choice?: number) {
  if (choice === undefined && providers.size > 1) { choosingWallet = true; notify(); return; }
  choosingWallet = false;
  await action("Connect wallet", async () => {
    const next = Array.from(providers.keys())[choice ?? 0] ?? (window as Window & { ethereum?: EIP1193Provider }).ethereum;
    if (!next) throw new Error("No wallet found.");
    if (provider !== next) {
      provider = next;
      provider.on("accountsChanged", accounts => { if (provider !== next) return; logWallet = undefined; address = accounts[0]; holder = undefined; balance = 0n; activity = []; void refresh(); });
      provider.on("chainChanged", () => { void refresh(); });
    }
    const accounts = await provider.request({ method: "eth_requestAccounts" });
    if (address !== accounts[0]) { logWallet = undefined; activity = []; holder = undefined; balance = 0n; }
    address = accounts[0]; await ensureNetwork();
  });
}
async function send(label: string, target: Address, data: `0x${string}`) {
  await ensureNetwork();
  if (!address || !provider || !client) throw new Error("Connect a wallet first.");
  pending = label; hash = undefined; notify();
  const wallet = createWalletClient({ chain, transport: custom(provider), account: address });
  await client.call({ account: address, to: target, data });
  hash = await wallet.sendTransaction({ to: target, data }); notify();
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("The transaction failed.");
  lastLogPoll = 0; // the wallet's own transaction must show in Activity at once, not after the 15 s log throttle
  await refresh();
}
import { encodeFunctionData } from "viem";
const poolAction = (name: "refund" | "claimTokens" | "claim") => action(name, () => send(name, deployment.pool, encodeFunctionData({ abi: cohortPoolAbi, functionName: name })));
async function subscribe(amount: number | bigint, allowPartial = false) {
  await action("Subscribe", async () => {
    if (!address || !client || !holder?.eligible) throw new Error("Connect an eligible wallet first.");
    const units = typeof amount === "bigint" ? amount : parseUnits(String(amount), 6);
    const allowance = await client.readContract({ address: deployment.usdt, abi: usdtAbi, functionName: "allowance", args: [address, deployment.pool] });
    const approve = (value: bigint) => send(value === 0n ? "Reset allowance" : "Approve USDT", deployment.usdt, encodeFunctionData({ abi: usdtAbi, functionName: "approve", args: [deployment.pool, value] }));
    if (allowance < units) { if (allowance !== 0n) await approve(0n); await approve(units); }
    await send("Subscribe", deployment.pool, encodeFunctionData({ abi: cohortPoolAbi, functionName: "subscribe", args: [units, allowPartial] }));
  });
}
async function transfer(cls: ClassName, amount: number | bigint, to: string) {
  if (!isAddress(to) || to === zeroAddress) return "Enter a valid recipient address.";
  await action("Transfer", () => send("Transfer", deployment.tokens[cls], encodeFunctionData({ abi: poolTokenAbi, functionName: "transfer", args: [to, typeof amount === "bigint" ? amount : parseUnits(String(amount), 6)] })));
  return actionError || null;
}
export const liveSnapshot = () => ({ pool, holder, balance, address, pending, error: actionError || error, hash, timestamp, activity, stage: liveStage(), choosingWallet, wallets: Array.from(providers.values()) });
export const chainSource = {
  start, connect, subscribe, transfer, claimRefund: () => poolAction("refund"), claimTokens: () => poolAction("claimTokens"), claim: () => poolAction("claim"),
  onChange(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn); },
  isBusy: () => busy,
};
