# WebWing design language

Version 0.2 · 27 December 2026 · Public demo

## What people should see first

Use the aviation drawings to establish the WebWing identity. Give figures and decisions the most space on the pool, portfolio and activity screens. Keep the demo status clear before a visitor tries an action.

| Surface | Primary question | Answer on the page |
| --- | --- | --- |
| Home | What can I try? | Explore a simulated six-month bond pool without a real wallet. |
| How it works | What can happen to 10,000 USDT? | Compare full funding, a missed target, failed settlement and a maturity shortfall with the same initial amount. |
| Pool | How much is in escrow and what could I receive? | Show the target and funding progress together. Put risk before the subscription form on phones. |
| Portfolio and activity | What happened to my demo balance? | Separate a holding’s model value from the available wallet balance. Date every entry and identify demo receipts. |
| Product guide | Where are the assumptions and unresolved terms? | Keep all eight sections in static HTML and link directly to each section. |

## Identity and drawing

The mark is a pair of wings joined by a braced W. Keep the ivory wordmark and warm metal mark on navy. The homepage uses the original biplane under a compass scale. The front view on the walkthrough and small silhouettes for Kite, Glider and Flyer repeat that motif.

The biplane is decorative. Its panels and lines carry no monetary values. The previous vessel, model legend and money-path graphic are retired. For financial comparisons, use a labelled meter, a table or a short worked example with an amount, time and assumption.

- `site/src/wing/geometry.ts` contains the three-dimensional airframe in metres. `wing/render.ts` projects its vertices into SVG.
- `site/src/hero.ts` moves the camera once, stops after about four seconds and pauses offscreen. Reduced motion goes directly to the final drawing. No graphics library or WebGL context is required.
- `site/src/icons.ts` holds the mark, the front elevation, the compass and the line icons. The favicon uses the same mark.

## Colour and typography

Use the shared variables in `site/src/styles/tokens.css`. Use local fonts from `styles/type.css`.

| Role | Colour | Use |
| --- | --- | --- |
| Navy | `#091e30` | Navigation, aircraft and the primary balance surface |
| Ivory | `#f9f7f1` | Headings on navy |
| Champagne | `#e5c492` | Selected stages, navigation actions and warm accents on navy |
| Ink | `#10283c` | Text and values on light surfaces |
| Brass | `#826133` | Small accents on white |
| Green and red | `#176251` and `#934334` | Gains and losses, always accompanied by a sign or text |

Use Newsreader for headings, IBM Plex Sans for body copy and tabular amounts, and IBM Plex Mono for short reference labels. Right-align numeric columns. Keep units together with amounts and give each amount a visible context. Use fine rules to group rows.

## Financial examples

Derive the public examples from `site/src/app/data.ts`. The starting 215,000 USDT is 61.4% of the 350,000 USDT target. Apply the same rounding in the app and on the homepage. A pool short of its target must never read as fully funded.

Show annual yield and six-month return separately. At 12% APY, a fully funded 10,000 USDT example returns 10,583.01 USDT including principal. The 7% lower-funding example is only one scenario. A missed target can allow a full escrow refund, while a failed purchase after cash release can leave principal at risk. Keep loss visible even when showing a positive example. Investments are closed.

## Verification

Run `npm run build` and `npm run test:demo`. Check the small-screen picker and desktop controls, the keyboard flow, the four examples, both motion preferences, the JavaScript-free guide and the offline release checks in [the release guide](docs/DEMO-RELEASE.md).

---

<details>
<summary>Archived design draft · v0.1 · Superseded for the web demo</summary>

The following draft records the original concepts. Its illustrations, product claims and styling guidance are historical.

Version 0.1 · 25 November 2026 · Status: draft for the owner.

This document sets the visual and verbal rules for every WebWing surface: the landing page, the product
guide, the white paper, decks and the future app. The landing page in `site/` is the reference
implementation. When this document and the page disagree, fix one of them.

