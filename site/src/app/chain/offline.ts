// A static release has no provider, client, RPC address, ABI or signing UI.
export const isLive = false;
export const network = "demo";
export const deployment = undefined;
export const chainSource = undefined;

function offline(): never {
  throw new Error("Network access is unavailable in this simulation.");
}
export { offline as liveSnapshot, offline as money, offline as mountLivePool, offline as mountLivePortfolio };
