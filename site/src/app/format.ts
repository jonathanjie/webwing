// Number, date and tag formatters shared by every view of the app.
import { HIDDEN_STATUSES, STATUS_LABEL, type Status } from "../copy";

export const usdt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
export const cents = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Token prices have four decimals: 1.0287. */
export const price = new Intl.NumberFormat("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

// "13 Dec 2026". Written out by hand: the browser's short British month for September is "Sept".
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const date = (value: Date) => `${value.getUTCDate()} ${MONTHS[value.getUTCMonth()]} ${value.getUTCFullYear()}`;

/** "15%". Rates in this app are whole percents. */
export const percent = (rate: number) => `${Math.round(rate * 100)}%`;

/** Keep the funding readout below 100% until the last subscription. */
export function fundingShare(raised: number, target: number) {
  const share = (raised / target * 100).toFixed(1);
  if (raised < target && share === "100.0") return "< 100%";
  return `${Number(share)}%`;
}

/** A status tag. Statuses the owner hid show nothing. */
export const tag = (status: Status) => (HIDDEN_STATUSES.has(status) ? "" : `<span class="status status-${status}">${STATUS_LABEL[status]}</span>`);

/** "0x7a3c…91c4": the start and end of an address or transaction hash. */
export const shortHex = (hex: string) => `${hex.slice(0, 6)}…${hex.slice(-4)}`;

/** Escape text a viewer typed before it goes into markup. */
export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
