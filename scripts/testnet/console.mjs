/** Generate a standalone testnet report or run an on-demand, loopback-only viewer. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { mark, wingElevation } from "../../site/src/icons.ts";
import { readBase, json } from "./read.mjs";
import { rehearse } from "./rehearse.mjs";
import { verifySubscription } from "./receipt.mjs";
import { verifyIssuance } from "./issuance.mjs";
import { verifySetup } from "./settlement.mjs";

const file = path => readFileSync(new URL("../../" + path, import.meta.url));
const text = path => file(path).toString("utf8");
const families = [
  ["ibm-plex-sans","IBM Plex Sans",[400,500,600]],
  ["ibm-plex-mono","IBM Plex Mono",[400]],
  ["newsreader","Newsreader",[400,500]],
];

export function html({ base = null, rehearsals = [], lab = null, server = false }) {
  if (!base && !rehearsals.length && !lab) throw new Error("No snapshot to display");
  if (lab && (base || rehearsals.length || !lab.local || lab.chainId !== 31337))
    throw new Error("The wallet lab can only display its own local state");
  const fonts = [], licences = [];
  for (const [slug, family, weights] of families) {
    const folder = "node_modules/@fontsource/" + slug;
    for (const weight of weights) {
      const data = file(`${folder}/files/${slug}-latin-${weight}-normal.woff2`).toString("base64");
      fonts.push(`@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url("data:font/woff2;base64,${data}") format("woff2")}`);
    }
    licences.push(family + "\n" + text(folder + "/LICENSE"));
  }
  const fields = {
    MARK: mark(25), ELEVATION: wingElevation(), CONNECT: server ? "'self'" : "'none'",
    STYLES: [...fonts,text("site/src/styles/tokens.css"),text("testnet/console.css")].join("\n"),
    DATA: json({ base, rehearsals, lab, server }).replaceAll("<","\\u003c"), APP: text("testnet/app.js"),
    LICENSES: licences.join("\n\n").replaceAll("</script>", "&lt;/script&gt;"),
  };
  return text("testnet/index.html").replace(/\{\{([A-Z]+)\}\}/g, (_, key) => fields[key]);
}

// No background polling. Repeated refreshes share one checked result for 20 seconds.
export function serve({ base, rehearsals }, refresh = readBase, port = 0) {
  let pending, latest = base, updatedAt = Date.now();
  const server = createServer(async (req, res) => {
    const origin = "127.0.0.1:" + server.address().port;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    if (req.headers.host !== origin || req.method !== "GET") return res.writeHead(403).end();
    if (req.url === "/") {
      return res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(html({ base: latest, rehearsals, server: true }));
    }
    if (req.url !== "/snapshot" || !latest) return res.writeHead(404).end();
    try {
      if (Date.now() - updatedAt >= 20000) {
        pending ??= refresh().finally(() => { pending = null; });
        const next = await pending;
        if (BigInt(next.height) < BigInt(latest.height)) throw new Error("Stale result");
        latest = next;
        updatedAt = Date.now();
      }
      return res.writeHead(200, { "Content-Type": "application/json" }).end(json(latest));
    } catch {
      return res.writeHead(503).end("Source comparison unavailable");
    }
  });
  return server.listen(port, "127.0.0.1");
}

if (import.meta.main) {
  const { values } = parseArgs({ options: {
    mode: { type: "string", default: "base" }, serve: { type: "boolean" },
    receipt: { type: "boolean" }, settlement: { type: "boolean" },
    output: { type: "string", default: "work/WebWing-Testnet.html" },
  } });
  if (!["base","local","both"].includes(values.mode)) throw new Error("Use --mode base, local or both");
  if (values.mode === "local" && (values.receipt || values.settlement))
    throw new Error("The receipt and funding checks require Base Sepolia. Use --mode base or both.");
  const refresh = async () => {
    const receipt = values.receipt ? await verifySubscription() : undefined;
    const snapshot = await readBase();
    if (receipt && (receipt.pool !== snapshot.pool || BigInt(receipt.transactions.subscribe.block) > snapshot.height))
      throw new Error("Subscription receipt and pool snapshot disagree");
    const setup = values.settlement ? await verifySetup(snapshot) : undefined;
    const execution = values.settlement ? await verifyIssuance() : undefined;
    if (execution && (BigInt(execution.transactions.confirm.block) > snapshot.height ||
        snapshot.pool !== execution.pool || BigInt(execution.valueDate) !== snapshot.info.valueDate ||
        BigInt(execution.maturity) !== snapshot.info.maturity || BigInt(execution.released) !== snapshot.info.released))
      throw new Error("Settlement receipt and pool snapshot disagree");
    return { ...snapshot, receipt, setup, execution };
  };
  const base = values.mode === "local" ? null : await refresh();
  const rehearsals = values.mode === "base" ? [] : await rehearse({settlement:values.settlement});
  const output = resolve(values.output);
  if (!output.endsWith(".html")) throw new Error("Use a .html output file");
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, html({ base, rehearsals }), { mode: 0o600 });
  console.log("Saved", output);
  if (base) console.log("Base Sepolia block", String(base.height), base.status);
  if (base?.receipt) console.log("First subscription verified on both providers", base.receipt.finality);
  if (base?.setup) console.log("Settlement setup verified on both providers", base.setup.finality, base.setup.status);
  if (base?.execution) console.log("Settlement confirmed on both providers", base.execution.finality);
  if (rehearsals.length) console.log("Verified local checkpoints", rehearsals.length);
  if (values.serve) {
    const server = serve({ base, rehearsals }, refresh);
    server.on("listening", () => console.log("Testnet viewer at http://127.0.0.1:" + server.address().port + "/"));
  }
}
