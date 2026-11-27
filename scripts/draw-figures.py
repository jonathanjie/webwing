"""Draw the white paper's chart figures as drafting plates in the WebWing style.

A plate is a silk sheet with the drafting grid (minor every 12 units, major every 60), a hairline border
and a title block in the bottom-right corner. Labels are IBM Plex Mono capitals; party names are Newsreader
italic on paper tags. Amber (#c8862a) is money; balsa (#d9a95f) is capital held; grey (#8c8fa3) is
proposed or below the line. Run: python3 scripts/draw-figures.py
"""
import re
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "docs" / "whitepaper" / "figures"
INK, SOFT, SILK, CARD = "#1b2147", "#565b7a", "#f5f1e8", "#fcfbf8"
AMBER, BALSA, WASH, GREY, VEIN = "#c8862a", "#d9a95f", "#f1dfc0", "#8c8fa3", "#3b4373"
MONO = "IBM Plex Mono, Menlo, monospace"
SERIF = "Newsreader, Georgia, serif"
TYPE_SCALE = 1.32


def plate(width, height, drawing, sheet, body):
    """Wrap `body` in a silk sheet with the drafting grid, a border and a title block."""
    grid = [f'<rect width="{width}" height="{height}" fill="{SILK}"/>']
    for x in range(0, width + 1, 12):
        grid.append(f'<line x1="{x}" y1="0" x2="{x}" y2="{height}" stroke="{VEIN}" stroke-opacity="{0.12 if x % 60 == 0 else 0.05}" stroke-width="0.6"/>')
    for y in range(0, height + 1, 12):
        grid.append(f'<line x1="0" y1="{y}" x2="{width}" y2="{y}" stroke="{VEIN}" stroke-opacity="{0.12 if y % 60 == 0 else 0.05}" stroke-width="0.6"/>')
    grid.append(f'<rect x="6" y="6" width="{width - 12}" height="{height - 12}" fill="none" stroke="{INK}" stroke-width="0.8"/>')
    # Title block: two columns, two rows, bottom right.
    bw, bh = 236, 52
    bx, by = width - 6 - bw, height - 6 - bh
    block = [
        f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" fill="{SILK}" stroke="{INK}" stroke-width="0.8"/>',
        f'<line x1="{bx + 150}" y1="{by}" x2="{bx + 150}" y2="{by + bh}" stroke="{INK}" stroke-width="0.5"/>',
        f'<line x1="{bx}" y1="{by + bh / 2}" x2="{bx + bw}" y2="{by + bh / 2}" stroke="{INK}" stroke-width="0.5"/>',
    ]
    cells = [("Drawing", drawing, bx, by), ("Sheet", sheet, bx + 150, by), ("Status", "Illustrative", bx, by + bh / 2), ("Version", "0.4", bx + 150, by + bh / 2)]
    for label, value, cx, cy in cells:
        block.append(f'<text x="{cx + 6}" y="{cy + 9.5}" font-family="{MONO}" font-size="5.6" letter-spacing="0.9" fill="{SOFT}">{label.upper()}</text>')
        block.append(f'<text x="{cx + 6}" y="{cy + 22}" font-family="{MONO}" font-size="7.6" fill="{INK}">{value}</text>')
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}">' + "".join(grid) + body + "".join(block) + "</svg>"
    # The plates print at about 170 mm wide, so type is drawn a third larger than its nominal size to stay
    # readable (about 6 pt for the smallest mono label).
    return re.sub(r'font-size="([\d.]+)"', lambda m: f'font-size="{float(m.group(1)) * TYPE_SCALE:.1f}"', svg)


def mono(x, y, text, size=7.4, fill=SOFT, anchor="start", weight=400, spacing=1.0):
    return f'<text x="{x}" y="{y}" font-family="{MONO}" font-size="{size}" letter-spacing="{spacing}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}">{text}</text>'


def tag(x, y, text, size=11):
    """A paper tag: a small white card with a soft shadow and an italic serif name, centred on x."""
    w = len(text) * size * 0.46 + 18
    return (f'<rect x="{x - w / 2 + 1}" y="{y - size - 4}" width="{w}" height="{size + 11}" fill="{INK}" fill-opacity="0.07"/>'
            f'<rect x="{x - w / 2}" y="{y - size - 5}" width="{w}" height="{size + 11}" fill="{CARD}" stroke="{INK}" stroke-opacity="0.14" stroke-width="0.6"/>'
            f'<text x="{x}" y="{y + 1}" font-family="{SERIF}" font-style="italic" font-size="{size}" fill="{INK}" text-anchor="middle">{text}</text>')