**Resume point.** Read sections 1 to 4 first. Section 11 lists open decisions. Section 12 lists the files.

---

## 1. The idea

WebWing uses two drawings, in one hairline engineering-plate style:

- **The flyer is the brand.** An early biplane in the Wright manner, drawn on a drafting sheet in the hero
  and reduced to the mark. Its strength comes from the bracing wires between the wings: a web. "Web" in
  WebWing means those wires. They stand for the named claims that hold a pool together.
- **The pool vessel is the explanation.** The "How a Pool Works" story shows one pool as a glass cylinder
  that fills with units of capital. The flyer does not explain the mechanism; the vessel does.

Headline: **"Where Projects / Take Flight."** Description: "Back the projects that used to be out of
reach. WebWing is an open, onchain marketplace where anyone can fund project financing pools."

**The main promise is access.** Project finance has been reserved for banks and funds. WebWing opens it to
anyone who wants to back a project. Say "open" and "onchain"; do not say "decentralized" while subscriptions
need eligibility checks and transfers need operator approval.

### The pool vessel

| In the drawing | In the product | Stage |
|---|---|---|
| The glass cylinder | One pool: one cohort in its legal vehicle | All |
| One cube | One 10,000 USDT unit; 35 cubes fill the 350,000 USDT target | 02–03 |
| Hatched cube | Held in escrow, not yet invested | 02–03 |
| Dashed target ring, then solid | The cap is open, then reached | 01–03 |
| Box on the left and its amber pipe | The bond, bought by the vehicle; cubes turn solid | 04 |
| Ring nodes on the floor, with spokes | Investor holdings and their claims on the pool | 05 |
| Amber pulses: bond → pool → holdings | The one payment at month six: principal and return | 06 |
| All of the cubes lift out to "Redemption" | The pool redeems and closes (fixed term, no extension) | 06 |

### The flyer

| Part | Meaning |
|---|---|
| Fabric panels filling from the centre | Capital arriving in the marketplace |
| Struts and bracing wires (the web) | The documented claims between parties |
| Dimension lines, grid and title block | The engineering-drawing frame: precise, measured, documented |

Why the Flyer: it joins the name (Web + Wing) to a structure whose wires make it safe; it is a first
flight for a first manager; it is engineering, not nature. The team rejected an insect wing (some people
find insects unpleasant) and a modern aircraft wing (it read as an airline brand).

Do not show a pilot, a sky, clouds or a modern aircraft. Show structure on paper.

## 2. Principles

1. **Structure before promise.** Show who owes what, and how money moves, before any rate.
2. **Every figure has a status.** Figures carry a status tag (section 5). The Proposed tag is hidden for now.
3. **Two drawings, one plate style.** The flyer is the brand image; the vessel is the explanation. Both use
   hairlines, ring nodes, dashed lines for open items and amber only for capital.
4. **Colour has one meaning.** Amber is capital and nothing else (section 4).
5. **Motion shows cause.** Capital moves only along a wire, and only when the scroll or the reader moves it.
6. **Calm, not hype.** No superlatives, no exclamation marks, no counters that run up, no live tickers.
7. **Do not spoon-feed.** No explanatory captions or footnotes under diagrams, cards or pool lists. A
   diagram carries labels; the stage text carries the explanation; the legal notice lives in the footer.

## 3. Voice

The voice follows the MarinaFrame copy guide: plain register, trade nouns, a fact in each sentence.

- **Hero headline:** short, in Title Case, on two lines: "Where Projects / Take Flight."
- **Hero description:** the access promise in two short sentences (see section 1).
- **Section headings:** two short lines in Title Case. "One Marketplace, / Many Managers." "Every Claim /
  Has a Named Party." "Open Terms, / Shown as Open."
