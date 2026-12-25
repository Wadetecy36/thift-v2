# THRIFTED — Visual reference guide

This guide describes the THRIFTED homepage as it exists today, referencing the reference captures
stored in [`design/reference/`](./reference/). It is a companion to `DESIGN_SYSTEM.md` (rules and
values) and `design/COMPONENTS.md` (per-component behaviour).

> **About the screenshots.** No user-supplied screenshot files were present in the repository or
> workspace when this guide was written. To document the *actual* design instead of guessing from
> memory, three reference captures were taken from the running implementation (`pnpm dev` at
> `http://localhost:3000`) on 2026-12-25 in light mode. They are documentation assets only; the
> app does not serve them and they should not be imported into components. If the homepage layout
> changes, recapture them and update this file.

| Reference | File | Viewport | Image size | File size | Notes |
| --- | --- | --- | --- | --- | --- |
| Desktop hero (above the fold) | [`design/reference/desktop-hero.png`](./reference/desktop-hero.png) | 1440 × 900 | 1440 × 900 | 336 KB | Header + hero + top of Category tiles |
| Desktop full page | [`design/reference/desktop-full.png`](./reference/desktop-full.png) | 1440 × 900, full page | 1440 × 3767 | 1.7 MB | Entire homepage, light mode |
| Mobile full page | [`design/reference/mobile-full.png`](./reference/mobile-full.png) | 390 × 844, full page | 390 × 6144 | 844 KB | Entire homepage; see the fixed-bar note below |

**Capture notes**

- Colour scheme: light. The app does not implement dark mode; `prefers-color-scheme: dark` has no
  effect (see `DARK_MODE.md`).
- The mobile full-page image is 6,144px tall (the DOM height measured 6,103px); the difference is
  screenshot rounding. The desktop full-page image is 3,767px.
- **Fixed-element artifact:** in `mobile-full.png` the fixed bottom tab bar appears about 770px
  down the image (the bottom of the initial 844px viewport), overlapping the hero collage. On a
  real device or in a live browser it stays pinned to the bottom of the screen. This is a
  full-page screenshot artifact, not a layout bug.
- The reference captures show the **default state** only (no filters, nothing saved, no dialog
  open, search closed, light theme). Overlays, search suggestions, active filter chips, empty
  states, form errors and hover/pressed states are documented from code in
  `design/COMPONENTS.md`; they are not in these images.
- The product photos shown are the 14 real files in `public/products/*.webp`; seller names,
  ratings and sales counts are static prototype data in `lib/products.ts` (see
  `DESIGN_SYSTEM.md` §21).

---

## 1. Desktop layout (≥1024px, reference 1440×900)

