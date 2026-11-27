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
export const network = import.meta.env.VITE_WEBWING_NETWORK || "demo";
export const isLive = network !== "demo";
export const chainId = network === "devnet" ? 31337 : Number(network);
export const deployment = files[`../../../../deployments/${chainId}.json`];
export const rpcUrl = chainId === 31337 ? "http://127.0.0.1:8545" : import.meta.env.VITE_WEBWING_RPC_URL;
export const chain = deployment && rpcUrl ? defineChain({
  id: chainId, name: deployment.network, nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
}) : undefined;