- **Section labels:** mono small capitals above each heading: HOW A POOL WORKS, STRUCTURE, WHO OWES WHAT.
- **Buttons:** one action, two or three words: "Read the Guide", "White Paper v0.3".
- **Numbers:** state the basis and the term. "12–18 % APY, by tier" with the term beside it, never "up to 18 %".
  Put the floor ("Floor 7 % APY") next to the target return wherever the return appears.
  State terms as numbers. Name the asset as "EGX Bonds, issued by EGX Bond LLC" with no bond details. Never say the bond pays the target return.
- **Names:** WebWing is the marketplace. SkyWeb is the first manager. Never name the bond issuer on any
  public surface: say "the issuer" or "the bond".
- **Risk:** put the plain risk line next to the number, not only in the footer. Say what is not yet settled.

Avoid: "unlock", "seamless", "institutional-grade", "revolutionise", "passive income", "guaranteed",
"leader", "first and largest", "up to". Avoid "Let your capital take flight": in a financial promotion it
reads as a promise of growth. "Where projects take flight" describes what the marketplace does.

For now, do not use the words "Preview" or "Proposed" anywhere on the site (owner's request, 25 November
2026). The `proposed` status still exists in `copy.ts` but renders no tag (`HIDDEN_STATUSES`).

## 4. Colour

Tokens are in `site/src/styles/tokens.css`; scene colours mirror them in `site/src/theme.ts`.

| Token | Hex | Job |
|---|---|---|
| `--silk` | `#f5f1e8` | The light ground (paper) |
| `--silk-deep` | `#ece6d8` | A panel on paper: worked examples |
| `--night` | `#0f1330` | The dark ground: the story, the parties, the closing band, the footer |
| `--ink` | `#1b2147` | Text and structure on silk; primary buttons |
| `--ink-soft` | `#565b7a` | Secondary text on silk |
| `--ink-night` | `#e9e6dc` | Text on night |
| `--vein` | `#3b4373` | Frame lines and labels |
| `--rule` | `#ddd6c5` | Hairline rules on silk |
| `--grid-minor`, `--grid-major` | ink at 6 % and 12 % | The drafting grid behind the hero flyer |
| `--capital` | `#c8862a` | **Capital only:** filled fabric, cash pulses, funded holdings, the asset thread |
| `--pending` | `#8c8fa3` | Proposed or pending: dashed lines and grey tags |
| `--evidenced` | `#2f6b5a` | A fact backed by a document |
| `--open` | `#9a4a3a` | An open term that is not yet settled |

Rules:

- Amber never appears on a button, a link, a heading or decoration. If amber is on screen, money is there.
- Buttons are ink on silk and silk on night.
- Grounds alternate silk and night by section. The flyer is drawn on both.

## 5. Status grammar

Every figure and every term carries one of five statuses. The status has a word, a line style and a colour.
The same grammar applies to lines in drawings and to tag borders.

| Status | Tag | Line or border | Use |
|---|---|---|---|
| Proposed | PROPOSED | dashed, grey | A design choice not yet in documents |
| Illustrative | ILLUSTRATIVE | dashed, grey | A worked example or planning assumption |
| Pending | PENDING | dotted, grey | Waiting for an event: settlement, eligibility, title |
| Open term | OPEN TERM | dashed, brick | Not yet agreed: the default-floor valuation, the security agent |
| Evidenced | EVIDENCED | solid, green | Backed by a signed document or verified record |

Hatching means "held, not invested" (escrow). A solid wash means "invested". A page never shows
"invested" before the custodian has confirmed title.

Today nothing is evidenced. The first EVIDENCED tag must link to its document. The PROPOSED tag is hidden
for now (section 3); its dashed line style still applies in drawings.

## 6. Type

| Role | Face | Use |
|---|---|---|
| Display | Newsreader 400/500 | Headlines, section headings, figures, party names |
| Text | IBM Plex Sans 400/500/600 | Body, navigation, buttons |
| Mono | IBM Plex Mono 400/500 | Labels, stage numbers ("06 / 06"), ledger lines, table figures, status tags |

The fonts are self-hosted through `@fontsource`, so pages make no third-party font requests.

