import { defineChain, type Address } from "viem";
import type { ClassName } from "../data";

export interface Deployment {
  chainId: number;
  network: string;
  blockNumber: number;
  usdt: Address;
  registry: Address;
  pool: Address;
  timelock: Address;
  tokens: Record<ClassName, Address>;
  roles: Record<string, Address>;
  eligible: Address[];
}

const files = import.meta.glob<Deployment>("../../../../deployments/*.json", { eager: true, import: "default" });
// The isolated USDC rehearsal supplies its manifest in memory. A normal build has no such define.
declare const __WEBWING_LOCAL_REPLICA__: Deployment | undefined;
const replica = import.meta.env.DEV && typeof __WEBWING_LOCAL_REPLICA__ !== "undefined" ? __WEBWING_LOCAL_REPLICA__ : undefined;
export const isReplica = !!replica;
if (replica && (replica.chainId !== 31337 || location.hostname !== "127.0.0.1")) throw new Error("Local rehearsal only");
export const assetSymbol = isReplica ? "USDC" : "USDT";
export const network = isReplica ? "devnet" : import.meta.env.VITE_WEBWING_NETWORK || "demo";
export const isLive = network !== "demo";
export const chainId = network === "devnet" ? 31337 : Number(network);
export const deployment = replica ?? files[`../../../../deployments/${chainId}.json`];
export const rpcUrl = isReplica ? location.origin + "/__replay/chain" : chainId === 31337 ? "http://127.0.0.1:8545" : import.meta.env.VITE_WEBWING_RPC_URL;
export const chain = deployment && rpcUrl ? defineChain({
  id: chainId, name: deployment.network, nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
}) : undefined;
