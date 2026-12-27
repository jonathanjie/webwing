// Shared building blocks for the app views. Every view builds its cards and rows from these, so the
// screens share one look. Styles: app.css (.stage-card, .position-figure, .preview, .card-next).
import { type Status } from "../../copy";
import { tag } from "../format";

export type Row = { label: string; value: string };

/** Key-value rows, like the Subscribe card preview. */
export const rows = (items: Row[]) => `<dl class="preview">${items.map((row) => `<div><dt>${row.label}</dt><dd>${row.value}</dd></div>`).join("")}</dl>`;

/** The one focal figure of a card: a tabular number and its unit. */
export const figure = (value: string, unit: string) => `<p class="position-figure"><span>${value}</span><small>${unit}</small></p>`;

/** A primary action. `data-action` names it; the view binds the click. */
export const actionButton = (action: string, text: string, disabled = false) =>
  `<button class="button button-primary submit" type="button" data-action="${action}"${disabled ? " disabled" : ""}>${text}</button>`;

/** A quiet secondary action. */
export const quietButton = (action: string, text: string) => `<button class="button button-quiet card-quiet" type="button" data-action="${action}">${text}</button>`;

/**
 * A stage card: a mono label, one focal figure, at most four rows, one action and one line on what comes next.
 * `withAction` cards use the framed Subscribe style; cards with no action use the quiet position style.
 */
export function stageCard(opts: { label: string; status?: Status; figure: string; rows?: Row[]; action?: string; next?: string; id?: string }) {
  const framed = Boolean(opts.action);
  return `<section class="stage-card ${framed ? "subscribe" : "position"}"${opts.id ? ` id="${opts.id}"` : ""}>
    <h2 class="card-label">${opts.label}${opts.status ? ` ${tag(opts.status)}` : ""}</h2>
    ${opts.figure}
    ${opts.rows?.length ? rows(opts.rows) : ""}
    ${opts.action ?? ""}
    ${opts.next ? `<p class="card-next">${opts.next}</p>` : ""}
  </section>`;
}

/** An empty state: one sentence and a link onward. */
export const emptyState = (text: string, href: string, link: string) => `<div class="empty-state"><p>${text}</p><a class="button button-quiet" href="${href}">${link}</a></div>`;