Scale on the landing page: hero 40–68 px, section heading 34–54 px, stage title 32–44 px, body 17 px,
label 12 px mono with 0.14 em tracking. Headlines use −0.015 to −0.028 em tracking.

## 7. The mark

One bay of a biplane seen from the front: two solid tapered wings, and the bracing wires between them
forming a **W**. The amber node on the upper wing, at the top of the W, is where capital enters.

- Source: `markPaths` in `site/src/icons.ts` (48 x 28 grid); the favicon is `site/public/favicon.svg`
  (silk mark on an ink tile).
- Wordmark: "WebWing" in Newsreader 600, 25 px in navigation, with the mark 24 px high to its left.
  A mono descriptor may follow ("Open project finance", "Product guide").
- Wings are filled shapes; the W is a 2.7-unit stroke with mitred joins. No struts: with struts the mark
  read as "IVVI" at small sizes.
- Minimum size: 16 px favicon; 18 px high in running text.
- The amber node is the only colour. On night, the wings and W are silk and the node keeps a night ring.
- A muted variant (pending grey, no amber) marks pools that hold no capital, such as example pools.
- Concept sheets: `docs/design/concepts/41-marks-truss.jpg`, `43-lockups.jpg`.

## 8. Illustration

- **The hero sheet:** a 24 px drafting grid with a heavier line every 120 px, fading out behind the text;
  dimension lines for span, chord and gap with mono labels; a title block bottom right (drawing, manager,
  sheet, scale).
- **Who Owes What** (`site/src/plates/claims.ts`) is a flat drafting plate, not a 3D model (owner, 27 Nov 2026): party cards, ink arrows for money in, amber for money out at month six, grey dashed for security, a pencil box for WebWing as a service, real terms on each line, a key and a title block. A stacked version replaces it on phones. The paper figures use the same vocabulary (`scripts/draw-figures.py`).
- **Presentation models** (`site/src/maquette/`): "Five Records" is drawn as an
  architect's model on the drafting sheet: white card, balsa, frosted acrylic, steel pins and thread, soft
  contact shadows. Amber stays for money only: the balsa units and the paid threads. Pins and plain thread
  are steel. Labels are paper tags (serif italic) or captions under each object; a title block names the sheet.
  Rendering follows the MarinaFrame page: room-environment light and one sun, filmic tone mapping, soft
  shadow textures instead of shadow maps, shaders compiled before first show, a pixel budget, drawing only
  while on screen and at 30 frames a second when the reader is idle.
- **The vessel** is procedural (`site/src/pool/scene.ts`): radius 1.75, height 3.5, 7 cubes per layer
  (a centre cube and a ring of six), five layers, target ring just above the fifth layer.
- **The flyer** is procedural (`site/src/wing/geometry.ts`): span 12, chord 2, gap 1.8; ten rib bays on
  each side; struts at 0.6, 1.8, 3.0, 4.2 and 5.4 from the centre; X bracing in each bay; a forward
  elevator; twin rudders. Change the shape there, and every view follows.
- **Line weights:** spars 1.6 px, outline 1.4 px, frame 1.0 px, wires 0.8 px, fine ribs 0.5 px.
- **Nodes:** hairline rings on the ground colour; amber fill only when they hold capital.
- **Icons** (`site/src/icons.ts`): 24 px grid, 1.25 stroke, round joins, ring nodes, amber only for capital.
- **Diagrams** (for example the claim chain): solid arrows are claims; a dashed line is a service, not a
  claim; the amber line is cash.
- **No** stock photos, glass or chrome 3D, gradients for decoration, coins, or crypto imagery.

Concept references are in `docs/design/concepts/`. They were made with Codex's image tool
(`~/bin/codex-image`) and then rebuilt in code; the images themselves are not used on the page.

## 9. Motion

- The scroll drives the story. The scene follows the scroll with a 0.11 s time constant, the same at
  60 Hz and 120 Hz.