A single centred column (`max-w-6xl` = 1152px) on a warm cream (`#fbf6ea`) canvas, read top to
bottom as a sequence of horizontal bands separated by 2px ink rules. The design reads like a
printed market flyer or price-tag wall: outlined boxes, flat colour blocks, sticker-like badges
and photos that look pinned on with tape.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ INK STRIP   ● New drops every Friday, 9am    Pay with MoMo or card …     │ 36px, bg-ink
├──────────────────────────────────────────────────────────────────────────┤
│ ☐★ THRIFTED      [🔍 Search jeans, Nike, size L…  Search]   ♡ Saved 0 ✦Sell │ cream, 64px row
│ [All items 14] Women 3  Men 6  Kids 2  Shoes 2  Bags 1   ● Sorted in Accra… │ nav row, 44px
├──────────────────────────────────────────────────────────────────────────┤
│  ⬭ SECOND-HAND, FIRST CHOICE          ┌ green panel ──────────────┐      │
│  Good clothes.                        │ NEW DROP        ┌ From ┐  │      │
│  Fair prices. ▮gold highlighter        │   ┌dress┐ ┌jacket┐ GH₵ 25│      │
│  Hand-picked pre-loved clothes…        │   │-3° │ │ +2°  │        │      │
│  [ Shop new arrivals ↓ ]  How it works │   └─────┘ └──────┘        │      │
│  ● Women, Men & kids / From GH₵ 25 /…  │ ▚▚▚ kente stripes ▚▚▚      │      │
├──────────────────────────────────────────────────────────────────────────┤
│  Shop by category                                         View all items │
│  [All items 14][Women 3][Men 6][Kids 2][Shoes 2][Bags 1]                 │
├──────────────────────────────────────────────────────────────────────────┤
│  ● JUST LANDED                                              [Newest ▾]  │
│  New arrivals                                                            │
│  ☰ Condition [Any condition][Like new][Great][Good]     Showing 8 of 14 │
│  [card][card][card][card]                                                │
│  [card][card][card][card]                 [ + Show 6 more ]              │
├──────────────────────────────────────────────────────────────────────────┤
│  ┌ GREEN PANEL ▚▚▚ stripe ▚▚▚ ─────────────────────────────────────────┐ │
│  │ ⬭ FEATURED COLLECTION   The Denim Drop      [tile][tile][tile]      │ │
│  │ copy + [Shop the drop →]                       staggered            │ │
│  └──────────────────────────────────────────────────────────────────────┘ │
├──────────────────────────────────────────────────────────────────────────┤
│ ██ HOW THRIFTED WORKS   Cheap clothes, zero stress.   ██████████████████ │ ink band
│ ██ Step 1 Find your fit │ Step 2 Pay how you like │ Step 3 Pick up… █████ │
├──────────────────────────────────────────────────────────────────────────┤
│ ▓▓ GOLD BAND  Sell with THRIFTED / Wardrobe clear-out? …  [Start selling]│
├──────────────────────────────────────────────────────────────────────────┤
│ ▚▚▚ kente stripes ▚▚▚                                                    │
│ ██ THRIFTED   SHOP (2 cols)   BUYING & SELLING   PAY YOUR WAY      ██████ │ ink footer
│ ██ Kantamanto · Adum …        How buying works   MoMo / Visa / Cash… ███ │
└──────────────────────────────────────────────────────────────────────────┘
```

**What is visible in `desktop-hero.png` (1440×900):**

- The 36px ink announcement strip sits above the sticky header; the whole header block (strip +
  two-row header) occupies the top 156px of the viewport. Header height alone measured 120px.
- The header's first row is a 3-column grid: logo at left, the search field centred with its
  distinctive **mustard offset shadow at rest** (`3px 3px` gold, becoming a 4px ink shadow on
  focus), and the Saved button (heart + count chip "0"), gold Sell button with a 2px ink hard
  shadow, at right.
- The second header row is the desktop category nav: active "All items 14" is an ink pill with a
  gold count; the other categories are plain text with muted counts; a green dot and "Sorted and
  listed in Accra & Kumasi" is right-aligned.
- Hero left: gold eyebrow pill with a tag icon; the display headline is enormous (measured
  65.6px, weight 800, tight -0.035em tracking, line-height 0.98) in two lines; "Fair prices." has
  a slightly rotated mustard highlighter bar behind its lower half; the supporting paragraph is
  ink at 80%; the primary ink button has a 4px hard shadow and a down arrow; "How it works" is an
  underlined text link; the trust row uses a green dot and `/` separators.
- Hero right: a green panel with a 2px ink outline and 4px hard shadow; "NEW DROP" in cream
  uppercase; two   "polaroid" photo cards (cream paper frame with 6px padding (`p-1.5`), 2px ink
  outline, inner 4px radius): the floral dress is rotated -3° with a 4px shadow, the Nike
  windbreaker +2° with a 6px shadow, each with a small caption row (name + price in Bricolage);
  a mustard "FROM GH₵ 25" circle is rotated -7° at the top; a 12px kente-stripe trim with an ink
  top border runs along the bottom of the green panel.
- The next section ("Shop by category") starts at ~732px in the 900px viewport: heading left,
  "View all items" underline link right, and the top of the six colour tiles is visible.

**What the full-page capture adds (desktop-full.png):**

- All six category tiles: cream "All items", gold "Women", green "Men", terracotta red "Kids",
  gold "Shoes", green "Bags". Each has a 40px icon chip with a 2px ink outline in a contrasting
  colour, a Bricolage 18px label, and a count line ("6 pieces") in a matching contrast colour.
- "New arrivals": green "Just landed" eyebrow, 36px display heading, sort select on the right
  (44px, 2px outline, custom chevron), condition pills row with active ink pill "Any condition",
  "Showing 8 of 14 items" right-aligned, then a **4-column** product grid.
- Product cards are not boxed: each is a 4:5 photo in an 8px-radius frame with a *soft* ink/10
  outline that darkens on hover; condition badge at top-left (here: GOOD = cream, GREAT = gold,
  LIKE NEW = green, all 2px outlined, 6.4px radius); 40px round cream heart button at top-right;
  under the photo: brand + category in 11px uppercase, product name in Bricolage 17px bold,
  price in Bricolage 20px extrabold opposite a bordered size chip ("Size W32"), and a MapPin row
  "Accra · Today, 9:12am" in 12px ink/70.
- "Show 6 more" outline button (cream, 2px ink outline, 2px hard shadow) centred below the grid.
- The Featured Collection is a large green panel with an 11.2px radius, 2px ink outline, 6px hard
  shadow and a top kente-stripe trim: left copy column with gold "FEATURED COLLECTION" pill,
  "The Denim Drop" in 48px display type (line-height 0.92), a paragraph in cream, gold CTA
  "Shop the drop" with 2px hard shadow and "3 pieces · from GH₵ 25"; right column with three
  paper-framed denim tiles, the middle one lifted ~12px and the third lowered ~12px at desktop;
  each has a small size badge over the photo, brand eyebrow, product name and price.
- "How it works" is a full-width near-black band with 2px ink top/bottom edges: gold eyebrow, a
  36px cream display heading, a muted paragraph right-aligned, and three steps each starting with
  a 2px cream/20 top rule; icon chips are 44px, gold-outlined, with `bg-gold/15` fill and gold
  icons; "STEP 1/2/3" labels in gold 12px uppercase; cream titles and `paper/80` body copy.
- The Sell band is a full-width mustard strip with a 2px ink bottom edge: ink eyebrow,
  36px display heading "Wardrobe clear-out? Turn it into cedis.", ink/80 body copy, and a
  near-black CTA "Start selling" with a **paper-coloured** 4px hard shadow at right, plus the
  small bold footnote "Free to list · No fees on your first 5 sales".
- Footer: full-width ink with a 12px kente-stripe trim on top. Left: the logo reversed (cream
  wordmark, gold mark) + paragraph + gold-icon contact lines. Then "SHOP" (a 2-column list of
  the six categories), "BUYING & SELLING" (4 links) and "PAY YOUR WAY" (3 payment lines +
  delivery note). Bottom bar: a `paper/15` 2px rule, muted legal text left and "Made in Accra.
  Good clothes, second time round." right.

---

## 2. Mobile layout (390×844, reference `mobile-full.png`)

At mobile width the same content becomes a single column of stacked bands, with navigation moved
into the bottom tab bar and a drawer, and the category tiles converted to a horizontal scroller.

**Top to bottom:**

1. **Announcement strip** — same 36px ink strip, only the left message ("New drops every Friday,
   9am"); the payment/delivery facts are hidden below `md`.
2. **Header** — two rows inside the cream bar: row 1 has the logo on the left and, on the right,
   the **Saved** control collapsed to its icon + count chip (no "Saved" word) and a 40px outlined
   hamburger menu button (the gold Sell button is hidden below `sm` and lives in the menu). Row 2
   is the full-width search field with its gold 3px offset shadow and a compact dark submit button
   showing only a magnifying-glass icon. No category nav row — that row is `md+` only.
3. **Hero** — eyebrow pill, the 41.6px display headline (still 2 lines, gold highlighter under
   "Fair prices."), paragraph, the ink CTA + underlined "How it works", trust row wrapping onto
   two lines. The green collage panel stacks below, capped at 25rem (400px; it fills the ~358px
   of content width between the 16px gutters at 390) and 344px tall; the "FROM GH₵ 25" badge overlaps the top edge of
   the two photos as on desktop, and the kente trim sits at the panel bottom.
4. **Shop by category** — heading, description and six tiles in a horizontal snap-scrolling row.
   The capture shows "All items", "Women", "Men" and the edge of the "Kids" tile cut off at the
   right, signalling the scroll. Tiles are 140px min-width, 8px radius, 2px ink outline, with the
   same icon chip / label / count structure.
5. **New arrivals** — eyebrow and 30px heading; the sort select drops below the heading block and
   is left-aligned; the condition pills wrap onto two rows (Any condition, Like new / Great,
   Good); "Showing 8 of 14 items" sits on its own line right-aligned; the product grid is
   **2 columns** with 12px column gaps and 28px row gaps. Badges, hearts (40px) and text sit
   inside the narrower cards; long names wrap to 2 lines (e.g. "Vintage Levi's 501 straight
   jeans").
6. **Featured collection** — the green panel becomes a single column: pill, 40px "The Denim
   Drop", paragraph, gold CTA and the "3 pieces · from GH₵ 25" line stacked, then the three denim
   tiles side by side at roughly one-third width each. On mobile only the brand eyebrow, size
   badge and price are shown — the product name is hidden below `sm`, and the tiles are not
   staggered.
7. **How it works** — ink band, stacked heading/paragraph, then the three steps one under another,
   each with its own cream/20 top rule and gold icon chip.
8. **Sell band** — mustard band, stacked copy, ink CTA at left, footnote below.
9. **Footer** — ink with the stripe trim; brand block, then the SHOP list in two columns, then
   BUYING & SELLING, PAY YOUR WAY, legal lines. Extra bottom padding clears the tab bar.
10. **Mobile tab bar** *(live position: fixed to the bottom of the viewport; the full-page capture
    shows it at ~770px as an artifact — see capture notes)* — four equal items on cream with a 2px
    ink top edge: Home, Search, a centre **Sell** button (gold chip with 2px ink outline and a 2px
    hard shadow inside a 36px tile) and Saved with the heart and, when non-empty, a small ink
    count bubble at the top-right of the heart.

**Mobile-first specifics visible in the capture**

- Page gutters are 16px; the horizontal tile scroller deliberately bleeds to the screen edges
  (`-mx-4 px-4`).
- Nothing in the capture overflows horizontally; the page is 390px wide with no sideways scroll
  other than the tile row.
- Type sizes step down only for the hero (41.6px vs 65.6px) and section headings (30px vs 36px);
  body copy stays 15px so it remains readable.
- Every border and hard shadow survives at 390px; nothing collapses into a borderless "mobile
  card" style.

---

## 3. Design anatomy (desktop ↔ mobile)

### 3.1 Header and navigation

| Element | Desktop (`md+`) | Mobile (`< md`) |
| --- | --- | --- |
| Top strip | Ink, 36px; message left, 2–3 service facts right | Ink, 36px; message only |
| Logo | Gold 40px tile with ink star + 24px cream/ink wordmark, left | Same at 36px + 22px wordmark |
| Search | Centred in row 1 (`max-w-xl`), 48px tall, gold offset shadow, text submit | Full-width row 2, same field, icon-only submit |
| Saved | Heart + "Saved" + count chip (40px) | Heart + count chip only |
| Sell | Gold 40px button, 2px hard shadow | Not in header — inside mobile menu / tab bar |
| Menu | Hidden | 40px outlined hamburger |
| Category nav | Row 2, underline-free text buttons with counts; active ink pill; trust line right | Hidden; categories live in the left drawer and the tile scroller |
| Bottom tab bar | Hidden | Fixed 4-item bar, 77px + safe area |

### 3.2 Hero composition

- Always two parts: copy block and photo collage. At `lg+` a 12-column grid splits 6/6; below
  `lg` the collage sits under the copy, centred with `max-w-[25rem]`.
- The headline's "Fair prices." highlighter is the hero's one coloured emphasis; the gold
  pill and gold "FROM GH₵ 25" badge repeat mustard as the accent — three mustard moments, nothing
  else.
- The collage is a layered stack: green backing panel (with "NEW DROP" label and stripe trim) →
  two rotated polaroid photo cards with hard shadows (rear: 4px, front: 6px) → a rotated gold
  price badge on top. The slight rotations (2°, -3°, -7°) are what make it feel handmade; they
  straighten on hover for the photos.
- The hero is bounded by a 2px ink rule below; no shadow under the section.

### 3.3 Product grid

- 2 / 3 / 4 columns at base / `md` / `lg`. Cards are open (no outer box): the framed photo is the
  object, text sits on the page.
- Media is always 4:5; photos are `object-cover` inside an 8px-radius frame with a soft `ink/10`
  outline that becomes solid ink on hover, plus a 1.04 zoom.
- Fixed text order: `BRAND · CATEGORY` (11px, uppercase, ink/65) → product name (17px Bricolage
  bold) → price (20px Bricolage 800) + size chip (12px, 2px `ink/15` outline, 6.4px radius) →
  pin + "location · listed" (12px ink/70).
- Interactive overlays on the photo: condition badge (top-left) and 40px round heart
  (top-right, cream fill, 2px ink outline, red when saved).

### 3.4 Category tiles

- Six tiles in a fixed order: All items, Women, Men, Kids, Shoes, Bags.
- Colour assignment is deliberate: gold for Women and Shoes; green for Men and Bags; terracotta
  for Kids; cream for All items (which uses a gold icon chip). Gold and green alternate so the
  row reads as a rhythmic colour strip.
- Each tile is a flat colour block with a 2px ink outline and 8px radius; the icon sits in a 40px
  8px-radius chip using the complementary pair from the data table in `COMPONENTS.md` §2.8.
- On desktop the six tiles sit in one row; at `sm` they form 3×2; on mobile they scroll
  horizontally with the fourth tile peeking to hint at more.
- Selected state inverts to solid ink (with a gold icon chip); hover lifts the tile 2px and adds a
  4px hard shadow.

### 3.5 Featured collection

- The only large green surface on the page and the second place the kente stripe appears. It
  reads as a "stall poster": one saturated panel, cream text, one mustard CTA.
- Copy is left, tiles right at `lg`; stacked below. Tiles are mini product cards on paper with the
  same hard-shadow/rotation-free language (but staggered vertically at `sm+`), deliberately
  smaller than the grid cards so the panel remains the hero.
- On mobile the tile names are removed to keep three tiles legible at 95px wide each; brand, size
  badge and price remain.

### 3.6 How it works

- A full-bleed ink band provides a hard tonal break in the middle of the page (the only dark band
  above the footer).
- Three equal steps separated by top rules, numbered "STEP 1/2/3" in gold uppercase rather than
  large numerals — the steps are a real sequence, so numbering is meaningful here.
- Gold icon chips use a tinted gold background (`gold/15`) and gold border, the only place that
  tint appears.

### 3.7 Selling section

- The only full-width mustard band. Deliberately short: eyebrow, one bold sentence, one supporting
  sentence, one button, one footnote.
- The CTA is near-black with a paper-coloured hard shadow — a "cut-out sticker" effect that only
  appears on this band.

### 3.8 Footer

- Ink background, cream text, kente-stripe trim across the full width (its third and last use on
  the page).
- Four-column 12-col grid at `md` (brand 4 / shop 3 / help 2 / pay 3). Column headings are 12px
  gold uppercase eyebrows. Links are cream/85 with a gold hover underline.
- Mobile stacks the columns and pads the bottom to clear the tab bar.

---

## 4. Typography in the reference

- **Bricolage Grotesque** (display, variable) is used wherever the brand "speaks": logo, hero
  headline, every section heading, featured heading, product names, prices, tile labels, drawer
  title and dialog titles. Weight 800 dominates; product names use 700. Tight negative tracking
  (-0.01 to -0.035em) gives the headlines their dense, printed-bill character.
- **Figtree** (sans, variable) carries all reading and UI text: eyebrows (11px, 800, uppercase,
  0.14em tracking), paragraphs (15px/1.625, 500), buttons (14–15px, 700–800), meta (12px, 600),
  chips and counts (12–14px, 700–800), form labels (14px, 800).
- Headings are sentence case; ALL CAPS is reserved for small eyebrows and badges. Prices are
  GH₵ with a space and no decimals.
- No serif, no script, no third family, no italic, no font below 10px.

---

## 5. Colour distribution in the reference

Reading a full desktop page top to bottom (approximate visual share):

| Colour | Share | Where it lands |
| --- | --- | --- |
| Paper `#fbf6ea` | ~60–65% | Page canvas, header, hero, category section, new arrivals, dialogs/sheets, text on ink |
| Ink `#1b1714` | ~20–25% | Almost all text, every outline, header strip, How-it-works band, footer, CTAs, active pills, badges/frames |
| Mustard `#f7b72b` | ~6–8% | Eyebrow pills, "Fair prices." highlighter, price badge, Women/Shoes tiles, logo mark, Sell button, Sell band, CTA on green, active hearts/chips highlights |
| Green `#1e7a4d` | ~4–6% | Hero panel, Denim Drop panel, Men/Bags tiles, "Just landed" eyebrow, "Like new" badges, verification shields, dots |
| Terracotta `#c53d22` | ~1% | Kids tile, filled saved hearts, form errors |