def stress():
    """Figure 2: sale proceeds plus reserve after a share price fall, against the floor target and principal."""
    shares, reserve, discount = 600_250, 7_000, 0.90
    floor, principal = 362_042.82, 350_000
    falls = [0, 10, 20, 30, 40, 50]
    W, H = 720, 330
    left, right, top, bottom = 72, 150, 40, 92
    plot_w, plot_h, top_value = W - left - right, H - top - bottom, 600_000
    y = lambda v: top + plot_h * (1 - v / top_value)
    body = [mono(left, 26, "SALE PROCEEDS PLUS RESERVE · USD", 6.6)]
    for g in range(0, top_value + 1, 100_000):
        body.append(f'<line x1="{left}" y1="{y(g):.1f}" x2="{left + plot_w}" y2="{y(g):.1f}" stroke="{INK}" stroke-opacity="0.18" stroke-width="0.5"/>')
        body.append(mono(left - 8, y(g) + 2.5, f"{g // 1000}K", 6.6, anchor="end"))
    slot = plot_w / len(falls)
    for i, fall in enumerate(falls):
        value = shares * (1 - fall / 100) * discount + reserve
        cx, bar = left + slot * (i + 0.5), slot * 0.5
        meets = value >= floor
        fill, edge = (WASH, AMBER) if meets else ("#e6e4e0", GREY)
        body.append(f'<rect x="{cx - bar / 2:.1f}" y="{y(value):.1f}" width="{bar:.1f}" height="{y(0) - y(value):.1f}" fill="{fill}" stroke="{edge}" stroke-width="1.1"/>')
        # A bar that ends below the reference lines carries its label inside, clear of the lines.
        label_y = y(value) - 6 if meets else y(value) + 13
        body.append(mono(cx, label_y, f"{value / 1000:.0f}K", 7, INK if meets else SOFT, "middle", spacing=0.3))
        body.append(mono(cx, y(0) + 14, f"{fall}\u00a0%", 7.4, INK, "middle", spacing=0.3))
    body.append(mono(left + plot_w / 2, y(0) + 30, "SHARE PRICE FALL", 6.6, anchor="middle"))
    # Reference lines with labels in the right margin, as dimension notes.
    body.append(f'<line x1="{left}" y1="{y(floor):.1f}" x2="{left + plot_w + 10}" y2="{y(floor):.1f}" stroke="{AMBER}" stroke-width="1.4"/>')
    body.append(f'<line x1="{left}" y1="{y(principal):.1f}" x2="{left + plot_w + 10}" y2="{y(principal):.1f}" stroke="{INK}" stroke-width="0.9" stroke-dasharray="4 3"/>')
    body.append(mono(left + plot_w + 16, y(floor) - 6, "FLOOR TARGET", 6.8, INK, weight=500))
    body.append(mono(left + plot_w + 16, y(floor) + 4, "362,043", 6.8, AMBER))
    body.append(mono(left + plot_w + 16, y(principal) + 12, "PRINCIPAL", 6.8, INK))
    body.append(mono(left + plot_w + 16, y(principal) + 22, "350,000", 6.8, SOFT))
    return plate(W, H, "Floor · Stress", "Figure 2", "".join(body))


def order():
    """Figure 3: the proposed order of payment after a shortfall, as four stacked layers."""
    W, H = 720, 300
    x0, width, layer, gap, top = 40, 410, 44, 6, 34
    steps = [
        ("01", "Recovery costs", "#ebe6da", INK, "none"),
        ("02", "Unpaid principal", BALSA, INK, "none"),
        ("03", "Unpaid floor return · 7 % APY", WASH, INK, "none"),
        ("04", "Unpaid tier return above the floor", CARD, INK, "4 3"),
    ]
    body = []
    for k, (number, text, fill, ink, dash) in enumerate(steps):
        yy = top + k * (layer + gap)
        edge = AMBER if k == 3 else INK
        body.append(f'<rect x="{x0}" y="{yy}" width="{width}" height="{layer}" fill="{fill}" stroke="{edge}" stroke-opacity="{1 if k == 3 else 0.25}" stroke-width="{1.1 if k == 3 else 0.6}" stroke-dasharray="{dash}"/>')
        body.append(mono(x0 + 14, yy + layer / 2 + 3, number, 8, INK, weight=500))
        body.append(f'<text x="{x0 + 44}" y="{yy + layer / 2 + 4}" font-family="IBM Plex Sans, Arial, sans-serif" font-size="11.5" fill="{ink}">{text}</text>')
        if k > 0:
            body.append(mono(x0 + width - 12, yy + layer / 2 + 3, "PRO RATA", 6.4, SOFT, "end"))
    # Dimension brackets on the right.
    def bracket(y1, y2, dashed=False):
        dash = ' stroke-dasharray="3 3"' if dashed else ""
        xb = x0 + width + 16
        return f'<path d="M{xb} {y1}H{xb + 8}V{y2}H{xb}" fill="none" stroke="{INK}" stroke-width="0.9"{dash}/>'
    s2, s3, s4 = (top + k * (layer + gap) for k in (1, 2, 3))
    body.append(bracket(s2, s3 + layer))
    body.append(bracket(s4, s4 + layer, True))
    lx = x0 + width + 34
    body.append(tag(lx + 70, (s2 + s3 + layer) / 2 - 4, "Principal and floor"))
    body.append(mono(lx + 4, (s2 + s3 + layer) / 2 + 16, "PAID FIRST", 6.4))
    body.append(tag(lx + 70, s4 + layer / 2 - 4, "Above the floor"))
    body.append(mono(lx + 4, s4 + layer / 2 + 16, "PAID LAST", 6.4))
    # Flow arrow down the left edge: each layer is paid in full before the next.
    body.append(f'<path d="M{x0 - 16} {top + 6}V{s4 + layer - 6}" stroke="{AMBER}" stroke-width="1.4" fill="none"/>')
    body.append(f'<path d="M{x0 - 20} {s4 + layer - 12}L{x0 - 16} {s4 + layer - 4}L{x0 - 12} {s4 + layer - 12}" stroke="{AMBER}" stroke-width="1.4" fill="none"/>')
    return plate(W, H, "Shortfall · Order", "Figure 2", "".join(body))