- In each stage, change happens from 10 % to 70 % of the stage's scroll; the rest is a pause to read.
- Ledger lines type in with the scroll and un-type when the reader scrolls back.
- The only idle motion: a slow drift of the hero camera and the cash pulses in stage 06.
- `prefers-reduced-motion`: no drift, no pulses moving, ledger lines shown whole.
- Figures never count up. Rates never animate.

## 10. Page anatomy (landing page)

The page speaks for the marketplace first and uses SkyWeb's pool as the worked example.

| Order | Section | Ground | Content |
|---|---|---|---|
| 1 | Hero | silk | Label, two-line headline, one-sentence description, two buttons; the flyer on a drafting sheet |
| 2 | The Marketplace | silk | "Project Finance, Open to Anyone." Pick a project, pitch in, get paid then decide; one line for managers; pool cards (SkyWeb first, two labelled examples) |
| 3 | How a Pool Works | night | Sticky story on SkyWeb Cohort 1, drawn as the pool vessel: 4 phases, 8 stages, ledger lines, three data cards, two drawing labels |
| 4 | Who Owes What | silk | Drafting plate: investors, escrow, the Cayman Islands fund and EGX Bond LLC with the terms on each line; the floor payout under the fund; WebWing as a pencil box around escrow and records |
| 5 | Five Records | silk | Presentation model: five objects in a row (card stand, acrylic box, acrylic cylinder, card stack, cohort vessel) with staggered captions |
| 6 | Before Any Pool Opens | silk | Open terms, each tagged OPEN TERM |
| 7 | Research | silk | Product guide and white paper |
| 8 | Closing band | night | One sentence and one button |
| 9 | Footer | night | Not-an-offer notice |

Pool cards read as a short term sheet. For now the site shows only the first pool: no example pools and
no pitch to other managers (owner, 26 Nov 2026). The single card takes the full width. Example cards, when
they return, are dashed, use the dashed mark without amber and carry an EXAMPLE tag.

Story stages: 01 Terms Published · 02 Subscriptions in Escrow · 03 Target Reached · 04 Bond Purchase ·
05 Units Issued · 06 Redemption. Phases: Subscribe (01–03), Invest (04–05), Redeem (06).

### What the competitor study changed

Twelve sites were read on 25 November 2026 (Centrifuge, Maple, Goldfinch, Kasu, Ondo, Securitize,
Superstate, Huma, Clearpool, Credix, Figure, Abundance). Screenshots are in `work/competitors/` (local).

- None draws how money moves between the parties. WebWing's story does, stage by stage.
- The credible ones name the legal vehicle, the administrator and the custodian. WebWing names every
  party and what it owes.
- Kasu and Abundance put the risk line next to the rate; most others hide it in the footer. WebWing tags
  every figure and keeps a plain risk sentence beside it.
- Goldfinch shows borrowed AUM; Ondo shows a stale APY date; Securitize left a template placeholder in a
  footnote. WebWing shows only its own figures, with a date and a status.
- Pool cards (future app) should read as a term sheet: vehicle, asset, term, target return, default
  floor, security, eligibility, documents, and each figure's status.

## 10a. The app (pool page)

The app is a product surface: it is used again and again, so it is faster and plainer than the site.
No live 3D. The brand carries through the silk ground, serif headings, mono figures, hairline rules, amber
for money and the status tags.

- **Focal point:** the raised figure and the funding ruler (a drafting scale: ticks every 25,000, labels
  every 100,000). Hatched amber is money in escrow; the reader's own subscription is solid amber.
- **Signature:** the redemption table (principal, return, total, floor) is worked out from the
  amount typed in the Subscribe card.
- **Cover:** each pool has one still image rendered from its presentation model (`site/public/pools/`).
- **Diagrams:** flat SVG (the money path), not WebGL.
- **Depth:** hairline borders only; the Subscribe card has the one ink border. Spacing base 8 px; radius 3 px.
- **Demo:** `site/src/app/data.ts` holds demo figures and a simulated wallet. The app bar shows a
  "Demo data" chip while it is the source. Replace it with chain and fund-administrator data before launch.

