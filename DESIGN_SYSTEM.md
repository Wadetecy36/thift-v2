# THRIFTED Design System

**Ghanaian second-hand clothing marketplace — visual and interaction standard**

| Field | Value |
| --- | --- |
| Last verified | 2026-12-25 |
| Repository state | `main` @ `1957256` (single-page storefront prototype) |
| Runtime | Next.js 16.4.6, React 19, Tailwind CSS v4.3.3, `@base-ui/react` 1.5, `lucide-react` |
| Source of truth for values | `app/globals.css`, `app/layout.tsx`, `components/storefront/*`, `lib/products.ts` |
| Companion documents | [`AGENTS.md`](./AGENTS.md) · [`design/tokens.css`](./design/tokens.css) · [`design/COMPONENTS.md`](./design/COMPONENTS.md) · [`design/RESPONSIVE_AND_PERFORMANCE.md`](./design/RESPONSIVE_AND_PERFORMANCE.md) · [`design/ANIMATION_GUIDE.md`](./design/ANIMATION_GUIDE.md) · [`design/DARK_MODE.md`](./design/DARK_MODE.md) · [`design/REFERENCE_GUIDE.md`](./design/REFERENCE_GUIDE.md) |

> **How to read this document.** Anything marked **Existing** is in the codebase today and was
> checked against the implementation (and, where stated, computed in a browser). Anything marked
> **Proposed** is a recommendation that is **not** in the codebase. Do not treat a proposal as a
> shipped feature.

---

## 1. Brand identity

THRIFTED sells hand-picked, freshly washed pre-loved clothes at fair prices in Ghana — "Good
clothes. Fair prices." The storefront speaks to value-conscious shoppers in Accra, Kumasi, Tema
and Takoradi with prices in Ghana Cedis (GH₵), pick-up points at Kantamanto Market (Accra) and
Adum (Kumasi), and a weekly Friday 9am drop.

**Brand attributes (expressed in the UI today):**

| Attribute | How the interface expresses it |
| --- | --- |
| Friendly and human | Hand-written-feeling copy ("Good clothes deserve a second outing"), colloquial "cedis", rounded pills, cheerful colour tiles |
| Affordable and approachable | Price is the loudest number on every card; "From GH₵ 25" badge; no prestige signalling |
| Colourful but controlled | Five brand colours only. Colour is used in flat blocks — never gradients |
| Modern and practical | Clear search, instant filter, quick-view dialog, bottom tab bar on mobile |
| Trustworthy and easy to use | Strong 2px outlines, visible focus rings, plain-language states, "Prototype demo" disclaimers on simulated flows |
| Distinctive without being premium | Hard offset shadows, rotated "polaroid" photos, a 6-colour stripe band derived from market signage |

**What THRIFTED is not:** a luxury fashion house, a generic SaaS dashboard, a generic ecommerce
template, an emotionless minimal site, a gradient/glassmorphism showcase, or an over-animated
experience. See §16 for explicit anti-patterns.

---

## 2. Design philosophy

1. **Merchandise first, chrome second.** Product photography sits in a 4:5 frame with an honest
   condition badge, brand, size, price and pick-up location. Nothing competes with the photo.
2. **Printed-market graphic, not "web app softness".** Everything is outlined in 2px ink, corners
   are modest (8px), shadows are solid offsets with zero blur. It should feel like price tags,
   stencilled signage and paper stall cards.
3. **Colour is a system, not decoration.** Paper, ink, mustard, green and a little terracotta.
   Gold = primary action and highlights. Green = market/freshness/trust. Red = only for the
   "Kids" tile, saved hearts and errors. Ink = text, outlines and inverted bands.
4. **One bold gesture per section.** Hero: rotated photo collage. Categories: colour tiles.
   Featured: the green Denim Drop panel. How it works: the black band. Everything else stays
   quiet.
5. **Fast and legible on a low-end Android phone.** Mobile-first layout, 16px search input,
   large tap surfaces, transforms-only motion, optimised images.