def flow():
    """Figure 1: who owes what. Party cards on the sheet; ink lines are money in, amber is money out."""
    W, H = 720, 330
    body = [f'<defs><marker id="m" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z" fill="{AMBER}"/></marker>'
            f'<marker id="n" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z" fill="{INK}"/></marker>'
            f'<marker id="g" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z" fill="{GREY}"/></marker></defs>']

    def card(cx, cy, name, role, fill=CARD, dashed=False):
        w, h = 164, 58
        dash = ' stroke-dasharray="4 3"' if dashed else ""
        stroke = GREY if dashed else INK
        return (f'<rect x="{cx - w / 2 + 2}" y="{cy - h / 2 + 2}" width="{w}" height="{h}" fill="{INK}" fill-opacity="0.06"/>'
                f'<rect x="{cx - w / 2}" y="{cy - h / 2}" width="{w}" height="{h}" fill="{fill}" stroke="{stroke}" stroke-opacity="{1 if dashed else 0.35}" stroke-width="0.9"{dash}/>'
                f'<text x="{cx}" y="{cy - 2}" font-family="{SERIF}" font-style="italic" font-size="{15 if len(name) <= 15 else 12.5}" fill="{INK}" text-anchor="middle">{name}</text>'
                + mono(cx, cy + 15, role, 6.2, SOFT, "middle", spacing=0.8))

    inv, veh, iss = (115, 120), (360, 120), (605, 120)
    # Money in (ink) above, money out (amber) below the centre line.
    body.append(f'<path d="M201 106H273" stroke="{INK}" stroke-width="1" fill="none" marker-end="url(#n)"/>')
    body.append(f'<path d="M446 106H518" stroke="{INK}" stroke-width="1" fill="none" marker-end="url(#n)"/>')
    body.append(mono(237, 97, "USDT IN", 6.2, INK, "middle", spacing=0.8))
    body.append(mono(482, 97, "BUYS BONDS", 6.2, INK, "middle", spacing=0.8))
    body.append(f'<path d="M273 134H203" stroke="{AMBER}" stroke-width="1.8" fill="none" marker-end="url(#m)"/>')
    body.append(mono(237, 152, "ONE PAYMENT", 6.2, AMBER, "middle", spacing=0.8))
    # Floor: the fund's payout in a black swan, noted under the fund.
    body.append(mono(360, 176, "FLOOR · IN A BLACK SWAN,", 6.2, INK, "middle", spacing=0.8))
    body.append(mono(360, 187, "THE FUND PAYS 7 % APY", 6.2, INK, "middle", spacing=0.8))
    body.append(card(*inv, "Investors", "HOLD POOL TOKENS"))
    body.append(card(*veh, "Cayman Islands fund", "HOLDS THE EGX BONDS", fill=WASH))
    body.append(card(*iss, "EGX Bond LLC", "ISSUES THE EGX BONDS"))
    # Checks on the vehicle: steel pin heads with a mono note.
    for px in (335, 385):
        body.append(f'<line x1="{px}" y1="64" x2="{px}" y2="88" stroke="{GREY}" stroke-width="0.9"/><circle cx="{px}" cy="62" r="3" fill="{GREY}"/>')
    body.append(mono(360, 48, "ADMINISTRATOR AND CUSTODIAN CHECK THE ASSETS", 6.2, SOFT, "middle", spacing=0.8))
    # WebWing: a dashed pencil box on the sheet, beside the claims rather than in them.
    body.append(f'<rect x="26" y="198" width="320" height="56" fill="none" stroke="{GREY}" stroke-width="0.9" stroke-dasharray="5 3"/>')
    body.append(mono(186, 220, "WEBWING", 8, INK, "middle", 500, 2.4))
    body.append(mono(186, 238, "SUBSCRIPTIONS · ESCROW · RECORDS", 5.8, SOFT, "middle", spacing=0.7))
    body.append(mono(186, 248, "OWES INVESTORS NOTHING", 5.8, SOFT, "middle", spacing=0.7))
    return plate(W, H, "WebWing · Claims", "Figure 1", "".join(body))


OUT.joinpath("flow.svg").write_text(flow())
OUT.joinpath("order.svg").write_text(order())
print("wrote", OUT / "flow.svg", OUT / "order.svg")
