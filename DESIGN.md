# Design System — THRIFTED

## Visual Direction

Warm, tactile, **flat archival editorial marketplace** for vintage and second-hand clothing in Ghana. Professional, calm, and user-friendly: crisp solid surfaces, hairline borders, generous whitespace, and clear typographic hierarchy.

### Explicit Bans
- **Zero gradients** (`bg-gradient-*`, `linear-gradient`, `radial-gradient`) on backgrounds, banners, cards, or text.
- **Zero floating blurred color blobs** (`blur-3xl` background circles) or repeating line-grain overlays.
- **Zero decorative `border-dashed`** on cards, buttons, chips, or dividers (reserved strictly for file-upload dropzones).
- **Zero eyebrows / kickers** above headings — let headings carry their own weight.
- **Zero decorative status dots** inside static badges or next to headings.
- **Zero monospace costume** on action buttons or prose headings (use `font-mono tabular-nums` only for prices, measurements, counts, and condition stamp codes `A+`/`A`/`B`/`C`).

## Color Tokens

### Light Theme (60 / 30 / 10)
- **Canvas (60%):** `#F6F3EC` (warm archival paper)
- **Surface (30%):** `#FFFFFF` (crisp flat card & header surface)
- **Alt Surface / Stone:** `#EFEAE0` / `#E7E1D5`
- **Primary Brand (10%):** `#214031` (heritage forest green) · Deep `#15281F` · Soft `#E6EFEA`
- **Warm Accents:** Ochre Brass `#D99B2D` (high-contrast buttons on dark forest) · Terracotta `#A63F29` (markdowns, alerts, destructive)
- **Ink:** `#1C1814` (espresso black) · Muted `#5C5349`
- **Border:** `#DDD6C9` (solid 1px hairline)

### Dark Theme
- **Canvas:** `#13110F` (deep walnut)
- **Surface:** `#1B1815` (matte mahogany)
- **Alt Surface / Stone:** `#24201C` / `#2C2722`
- **Primary Brand:** `#6DA588` (muted sage) · Deep `#0F1A14` · Soft `#1D2D24`
- **Ink:** `#F2ECE2` · Muted `#ABA093`
- **Border:** `#332D26`

## Typography

- **Display (`--font-display`):** `Fraunces` (editorial serif, weights 600–700, `text-wrap: balance`, tight tracking `-0.02em`).
- **Body & UI (`--font-sans`):** `DM Sans` (clean readable humanist sans, weights 400–600, natural sentence case).
- **Data (`--font-mono`):** `JetBrains Mono` with `tabular-nums` strictly for numeric counts, sizes, and condition stamp codes (`A+`, `A`, `B`, `C`).

## Cloth Condition Grades

| Grade | Code | Level | DB Mapping | Accent Family |
|---|---|---|---|---|
| **Minted** | `A+` | 4/4 | `New` | Heritage Sage Green |
| **Slight use** | `A` | 3/4 | `Slightly used` | Washed Denim Slate |
| **Worn** | `B` | 2/4 | `Used` | Warm Ochre Amber |
| **Thrift** | `C` | 1/4 | `Used` | Muted Terracotta |

## Radius & Elevation

- Single-level elevation: crisp `1px` hairline borders on flat white/mahogany cards, subtle single-offset hover shadow on interactive product cards only.
- Consistent radius scale: `rounded-xl` (12px) for major containers/cards, `rounded-lg` (8px) for inputs & buttons, `rounded` (4px) for inline tags.