The palette is used in **flat fills and outlines only** — no gradients anywhere; shadows are solid
flat offsets in ink (or paper on the gold band).

---

## 6. Borders and shadows in the reference

- A 2px ink outline is on nearly every interactive or framed object: buttons, inputs, tiles,
  badges, pills, panels, sheets, dialogs, photo frames, icon chips, header bottom edge, section
  bands.
- Lighter 2px rules (`ink/10`–`ink/15`) separate content inside cards; on ink bands the rules are
  `paper/15`–`paper/20`.
- Shadows visible in the capture:
  - Logo mark, gold Sell button, "From GH₵ 25" badge, Denim tiles, "Shop the drop": 2px ink.
  - Search field at rest: 3px **gold**; on focus: 4px ink.
  - Hero CTA, hero green panel, rear polaroid, active category tile: 4px ink.
  - Front polaroid, Denim Drop panel: 6px ink.
  - Sell band CTA: 4px **paper**.
  - Sheets/drawers (not in the captures): 6px ink block along the inner edge.
- Radii: 8px on controls/cards, 11.2px on panels/dialogs, full pills/circles, 4px on inner photo
  frames. Nothing is pill-shaped except pills, hearts, badges and the price disc.

---

## 7. What makes THRIFTED recognisable

A short list another agent can use as a "does this look like THRIFTED?" test:

