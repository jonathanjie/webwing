import * as demo from "./chain/demo";
import { chainSource, isLive } from "./chain/runtime";

export type { Activity, ActivityKind, Transfer } from "./chain/demo";
export { isLive, liveSnapshot } from "./chain/runtime";

// Demo-only selectors remain numeric for the unchanged demo views. Live
// views consume liveSnapshot, whose monetary fields are all base-unit bigint.
export interface PoolSource {
  connect(): void | Promise<void>;
  onChange(listener: () => void): () => boolean;
  isBusy(): boolean;
  claim(): void | Promise<void>;
  claimRefund(): void | Promise<void>;
}
const source: PoolSource = isLive ? chainSource : demo;
if (isLive) chainSource.start();
export const { onChange, isBusy, connect, claim, claimRefund } = source;
export const { state, mintedClass, tokens, paymentDue, walletUsdt, inEscrow, poolRaised, setBusy, setStage, reset, subscribe, transfer } = demo;
export const claimTokens = () => isLive ? chainSource.claimTokens() : undefined;