## Pool mechanism (owner, 26 Nov 2026)

- Target raise 350,000 USDT. Fixed, closed-ended six-month term. No quarterly payouts, no extension, no bonus.
- Target return 12–18 % APY, set by tier on the total one wallet holds in the pool (owner, 26 Nov 2026: a
  larger holding gets more, to reward larger subscriptions). The tier applies to the whole holding.
  | Tier | Wallet total, USDT | APY | 10,000 → at month six |
  |---|---|---|---|
  | Kite | 1,000–24,999 | 12 % | 10,583 |
  | Glider | 25,000–99,999 | 15 % | (25,000 → 26,810) |
  | Flyer | 100,000–350,000 | 18 % | (100,000 → 108,628) |
  The names follow the brand image: a tethered kite, an unpowered glider, the powered flyer. Thresholds are
  a design proposal; the owner confirms them. Show the APY; amounts are worked out as a compounded APY.
  One payment at month six.
- Floor (owner wording, 27 Nov 2026): "In the event of a black swan, the fund will pay out a 7 % APY payout"
  (3.44 % for the term). Asset: EGX Bonds, issued by EGX Bond LLC, held by the Cayman Islands fund. No bond
  details and no mechanism. "Principal is guaranteed" is not used:
  no signed guarantee exists.
- Pool tokens are minted at lock-in in three classes (Kite, Glider, Flyer). They can be transferred or sold on
  secondary markets, and each keeps its class rate. SkyWeb and WebWing are developed by the same team:
  say so wherever the parties appear. WebWing is presented as a future marketplace for RWA and Web3 listings.

## 11. Open decisions for the owner

1. **Statuses.** The Proposed tag and the words "Preview" and "Proposed" are hidden for now. Decide
   before launch whether proposed terms carry a visible tag again (recommended while terms are unsigned).
2. **Historic reference.** The drawing is a generic early biplane in the Wright manner. It does not copy
   a specific museum drawing. Confirm that a "Wright Flyer" name is not used in marketing copy.
3. **Pool index.** The pool cards are the first form of the "airfield". A 3D airfield view (many flyers, one per manager) is proposed for the app, not built.
4. **White paper.** Restyle v0.3 to these tokens and the Flyer plates when v0.4 is written.

## 12. Files

| Path | Contents |
|---|---|
| `site/index.html`, `site/src/main.ts` | Landing page |
| `site/src/copy.ts` | All landing-page text, with statuses |
| `site/src/wing/geometry.ts`, `site/src/wing/scene.ts` | The flyer: shape, meaning and WebGL drawing (hero) |
| `site/src/pool/scene.ts` | The pool vessel: units, bond, holdings, redemption (story) |
| `site/src/scene-state.ts`, `site/src/lines.ts` | State and camera types, and the hairline drawing shared by both scenes |
| `site/src/story.ts`, `site/src/hero.ts` | Scroll story and hero |
| `site/src/styles/tokens.css` | Design tokens |
| `site/src/styles/base.css` | Shared type, navigation, buttons, labels, status tags, footer |
| `site/src/icons.ts` | Icons and the mark |
| `site/guide/index.html`, `site/src/styles/guide.css` | Product guide |
| `site/app/index.html`, `site/src/app/`, `site/src/styles/app.css` | The app: SkyWeb pool page (demo data) |
| `scripts/capture.mjs` | Review screenshots (`?t=` hero clock, `?s=` story stage) |
| `docs/design/concepts/` | Concept images used as references |

### Checks

```sh
npm run build                                   # type check and production build into dist/
node scripts/capture.mjs 1440 900 t=6 s=2.7 s=5.6 s=7.6
node scripts/capture.mjs 390 844 t=6 s=5.6
```

</details>