1. **Warm cream paper + near-black ink, everywhere.** Not white, not grey, not pure black.
2. **Thick 2px ink outlines on almost everything**, including inputs and badges, plus dividers
   that are full 2px rules rather than faint hairlines.
3. **Hard offset shadows, never blurred** — and buttons that physically push into their shadow.
4. **Mustard yellow as a marker pen**, not as a full theme: the highlighter swash under "Fair
   prices.", the rotated price disc, the "Sell" button, the mustard band.
5. **Market green as a stage for features** (the hero collage backing and "The Denim Drop"),
   never as a subtle tint.
6. **A narrow, repeating gold/ink/green/ink/red/ink stripe** (market signage) used only as a
   12px trim in three places.
7. **Rotated "polaroid" product photos** with paper frames and small handwritten-feeling caption
   rows — the hero's signature.
8. **Flat colour-block category tiles** with counts and complementary icon chips; the row reads
   like painted stall boards.
9. **Bricolage Grotesque at 800 with very tight tracking** for display; Figtree for everything
   else. Price is the biggest number on the card; size and condition are always visible.
10. **A print-like rhythm:** paper → colour panel → ink band → mustard band → striped ink footer,
    each separated by a 2px rule, none using gradients, glass or rounded "SaaS" cards.

If a proposed design adds gradients, soft blurred shadows, pill buttons everywhere, 16–24px
rounded cards, muted pastels, a third typeface, emoji icons, or removes the outlines — it has
left the THRIFTED identity.