6. **Say what is real.** Simulated flows are labelled ("Prototype demo — no real payment was
   taken."). Never present mock data as live inventory, live payment or verified sellers.

---

## 3. Colour palette

### 3.1 Core brand tokens — **Existing**

Defined in `app/globals.css` (`:root`) and exposed to Tailwind as `--color-*` via `@theme inline`.

| Token | Hex | Role | Where it appears |
| --- | --- | --- | --- |
| `--paper` | `#fbf6ea` | Warm cream | Page background, cards, inputs, sheets, text on ink |
| `--ink` | `#1b1714` | Near-black (warm) | Text, 2px outlines, primary button fill, "How it works" band, footer, top strip |
| `--gold` | `#f7b72b` | Mustard — **primary accent** | "Sell" buttons, hero eyebrow + "Fair prices." marker, Kids/Shoes/Women tile fills, Sell band, favicon tile, stars and active chips |
| `--green` | `#1e7a4d` | Market green — supporting | Men/Bags tiles, hero green panel, Denim Drop panel, "Just landed" eyebrow, "Like new" badge, verification shield |
| `--red` | `#c53d22` | Terracotta — restrained accent | Kids tile, saved hearts (fill + icon), form error text |
| `--wash` | `color-mix(in srgb, var(--ink) 6%, var(--paper))` → `#eee9dd` | Quiet surface | `--secondary` / `--muted` (available via Tailwind, rarely used directly today) |

**Colour distribution rule observed in the design:** roughly 65% paper, 25% ink, 6% gold, 3%
green, 1% red across a full page view. Gold never covers more than one full-width band; red never
fills more than a category tile or a small icon accent.

### 3.2 Derived colours — **Existing** (computed with `color-mix`)

| Usage in code | Expression | Computed value |
| --- | --- | --- |
| Quiet surface / wash | ink 6% + paper | `#eee9dd` |
| Muted body text (`--muted-foreground`, `text-ink/70`) | ink 70% + paper | `#5e5a54` |
| Soft outline (`--border`) | ink 14% + paper | `#dcd7cc` |
| Input outline (`--input`) | ink 24% + paper | `#c5c1b7` |
| Secondary text on paper (`text-ink/75`, `/80`, `/65`) | ink mixed into paper | `#534f4a` / `#48443f` / `#69655f` |
| Tints on paper (`bg-ink/10`, `/5`, `/[0.03]`) | ink into paper | `#e5e0d5`, `#f0ece3`, `#f5f2ea` |
| Text on ink bands (`text-paper/80`, `/85`, `/65`) | paper mixed into ink | light warm greys on `#1b1714` |
| Backdrop scrim | `bg-ink/60` | 60% ink over whatever is behind |

Opacity modifiers on `ink` / `paper` (e.g. `text-ink/65`, `hover:bg-gold/60`, `border-ink/15`)
are the normal way to derive tones. Do not introduce new hex values for tints.

### 3.3 Semantic mapping — **Existing**

| Semantic token | Maps to | Notes |
| --- | --- | --- |
| `--background` / `--foreground` | paper / ink | `<html>` has `bg-background`; body is `bg-background font-sans text-foreground` |
| `--card`, `--popover` | paper (+ ink text) | |
| `--primary` / `--primary-foreground` | ink / paper | Inverted (dark) primary button |
| `--secondary`, `--muted` | wash | `--secondary-foreground` = ink |
| `--muted-foreground` | ink 70% in paper | |
| `--accent` / `--accent-foreground` | gold / ink | |
| `--destructive` | red | Errors, destructive text |
| `--border` / `--input` / `--ring` | ink 14% / ink 24% / ink | `* { @apply border-border outline-ring/50 }` base layer |
| `--radius` | `0.5rem` | Drives the radius scale |

> The semantic layer is shadcn-shaped, but the storefront mostly uses brand utilities directly
> (`bg-paper`, `text-ink`, `border-ink`, `bg-gold`, `bg-green`, `bg-red`). Both are valid; prefer
> brand tokens for THRIFTED-specific surfaces and semantic tokens when composing shadcn
> primitives.

### 3.4 Contrast (measured from the token values, WCAG 2.x relative luminance)

| Pair | Ratio | WCAG AA (normal text ≥ 4.5) | Typical use |
| --- | --- | --- | --- |
| ink on paper | **16.51** | Pass | Body, headings |
| paper on ink | **16.51** | Pass | Inverted bands, footer, dark buttons |
| ink on gold | **9.97** | Pass | Gold buttons, gold tiles, eyebrow pills |
| gold on ink | **9.97** | Pass | "Step 1", footer headings, "How THRIFTED works" eyebrow |
| green on paper | **4.93** | Pass | "Just landed" eyebrow, Sell dialog eyebrow |
| paper on green | **4.93** | Pass | "Like new" badge, Men/Bags tiles, Denim Drop panel |
| paper on red | **4.79** | Pass | Kids tile, "Kids" label and count |
| red on paper | **4.79** | Pass | Form error text |
| ink/65 on paper | 5.37 | Pass | Small uppercase meta (11px extrabold) |
| ink/70 on paper | 6.35 | Pass | Meta rows, descriptions |
| ink/75 on paper | 7.53 | Pass | Lead paragraphs, secondary copy |
| ink/75 on gold | 5.64 | Pass | Sell band eyebrow, footnote |
| ink/80 on gold | 6.43 | Pass | Sell band body copy |
| paper/80 on ink | 10.80 | Pass | How-it-works body copy |
| paper/65 on ink | 7.53 | Pass | Footer legal line |
| gold on green | 2.98 | **Fail** | Do **not** put gold text on green; gold is only used as a badge/icon fill with ink text on the green panel |
| red on gold | 2.89 | **Fail** | Avoid red text/icons on gold |
| ink/65 on gold | 4.32 | **Fail** for normal text | Avoid; use `text-ink/75` or darker on gold |
| `--border` (ink/14) on paper | 1.33 | n/a (non-text) | Soft card outlines — never used as the only visual boundary for controls; interactive controls always use 2px ink |
| `--input` (ink/24) on paper | 1.68 | n/a (non-text) | shadcn `--input`; storefront inputs use 2px ink instead |

Rules that follow from this table:

- Text on gold is always `text-ink`. Text on green/red is `text-paper`. Never `text-gold` on
  green or red.
- Small uppercase eyebrows are `font-extrabold` (800) and at least 11px.
- Red text is reserved for errors and heart fills; body copy never uses red.

---

## 4. Typography

### 4.1 Families — **Existing**

Loaded in `app/layout.tsx` with `next/font/google` (self-hosted, `subsets: ['latin']`,
`display: 'swap'`, variable weight).

| CSS variable | Family | Tailwind | Role |
| --- | --- | --- | --- |
| `--font-bricolage` | **Bricolage Grotesque** | `font-display` | All headings, prices, logo wordmark, product names, tile titles, drawer title |
| `--font-figtree` | **Figtree** | `font-sans` | Body copy, labels, buttons, navigation, eyebrows, inputs, meta, legal |

`--font-display` falls back to Figtree, then `ui-sans-serif, system-ui`. `--font-sans` falls back
to `ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif`. **Two families, no more.**
Do not add a third typeface, condensed variant or display serif.

### 4.2 Weights actually used — **Existing**

`400` (body default) · `500` `font-medium` · `600` `font-semibold` · `700` `font-bold` ·
`800` `font-extrabold`. Bricolage is almost always **800** (occasionally **700** for product
names); Figtree carries 500–800 for UI copy. **900 is not used.** Never go below 500 for UI
labels, never below 400 for body.

### 4.3 Type scale and roles — **Existing**

Sizes are Tailwind utilities or arbitrary rem values in the components. Measured hero at 1440px:
`65.6px / 64.288px`, tracking `-2.296px`.

| Role | Family | Weight | Class (as written) | Size | Line-height / tracking |
| --- | --- | --- | --- | --- | --- |
| Hero H1 | display | 800 | `text-[2.6rem] sm:text-6xl lg:text-[4.1rem] leading-[0.98] tracking-[-0.035em] text-balance` | 41.6 → 60 → 65.6px | 0.98 / -0.035em |
| Featured H2 ("The Denim Drop") | display | 800 | `text-[2.5rem] sm:text-5xl leading-[0.92] tracking-[-0.03em]` | 40 → 48px | 0.92 / -0.03em |
| Band/section H2 | display | 800 | `text-3xl sm:text-4xl tracking-[-0.02em]` | 30 → 36px | default / -0.02em |
| Section H2 compact ("Shop by category") | display | 800 | `text-2xl sm:text-[1.75rem] tracking-[-0.02em]` | 24 → 28px | default / -0.02em |
| Dialog H2 | display | 800 | `text-2xl sm:text-3xl tracking-[-0.02em]` | 24 → 30px | — |
| Drawer title | display | 800 | `text-xl tracking-[-0.02em]` | 20px | — |
| Card title (product) | display | 700 | `text-[17px] leading-snug tracking-[-0.01em]` | 17px | 1.375 / -0.01em |
| Price (card) | display | 800 | `text-xl tracking-[-0.02em]` | 20px | — |
| Price (quick view) | display | 800 | `text-3xl tracking-[-0.02em]` | 30px | — |
| Price (tile/summary) | display | 800 | `text-base sm:text-lg` | 16 → 18px | — |
| Logo wordmark | display | 800 | `text-[22px] sm:text-2xl leading-none tracking-[-0.035em]` | 22 → 24px | 1 / -0.035em |
| Category / menu tile label | display | 800 | `text-lg leading-tight tracking-[-0.01em]` | 18px | 1.25 |
| Step title | display | 800 | `text-xl tracking-[-0.01em]` | 20px | — |
| Hero lead | Figtree | 500 | `text-base sm:text-lg leading-relaxed` | 16 → 18px | 1.625 |
| Body copy | Figtree | 500 | `text-[15px] leading-relaxed` | 15px | 1.625 |
| Eyebrow / kicker | Figtree | 800 | `text-[11px] uppercase tracking-[0.14em]` | 11px | uppercase |
| Meta eyebrow (brand · category) | Figtree | 800 | `text-[11px] uppercase tracking-[0.1em]` | 11px | uppercase |
| Button label | Figtree | 700–800 | `text-sm` / `text-[15px]` | 14–15px | — |
| Input text | Figtree | 500–600 | `text-base` (search) / `text-[15px]` | 16px search, 15px forms | — |
| Small meta | Figtree | 600–700 | `text-xs` | 12px | — |
| Micro label (spec dt, badges) | Figtree | 800 | `text-[10px] uppercase tracking-[0.12em]` | 10px | — |

**Search input is deliberately 16px** (`text-base`) to stop iOS Safari from zooming on focus. Keep
that if you touch the field.

### 4.4 Typographic rules

- Headings are sentence case ("Good clothes. Fair prices.", "Shop by category", "The Denim
  Drop"), never ALL CAPS. Uppercase is reserved for small eyebrows and badges.
- Prices always use `formatPrice()` from `lib/products.ts` → `GH₵ 130` (space after the symbol, no
  decimals, thousands separator via `toLocaleString('en-US')`).
- Sizes use `formatSize()` → `Size L`, `Size EU 42`, `One size`.
- `text-balance` is used on hero and two band headings; `text-pretty` on the hero paragraph,
  `truncate` on card meta and single-line titles. Use `text-balance` for new headings.
- Prices and counts use `tabular-nums` when aligned in rows.
- Body line-height 1.625 (`leading-relaxed`); headings 0.92–1.0. Never set body text below
  14px except uppercase micro-labels (10–13px, weight 800, with tracking).
- Font smoothing: `antialiased` on `<body>`.

---

## 5. Spacing

**Base unit:** 4px (Tailwind v4 default `--spacing: 0.25rem`). **Existing.**

| Rhythm | Values in the code |
| --- | --- |
| Page container | `max-w-6xl` (1152px), centred, `px-4` (16px) below `sm`; `sm:px-6` (24px) from 640px |
| Announcement bar | height `h-9` (36px) |
| Sticky header | logo/search/actions `py-2.5` mobile, `md:py-0`, `md:h-16` rows; nav row `md:h-11`; total measured **120px** |
| Hero | `pb-10 pt-7` → `sm:pb-12 sm:pt-10` → `lg:pb-12 lg:pt-11`; grid `gap-8` |
| Categories | `pt-8 sm:pt-10`; tiles `p-3.5 sm:p-4`, `gap-2.5 sm:gap-3` |
| New arrivals | `pt-10 sm:pt-12`; filters `mt-5`; grid `mt-5`, `gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8`; show-more `mt-9` |
| Featured collection | `pt-12 sm:pt-16`; inner card padding `px-5 py-8 sm:px-8 sm:py-9 lg:px-10 lg:py-10` |
| How it works | `mt-14 sm:mt-16`; inner `py-10 sm:py-12`; steps `gap-8 sm:gap-6`, top rule `pt-5` |
| Sell band | `py-9 sm:py-10`; flex `gap-6 md:gap-10` |
| Footer | `pt-10 sm:pt-12 pb-24 md:pb-10` — the extra 80px clears the mobile tab bar |
| Common component gaps | 8px (`gap-2`), 12px (`gap-3`), 16px (`gap-4`), 24px (`gap-6`) |

Spacing rules:

- Prefer `gap-*` on flex/grid containers. The codebase does **not** use `space-x-*` in the
  storefront except `space-y-2/2.5/3/4` in vertical lists inside dialogs and footer lists; never
  mix `gap` and `space-*` margins on the same element.
- Do not use arbitrary pixel spacing when a Tailwind step exists (`p-4`, not `p-[16px]`).
- Section vertical rhythm is one of 32/40px (compact), 40/48px (standard), 48/64px (feature
  break). Pick from those; do not invent 37px gaps.
- Touch targets: primary controls are 40–48px high (`h-10` to `h-12`). See §14 for the known
  sub-44px exceptions.

---

## 6. Responsive breakpoints

Tailwind v4 defaults; **only `sm`, `md`, `lg` are used in the storefront.** **Existing.**

| Token | Min width | What changes |
| --- | --- | --- |
| base | 0 | Mobile layout: stacked hero, horizontal snap category scroller, 2-col product grid, bottom tab bar, left drawer menu, icons-only search button |
| `sm` | 640px | Page gutter 16→24px; hero heading 41.6→60px; hero collage photos straighten on hover; category tiles become a 3-col grid; grid gaps widen; header "Sell" button appears; "Saved" text appears next to the heart; search button shows "Search" text; denim tile names appear; featured tiles stagger; sell-band + footer remain stacked |
| `md` | 768px | Full header (logo + centred search + actions, category nav row); bottom tab bar hidden; `main` bottom padding removed; top bar shows payment/pick-up facts; product grid 3-col; how-it-works 3-col; sell band horizontal; footer 12-col grid; saved drawer/quick view changes begin at `sm` |
| `lg` | 1024px | Hero 12-col split; category tiles 6-col; product grid 4-col; featured collection 12-col; top bar shows the extra pick-up line; price display sizes step up (`lg:text-[4.1rem]`) |
| `xl` / `2xl` | 1280 / 1536px | Not used — content stops growing at `max-w-6xl` |

Mobile-first rule: base styles are mobile; larger breakpoints only add. Never write
`md:hidden` on something without a mobile-first reason. Full per-section behaviour is in
[`design/RESPONSIVE_AND_PERFORMANCE.md`](./design/RESPONSIVE_AND_PERFORMANCE.md).

---

## 7. Borders

**Existing.**

| Width | Token/utility | Where |
| --- | --- | --- |
| **2px** | `border-2`, `border-b-2`, `border-t-2`, `border-r-2`, `border-l-2`, `border-y-2`, `divide-x-2`, `divide-y-2` | **Default outline for every interactive surface**: buttons, inputs, tiles, cards' image frame on hover, drawer edges, sheet headers/footers, dialog frames, icon tiles, badges, the sticky header bottom rule and full-bleed band dividers |
| 2px hairline colour | `border-ink/10`, `border-ink/15`, `border-paper/15`, `border-paper/20`, `divide-ink/10` | Inner dividers inside cards, spec tables, saved-drawer totals, footer rule |
| 2px dashed | `border-2 border-dashed border-ink/30` | Empty state container in New arrivals |
| 1px | `border` | Only in the unused `components/ui/button.tsx` and search-thumbnail borders (`border-ink/15`) |
| Outline | `outline: 2px solid var(--ink); outline-offset: 2px` | Global `:focus-visible` ring |

Rules:

- Outlines are **ink** on paper and gold surfaces. On ink surfaces, override to gold
  (`focus-visible:outline-gold`) — as the footer, sell-band CTA, quick-view confirm and saved
  drawer CTA already do.
- Borders are the primary separation device. Do not use blurred shadows or background gradients
  to separate blocks.
- Never remove a 2px border for "cleanliness"; if a surface needs to recede (product card image
  frame at rest) use `border-ink/10` and strengthen to `border-ink` on hover.

---

## 8. Border radii

**Existing** — driven by `--radius: 0.5rem` (`@theme inline`). Computed values verified in-browser.

| Utility | Token | Computed | Used for |
| --- | --- | --- | --- |
| `rounded-md` | `--radius-md` | 6.4px | Condition badges, size pills, nav category buttons, search submit/clear buttons, denim size badge |
| `rounded-lg` | `--radius-lg` | **8px** | **Standard**: buttons, inputs, cards' image frames, category tiles, icon buttons, list items, search field/panel, denim tiles |
| `rounded` | 0.25rem | 4px | Size badge over denim tile photo |
| `rounded-xl` | `--radius-xl` | 11.2px | Hero green panel, featured collection panel, empty-state box, quick-view dialog, sell dialog |
| `rounded-2xl` | `--radius-2xl` | 14.4px | Not used yet — available |
| `rounded-full` | — | 9999px | Pills (eyebrows, condition filters, chips, popular searches), hearts, close buttons, buyer avatar, "From GH₵ 25" badge, saved-count badge |
| `rounded-[8px]` | — | 8px | Icon tiles inside category tiles / mobile menu / logo mark |
| `rounded-[4px]` | — | 4px | Inner photo frames inside polaroids/tiles |
| `rounded-[3px]` | — | 3px | Search suggestion thumbnails |

Rules: panels/dialogs = `rounded-xl`; controls and cards = `rounded-lg`; pills and circular icon
actions = `rounded-full`. Do not introduce `rounded-3xl` or large-radius "soft app" cards.

---

## 9. Shadows

**Existing** — hard, solid, zero-blur offsets in a palette colour. Defined in `@theme`
(`--shadow-hard-sm/base/lg`) plus a few inline values.

| Token / usage | Value | Where |
| --- | --- | --- |
| `--shadow-hard-sm` (`shadow-hard-sm`) | `2px 2px 0 0 var(--ink)` | Logo mark, header "Sell" button, "From GH₵ 25" hero badge, featured "Shop the drop" CTA and denim tiles at rest, mobile-menu "Sell with THRIFTED" button, mobile tab bar centre "Sell" tile, quick-view close button and primary CTA, sell-dialog primary/"Done" buttons, saved-drawer CTAs, "Show more" + "Clear filters", and the pressed state of category tiles (`active:shadow-hard-sm`) |
| `--shadow-hard` (`shadow-hard`) | `4px 4px 0 0 var(--ink)` | Hero primary CTA, hero green panel, hero rear polaroid, category tiles on hover, search field on focus, search suggestions panel |
| `--shadow-hard-lg` (`shadow-hard-lg`) | `6px 6px 0 0 var(--ink)` | Featured collection panel, hero front polaroid, quick-view dialog, sell dialog |
| inline gold offset | `shadow-[3px_3px_0_0_var(--gold)]` | Search field **at rest**; it becomes `shadow-hard` on focus |
| inline paper offset | `shadow-[4px_4px_0_0_var(--paper)]` | "Start selling" CTA on the gold band (ink button, paper shadow) |
| inline sheet offsets | `shadow-[6px_0_0_0_var(--ink)]` (menu) / `shadow-[-6px_0_0_0_var(--ink)]` (saved drawer) | The 6px block behind the drawer edge |

**Press rule:** a hard-shadowed button moves by exactly the shadow offset and drops the shadow:
`active:translate-x-1 active:translate-y-1 active:shadow-none` (4px shadow →
`translate-x-1 translate-y-1`) or `active:translate-x-0.5 active:translate-y-0.5` (2px shadow).
Hearts use `active:scale-95`. This "physical key" press is the most recognisable interaction
detail in THRIFTED.

**Never:** blurred drop shadows, coloured glows, `backdrop-blur` glass panels, multiple stacked
shadows, or shadows without a matching pressed state.

---

## 10. Signature texture — market stripes

**Existing.** `@utility kente-stripes` in `app/globals.css` draws a 60px-period repeating
horizontal gradient:

`gold 12px → ink 4px → green 20px → ink 4px → red 16px → ink 4px`

Used **three times**, always 12px tall (`h-3`) and always as a border/trim, never as a background:

1. Bottom edge of the green "New drop" panel in the hero (`border-t-2 border-ink` on top).
2. Top edge of the green Featured Collection panel (`border-b-2 border-ink` below).
3. Top edge of the footer (full-bleed, no border).

Rules: keep it to trim height 12px, never repeat it inside a card, never animate it, never use it
as a full-section background or on text. It is the "market signage" accent that makes THRIFTED
recognisable — use it sparingly so it stays a signature.

---

## 11. Iconography

**Existing.** `lucide-react` only (`components.json` `iconLibrary: "lucide"`). No emoji as icons,
no second icon set, no hand-drawn SVG illustrations (the only hand-authored SVG is the app icon).

| Size | Class | Where |
| --- | --- | --- |
| 14px | `size-3.5` | Tag icon in pills, MapPin in card meta, star in seller rating, X in filter chips, ArrowRight in small text buttons |
| 16px | `size-4` | Arrows in CTAs, Search in submit, SlidersHorizontal, ChevronDown, CircleAlert, MapPin/Clock in footer |
| 18px | `size-[18px]` | Hearts in header/card (with `strokeWidth={2.25}`), star in logo mark (filled, `strokeWidth={0}`), tag in mobile tab bar |
| 20px | `size-5` | Category tile icons (`strokeWidth={2.25}`), menu/close icons, tab bar icons, search field icon |
| 24px | `size-6` | Empty-state heart |

Default stroke width 2; set `strokeWidth={2.25}` for chunky tile/heart icons and `0` for filled
stars. Icons in coloured tiles are `aria-hidden="true"` and sit on a contrasting chip (e.g.
gold chip with ink icon, paper chip with green icon). Decorative icons are always
`aria-hidden`; icon-only buttons need `aria-label`. Icon-only buttons are 40–48px squares
(`size-10`, `h-12 w-12`).

---

## 12. Product photography guidelines

**Observed in the current assets (`public/products/*.webp`, 14 files).** Product shots are
single-garment photographs on neutral walls or hangers, natural light, soft shadows, centred,
no text overlays, no collage. They are rendered in a **4:5 portrait frame** with
`object-cover`, usually on a warm-paper frame with a 2px ink outline. Hero uses the same images
inside rotated paper frames. Card image container background is `bg-ink/5` / `bg-ink/10` so
letterboxing never flashes white.

**Guidelines for new photography (recommended, not enforced by code):**

- 4:5 portrait, at least 800×1000px, exported as WebP (AVIF acceptable where the pipeline
  supports it), keep files under ~120 KB each. Current assets are `.webp`.
- One garment per image; full garment in frame with a small margin; no model faces required.
- Neutral backdrop (plain wall, door, sheet) in warm white/grey/beige or a muted colour that
  does not clash with gold/green/red.
- Even, natural daylight; avoid heavy filters, HDR, vignettes, or pure-white studio cutouts.
- Show honest condition: stains, fading and repairs must be visible (product copy already
  mentions small marks). Do not retouch flaws.
- Square or landscape crops are not used by the card grid; if a landscape shot is needed (quick
  view uses the same asset in a 16:10 frame on mobile and a tall left column on desktop), the
  4:5 original still crops acceptably via `object-cover`.
- Alt text describes the garment as seen ("90s Nike colourblock windbreaker"); hero adds colour
  detail ("in red and navy"). Search thumbnails use `alt=""` because the name sits beside them.

---

## 13. Layout principles

- **One container:** `mx-auto max-w-6xl px-4 sm:px-6`. Sections do not invent their own widths.
- **Full-bleed bands for mood shifts:** How it works (ink), Sell band (gold), Footer (ink);
  everything else is on paper. Band boundaries use 2px ink rules (`border-y-2` / `border-b-2`).
- **Vertical flow of the homepage (Existing):** announcement strip → sticky header + category
  nav → Hero → Shop by category → New arrivals (search/filter/sort/grid) → Featured Collection
  (Denim Drop) → How it works (ink band) → Sell band (gold) → Footer (ink, striped) → fixed
  mobile tab bar → overlays (quick view, saved drawer, sell dialog, mobile menu).
- **Hero:** text column left, photo collage right. At `lg`, 12-col grid split 6/6; below `lg`
  the collage stacks under the copy with a capped width (`max-w-[25rem]`).
- **Product grid:** 2 cols mobile → 3 `md` → 4 `lg`, consistent 4:5 media, text block under
  image in fixed order: brand · category → name → price + size chip → location · listed.
- **Featured collection:** green panel with copy on the left (5/12) and three staggered product
  tiles on the right (7/12).
- **Density:** generous section spacing, tight in-card rhythm. Cards are not boxed in paper with
  borders at rest — the *image* is the framed object; the text sits directly on paper.
- **Overlays** replace navigation: quick view (product detail), saved drawer (right sheet), sell
  dialog (form), mobile menu (left sheet). There are no separate routes today.

---

## 14. Component design principles

Full inventory and per-component specs live in [`design/COMPONENTS.md`](./design/COMPONENTS.md).
The rules that produce them:

1. **Every interactive control is a 2px ink-outlined shape** with a paper, gold, ink, green or
   red fill. No borderless "ghost" buttons except inline text links.
2. **Buttons carry a hard shadow and a pressed state**, or they are inline text links with a
   2px underline that turns gold and 3px on hover.
3. **State is shown, not implied:** active category = `bg-ink text-paper` (`aria-pressed` /
   `aria-current`); selected filter chip = gold; saved = filled red heart (`aria-pressed` +
   descriptive `aria-label` including counts where relevant); validation error = red text with
   `aria-invalid` + `aria-describedby`.
4. **One primary action per surface.** Hero: "Shop new arrivals" (ink). Featured: "Shop the
   drop" (gold on green). Quick view: "Buy with MoMo · price" (ink). Sell dialog: "Send listing
   request" (ink). Sell band: "Start selling" (ink with paper shadow).
5. **Dialogs and sheets** use `@base-ui/react/dialog` — backdrop `bg-ink/60`, fade 200ms, sheet
   or scale-in 200–300ms, 2px ink frame, hard shadow, a 40px close button, `Dialog.Title` and
   either a visible or `sr-only` `Dialog.Description`.
6. **Cards are not clickable wholes** — the image opens quick view, the heart saves, the title
   opens quick view. Each action is its own labelled button.
7. **Empty states are designed, not blank:** dashed bordered box with a display headline, a
   helpful sentence and a recovery action (clear filters; browse new arrivals).
8. **Copy is plain and local:** GH₵, MoMo, pick-up, cedis, Kantamanto, "pieces" not "products".
   Numbers use `tabular-nums`.

---

## 15. Responsive design rules

- Design at **360–390px** first; test 320, 375, 390, 640, 768, 1024, 1280, 1440.
- At 390px the page must have **no horizontal overflow** (verified: `scrollWidth === innerWidth`).
- The mobile bottom tab bar (`md:hidden`, measured 77px tall) requires `pb-20 md:pb-0` on
  `<main>` and `pb-24 md:pb-10` on the footer so content is never hidden. Add
  `pb-[env(safe-area-inset-bottom)]` to bars that touch the bottom edge.
- Sticky header is 120px tall at every breakpoint; `html { scroll-padding-top: 7rem }` and
  `scroll-mt-[7.25rem]` / `scroll-mt-[6.5rem]` on anchor targets compensate. If the header gets
  taller, update those offsets.
- Tables/dense rows are not used on mobile; dialogs become near-full-width
  (`w-[calc(100vw-1.5rem)]`, `max-h-[min(94dvh,46rem)]`) and sheets use `min(88vw,22rem)` /
  `min(92vw,26rem)`.
- Only `sm` / `md` / `lg` breakpoints exist in the storefront; if you need a new one, justify
  it in the PR.

---

## 16. Dark-mode principles

**Status: not implemented.** `viewport.colorScheme` is `'light'`, `:root` sets
`color-scheme: light`, `<html>` is `bg-background` (= paper) and there is **no** `.dark` block,
no `dark:` utility in the storefront, and no theme toggle or persistence. The screenshot
references are light-only.

Principles for when dark mode is authorised (full proposal in
[`design/DARK_MODE.md`](./design/DARK_MODE.md)):

- Preserve the identity: warm charcoal (never pure black), cream text, the same mustard gold,
  slightly lifted green/red for contrast, 2px cream outlines, and hard offset shadows that mirror
  the light theme (cream offsets on charcoal — see `design/DARK_MODE.md`).
- Do not invert the light theme. In dark mode `paper`/`ink` stop being simple opposites because
  gold buttons and green/red tiles rely on dark text, and "ink bands" are already dark. A dark
  theme requires role tokens (`background`, `surface`, `surface-raised`, `inverse-surface`,
  `foreground`, `line`, `accent-foreground`, `on-status`) and a component migration — see
  DARK_MODE.md.
- Product photography is never inverted or filtered; keep the paper photo frame as a light
  "print" on the dark surface, or use the raised surface frame.
- Theme choice must be persisted so there is no flash of the wrong theme (cookie read on the
  server or a pre-paint script — see DARK_MODE.md).
- Do not ship a half-themed dark mode: dialogs, drawers, inputs, badges and focus rings must
  all be covered and contrast-checked.

---

## 17. Animation principles

**Existing motion is subtle and CSS-only**: colour transitions (150–200ms), a small hover lift
on category/denim tiles, a 1.04–1.05 image zoom on hover (500ms ease-out), polaroid photos
straightening from ±2–3° to 0° (300ms), dialog fade/scale (200ms) and drawer slide (300ms),
and press-down translation on shadowed buttons. **There are no keyframe animations, no entrance
animations, no parallax and no scroll hijacking.**

Rules for new motion (details in [`design/ANIMATION_GUIDE.md`](./design/ANIMATION_GUIDE.md)):

- Keep durations in the existing set: **150 / 200 / 300 / 500ms**. Nothing slower except a
  deliberate image fade.
- Transforms and opacity only. Never animate layout properties (`width`, `height`, `top`,
  `margin`) or `box-shadow` continuously.
- Motion is feedback for an action (press, hover, open, close) or state change — never
  ambient decoration or infinite looping (spinners excepted while waiting on user-initiated
  work).
- Honour `prefers-reduced-motion`: the scroll helpers in `storefront-context.tsx` already do;
  new CSS motion must add `motion-reduce:` variants or the global reduced-motion rule proposed
  in the Animation Guide.

---

## 18. Accessibility requirements

**Implemented today (verified in source unless noted):**

- `<html lang="en-GH">`; landmarks: `<header>`, `<main>`, `<footer>`, `<nav aria-label>`,
  `<section aria-labelledby>` with matching heading IDs.
- Skip link: "Skip to new arrivals" — visually hidden until focused, gold pill at top-left,
  `z-[60]`.
- Global `:focus-visible` outline: 2px solid ink, 2px offset, applied to `a, button, input,
  select, textarea, summary, [tabindex]`. Gold override on ink surfaces in footer, sell band,
  quick-view confirm and saved-drawer CTA.
- Toggles use real button semantics: `aria-pressed` (category tiles, hearts, condition filters),
  `aria-current="true"` (active nav item / menu item in mobile sheet).
- Search is a full combobox pattern: labelled input (`sr-only` label), `role="search"` form,
  `role="combobox"`, `aria-expanded`, `aria-autocomplete="list"`, `aria-controls`,
  `aria-activedescendant`, `role="listbox"` + `role="option"` with `aria-selected`, ArrowUp/Down
  navigation, Enter/Escape handling, IME composition guard (`isComposing` / `keyCode 229`).
- Live region: result count uses `aria-live="polite"`.
- Dialogs: Base UI Dialog supplies focus trap, Esc to close, scroll lock, `Dialog.Title` /
  `Dialog.Description` wiring and backdrop click; close buttons have `aria-label`s.
- Forms: every field has a visible `<label htmlFor>`, inputs are 44px (`h-11`), errors are
  announced via `aria-invalid` and `aria-describedby`, error text uses red at 4.79:1 and an
  icon, `noValidate` with explicit JS validation.
- Decorative icons `aria-hidden="true"`; product images have descriptive alt; search thumbnail
  images use `alt=""` because the name is adjacent.
- `::selection` is gold with ink text; reduced-motion is respected for programmatic smooth
  scrolling.

**Known gaps / not verified (do not claim compliance):**

- No automated accessibility audit (axe/Lighthouse) or screen-reader testing has been run. No
  test framework is installed.
- **Tap targets below 44px:** header category nav buttons `h-8` (32px), condition filter pills
  `h-9` (36px), filter-chip remove buttons `size-6` (24px), search submit `h-9` (36px), close
  buttons `size-10` (40px), saved-count badge. Recommended: 44px hit area via padding or a
  pseudo-element.
- **Reduced motion is partial:** `MobileTabBar` Home scrolls smoothly without checking
  `prefers-reduced-motion`, and CSS transitions/hover transforms have no
  `motion-reduce` handling.
- **Focus colour on ink surfaces:** the global ring is ink; only some ink-surface controls
  override to gold. Any new control on an ink/green/red surface must add
  `focus-visible:outline-gold` (or paper).
- **Contrast:** the measured ratios in §3.4 pass for the pairs listed. `gold on green` (2.98) and
  `red on gold` (2.89) fail and must not be used for text. `text-ink/65` on gold (4.32) is used
  nowhere for essential text except small labels — avoid it.
- **Dark mode** is absent, so there is no dark-mode contrast verification.
- `aria-live` result count reads "Showing X of Y items" — good — but the filter-chip row and
  empty-state changes are not themselves announced beyond that.
- Nameless `span`-based badges rely on colour (e.g., condition "Like new"/"Great"/"Good" include
  text, so not colour-only — keep accompanying text on any new status badges).

**Requirements for new work:** semantic element first; label every control; visible focus;
4.5:1 text contrast; 44×44px touch targets on mobile; announce async changes; never remove an
outline without a replacement; respect reduced motion; test keyboard-only.

---

## 19. Performance requirements

**Implemented today:**

- `next/image` with `fill` + explicit `sizes` + `object-cover` for every product/hero/dialog
  image; AVIF/WebP output is handled by Next's image optimiser; source assets are already
  `.webp`.
- `priority` only on the hero jacket and the first two product cards (`index < 2`).
- Two self-hosted variable Google fonts with `display: 'swap'` and `latin` subset only.
- Single client provider; filtering/sorting computed with `useMemo` over 14 local products;
  pagination shows 8 cards, "Show N more" adds 8.
- No animation library; `tw-animate-css` is imported in `globals.css` but no `animate-*`
  classes are used in the storefront.
- `@vercel/analytics` is only rendered when `NODE_ENV === 'production'`.
- Baseline security headers in `next.config.mjs` (nosniff, referrer policy, permissions policy,
  HSTS).

**Measured lab baseline (dev server, localhost, headless Chromium, 390×844, single run, 2026-12-25):**

| Metric | Result | Caveat |
| --- | --- | --- |
| TTFB | 70.9 ms | Local dev server — not representative of production network |
| FCP | 168 ms | Dev mode, uncompiled assets served locally |
| LCP | 168 ms (element: `<img>` `/products/nike-windbreaker.webp`) | Hero image is the LCP; it has `priority` |
| CLS | 0.0 (no entries) | Fixed aspect-ratio media prevents shift |
| React hydration (Root) | ~75 ms (dev, dev-overlay included) | Dev-only instrumentation |

**These numbers are not production measurements and no low-end Android device has been tested.**
See [`design/RESPONSIVE_AND_PERFORMANCE.md`](./design/RESPONSIVE_AND_PERFORMANCE.md) for the
budget-Android rules, image `sizes` inventory, bundle guidance and the testing checklist.

**Requirements for new work:** never ship an image without `sizes` + dimensions/aspect ratio;
never add `priority` beyond the first meaningful viewport image; no new font families; no
moment.js/lodash/full icon packs; keep the client boundary as low in the tree as possible; run
the production build and `agent-browser vitals` after performance-sensitive changes.

---

## 20. Correct and incorrect examples

### Colour

```tsx
// ✅ Correct — brand tokens, flat fills, ink text on gold, paper text on green
<button className="h-10 rounded-lg border-2 border-ink bg-gold px-3.5 text-sm font-extrabold text-ink shadow-hard-sm">
  Sell
</button>

// ❌ Incorrect — arbitrary hex, gradient, blurred shadow, semibold label
<button className="rounded-full bg-gradient-to-r from-yellow-400 to-amber-500 px-4 py-2 text-sm font-semibold text-white shadow-lg">
  Sell
</button>
```

### Borders, radius, shadow

```tsx
// ✅ Correct — 8px radius, 2px ink outline, hard 2px shadow, pressed state
<button className="h-11 rounded-lg border-2 border-ink bg-paper px-5 font-extrabold text-ink shadow-hard-sm transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none">
  Show more
</button>

// ❌ Incorrect — no outline, 16px radius, blurred shadow, no press feedback
<button className="h-11 rounded-2xl bg-white px-5 font-semibold shadow-md hover:shadow-lg">
  Show more
</button>
```

### Typography

```tsx
// ✅ Correct — display font 800, tight tracking, sentence case
<h2 className="font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">
  New arrivals
</h2>

// ❌ Incorrect — body font for a heading, ALL CAPS, wide tracking, new family
<h2 className="font-serif text-2xl font-black uppercase tracking-widest">
  NEW ARRIVALS
</h2>
```

### Status badges

```tsx
// ✅ Correct — existing mapping: Like new = green, Great = gold, Good = paper
<span className="rounded-md border-2 border-ink bg-green px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.06em] text-paper">
  Like new
</span>

// ❌ Incorrect — gold text on green (2.98:1) and a pill radius
<span className="rounded-full bg-green px-2 py-0.5 text-[11px] font-bold text-gold">
  Like new
</span>
```

### Layout

```tsx
// ✅ Correct — shared container and mobile-first grid steps
<section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-12">
  <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4" />
</section>

// ❌ Incorrect — new width, desktop-first hiding, ad-hoc spacing
<section className="mx-auto max-w-7xl px-6 pt-[37px]">
  <div className="grid grid-cols-4 gap-5 max-md:grid-cols-2" />
</section>
```

### Motion

```tsx
// ✅ Correct — short transform/colour transition with a reduced-motion escape hatch
className="transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-hard active:translate-y-0 active:shadow-hard-sm motion-reduce:transition-none motion-reduce:hover:translate-y-0"

// ❌ Incorrect — infinite decoration, slow parallax, layout animation
className="animate-bounce transition-all duration-1000 hover:scale-110 hover:rotate-3"
```

### Content honesty

```tsx
// ✅ Correct — label simulated behaviour
<p className="mt-3 text-xs font-semibold text-ink/65">Prototype demo — nothing was sent or stored.</p>

// ❌ Incorrect — inventing a verified seller, live stock or a payment success
<p>Payment confirmed. Your order #4821 is on its way.</p>
```

---

## 21. Current implementation facts, conflicts and limitations

Recorded so no agent "fixes" the wrong thing or documents fiction as fact.

1. **This repository is a front-end prototype.** There is no Supabase client, Firebase, API
   route, database schema, auth, admin area or payment SDK in the codebase. `lib/products.ts`
   is a static list of 14 products with seller names, ratings and sales counts. Search, filters,
   saved items and the sell form all work in React state only and reset on reload. Saved items
   are **not** persisted (no localStorage, no database) — by design for this prototype.
2. **Payment copy conflicts with the stated business rule (cash on delivery only).** The
   implemented UI still contains MoMo/card claims: top bar "Pay with MoMo or card", footer
   "Mobile Money (MTN, Telecel, AT) / Visa & Mastercard / Cash on pick-up", How it works step 2
   "Mobile Money, card, or cash on pick-up. Your money is held until the piece is in your
   hands.", the quick-view button "Buy with MoMo · GH₵ X" and its simulated "Reserved for 15
   minutes / We sent a MoMo prompt" panel (labelled "Prototype demo — no real payment was
   taken."), and the sell band "get paid on MoMo". These are **copy and simulated UI only** —
   no payment code exists. They should be reconciled with the COD-only rule when content work
   is authorised; this design-system task deliberately did not edit them.
3. **Seller-related UI exists but seller activation is not authorised.** Product data includes
   sellers and the quick view renders a seller card with a "Verified" pill and statistics.
   "Every seller is verified" (How it works) and "Sorted, washed and photographed by sellers
   across Ghana" (New arrivals) are unverified claims in this single-vendor prototype. Do not
   extend them, do not build seller onboarding/verification, and do not present these fields as
   validated data.
4. **Dark mode is not implemented** (see §16 and `design/DARK_MODE.md`).
5. **`components/ui/button.tsx` exists but is unused.** It is the shadcn `base-nova` button
   (1px borders, `ring-3` focus, `dark:` classes, 8–9px sizes) and does not match the
   storefront's 2px hard-shadow button language. Do not import it into storefront UI without
   restyling; prefer the inline button patterns documented in `design/COMPONENTS.md`.
6. **No tests, lint or typecheck script are configured** in `package.json` (scripts: `dev`,
   `build`, `start`). Type-checking can be run with `pnpm exec tsc --noEmit`. `tsconfig.tsbuildinfo`
   is generated and git-ignored.
7. **No dark-mode tokens, spacing variables, motion tokens or border variables exist in
   `app/globals.css`**; they are documented as proposals in `design/tokens.css`.
8. **Stock Next.js placeholder assets** (`public/placeholder*`, `icon-*-32x32.png`) are unused
   leftovers from the scaffold.

---

## 22. Governance

- **Runtime tokens:** `app/globals.css` (`:root`, `@theme inline`, `@theme`, `@utility`). Change
  tokens there first, then update `design/tokens.css` and the tables in this document.
- **Fonts:** `app/layout.tsx` only. Adding a family requires updating §4 and this file's
  "Companion documents" is not enough — update `design/tokens.css` too.
- **Components:** add to `components/storefront/` and document in `design/COMPONENTS.md` under
  **Existing** with purpose, variants, states, responsive behaviour, accessibility and example.
  Proposed components stay in the **Proposed** section until implemented.
- **Do not overwrite `AGENTS.md` or these documents** from inside an unrelated feature task;
  amend the relevant section and note the change in your PR description.
- **Verification before documenting a change:** extract values from code (or computed styles),
  never guess; label proposals; never claim a11y/performance compliance without a check.