---

## 8. Mobile vs desktop — quick difference table

| Aspect | Mobile (390) | Desktop (1440) |
| --- | --- | --- |
| Navigation | Header (logo, saved, menu) + search row + fixed bottom tab bar + left drawer | Two-row header with inline category nav; no tab bar |
| Hero | Stacked copy then capped collage; H1 41.6px | 6/6 split; H1 65.6px |
| Category tiles | Horizontal snap scroller (140px tiles, 4th peeking) | 6-column grid in one row |
| Product grid | 2 columns, 12px gap; long names wrap | 4 columns, 16px gap |
| New arrivals controls | Sort drops below heading; pills wrap to 2 rows; count on its own line | Sort top-right; pills in one row; count right-aligned on the filter row |
| Featured panel | Stacked copy, then 3 mini tiles with brand/size/price only, no stagger | 5/7 split, tiles with names, middle lifted / third lowered |
| How it works | 3 stacked steps | 3 columns |
| Sell band | Stacked | Horizontal with CTA right |
| Footer | Stacked columns + extra bottom padding | 12-col grid |
| Slides / dialogs | Left/right sheets nearly full width; dialogs `100vw-1.5rem` with internal scroll | Same sheets (max 22rem / 26rem) and centred dialogs (max 28–48rem) |
| Section rhythm | Tighter tops (32–48px) | Looser tops (40–64px) |
| Touch specifics | 16px search text, 48px search, 44px inputs, 40–48px buttons, safe-area padding | Pointer hover states available |

---

## 9. Not visible in the references (documented from code)

| State / surface | Where documented |
| --- | --- |
| Quick view dialog (default, saved, simulated reservation) | `COMPONENTS.md` §2.17 |
| Saved drawer (empty, populated, totals) | `COMPONENTS.md` §2.18 |
| Sell dialog (form, validation errors, success summary) | `COMPONENTS.md` §2.19 |
| Mobile menu sheet | `COMPONENTS.md` §2.16 |
| Search suggestions, no-results and popular-search panels | `COMPONENTS.md` §2.6 |
| Active filter chips + "Clear all" | `COMPONENTS.md` §2.9 |
| New arrivals empty state | `COMPONENTS.md` §2.9 |
| Hover / pressed / focus states | `COMPONENTS.md` §1 and `ANIMATION_GUIDE.md` |
| Dark mode | Not implemented — see `DARK_MODE.md` |
