# THRIFTED — Component documentation

Verified against the code on 2026-12-25 (`main` @ `1957256`). Every component below is marked:

- **Existing** — implemented and rendered in the storefront today.
- **Existing · unused** — the file exists but nothing imports it.
- **Proposed** — recommended for the future; **not in the codebase**.

Design tokens referenced here are defined in `app/globals.css` and mirrored in
[`tokens.css`](./tokens.css). Overall rules are in [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md).
Class names are quoted from the source so you can copy the exact recipe.

> There is no component test suite and no automated accessibility audit in this repository.
> Accessibility notes describe what the markup *does*, not a certified conformance claim.

---

## 0. Component map

| Component | File | Status |
| --- | --- | --- |
| Storefront shell + skip link | `components/storefront/storefront.tsx` | Existing |
| `StorefrontProvider` / `useStorefront` | `components/storefront/storefront-context.tsx` | Existing (state, no visuals) |
| Announcement bar | `components/storefront/site-header.tsx` | Existing |
| Site header + category nav | `components/storefront/site-header.tsx` | Existing |
| Logo | `components/storefront/logo.tsx` | Existing |
| Search box (combobox) | `components/storefront/search-box.tsx` | Existing |
| Hero + photo collage | `components/storefront/hero.tsx` | Existing |
| Category tiles | `components/storefront/category-tiles.tsx` + `categories.ts` | Existing |
| New arrivals (sort, filters, grid, paging, empty state) | `components/storefront/new-arrivals.tsx` | Existing |
| Product card | `components/storefront/product-card.tsx` | Existing |
| Featured collection + Denim tile | `components/storefront/featured-collection.tsx` | Existing |
| How it works | `components/storefront/how-it-works.tsx` | Existing |
| Sell band | `components/storefront/sell-band.tsx` | Existing |
| Site footer | `components/storefront/site-footer.tsx` | Existing |
| Mobile tab bar | `components/storefront/mobile-tab-bar.tsx` | Existing |
| Mobile menu sheet | `components/storefront/mobile-menu.tsx` | Existing |
| Quick view dialog | `components/storefront/quick-view-dialog.tsx` | Existing |
| Saved drawer | `components/storefront/saved-drawer.tsx` | Existing |
| Sell dialog + form | `components/storefront/sell-dialog.tsx` | Existing |
| `Button` (shadcn base-nova) | `components/ui/button.tsx` | **Existing · unused** |
| Toast, Alert, filter drawer, skeletons, error state, admin UI, checkout | — | **Proposed** |

---

## 1. Shared class recipes (existing, inline)

THRIFTED does not centralise button variants. New UI should copy these recipes verbatim (adjusting
only width/spacing) rather than invent new ones.

### 1.1 Primary — ink button (default action)

```
inline-flex h-12 items-center justify-center gap-2 rounded-lg border-2 border-ink bg-ink
px-5 text-[15px] font-extrabold text-paper shadow-hard transition-transform
active:translate-x-1 active:translate-y-1 active:shadow-none
```
Used by: hero "Shop new arrivals", quick-view "Keep browsing", saved empty-state "Browse new
arrivals". With a 2px shadow (`shadow-hard-sm`) the press moves by 0.5 instead of 1 (`px-4` /
`h-11` / `text-sm` in dialogs and sheets).

### 1.2 Accent — gold button

```
inline-flex h-12 items-center gap-2 rounded-lg border-2 border-ink bg-gold px-5
text-[15px] font-extrabold text-ink shadow-hard-sm transition-transform
active:translate-x-0.5 active:translate-y-0.5 active:shadow-none
```
Used by: header "Sell" (`h-10 px-3.5 text-sm`), featured "Shop the drop" (adds
`focus-visible` inherited), mobile menu "Sell with THRIFTED" (`h-11 w-full text-sm`), saved drawer
"Keep browsing", empty-state "Clear filters" (`h-11 text-sm`), sell dialog "Done".

### 1.3 Outline — paper button (secondary)

```
inline-flex h-12 items-center gap-2 rounded-lg border-2 border-ink bg-paper px-6
text-[15px] font-extrabold text-ink shadow-hard-sm transition-transform
hover:bg-gold/60 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none
```
Used by: "Show N more", icon buttons (Saved, menu, close, heart squares — without the text
padding).

### 1.4 Text link / ghost action

`text-sm font-extrabold text-ink underline decoration-2 underline-offset-4 hover:decoration-gold
hover:decoration-[3px]` (e.g. "View all items", "Clear all", "Cancel request", "How it works"
is `text-[15px] px-2` with the same underline treatment). On ink bands links are
`text-paper/85 hover:text-gold hover:underline focus-visible:outline-gold`.

### 1.5 Button on a gold band

```
inline-flex h-12 items-center gap-2 rounded-lg border-2 border-ink bg-ink px-6
text-[15px] font-extrabold text-paper shadow-[4px_4px_0_0_var(--paper)]
transition-transform focus-visible:outline-gold
active:translate-x-1 active:translate-y-1 active:shadow-none
```
Used only by the Sell band "Start selling".

### 1.6 Condition badge

Shared mapping (duplicated in `product-card.tsx` and `quick-view-dialog.tsx`):

| Condition | Classes |
| --- | --- |
| `Like new` | `bg-green text-paper` |
| `Great` | `bg-gold text-ink` |
| `Good` | `bg-paper text-ink` |

Outer badge: `rounded-md border-2 border-ink px-2 py-0.5 text-[11px] font-extrabold uppercase
tracking-[0.06em]`. Always includes the condition word (never colour alone).

### 1.7 Filter chip (active filter)

```
inline-flex items-center gap-1 rounded-full border-2 border-ink bg-gold py-0.5 pl-3 pr-1
text-sm font-bold text-ink
```
Remove button inside: `grid size-6 place-items-center rounded-full transition-colors
hover:bg-ink hover:text-paper`, `aria-label="Remove filter: …"`.

### 1.8 Eyebrow pill (hero + featured)

```
inline-flex items-center gap-2 rounded-full border-2 border-ink bg-gold px-3 py-1
text-[11px] font-extrabold uppercase tracking-[0.12em] text-ink
```
with a `size-3.5` lucide `Tag` icon.

### 1.9 Eyebrow label (plain)

`text-[11px] font-extrabold uppercase tracking-[0.14em]` — colour depends on surface
(`text-green` on paper, `text-gold` on ink, `text-ink/75` on gold).

### 1.10 Disclaimer text (simulated flows)

`text-xs font-semibold text-ink/65` — e.g. "Prototype demo — nothing was sent or stored."

---

## 2. Existing components

### 2.1 Storefront shell & skip link

- **File:** `components/storefront/storefront.tsx` — **Existing**
- **Purpose:** Root client tree. Provides `StorefrontProvider`, lays out the page regions and
  mounts the four overlays.
- **Structure:** `<div id="top" className="flex min-h-dvh flex-col bg-paper text-ink">` →
  skip link → `SiteHeader` → `<main className="flex-1 pb-20 md:pb-0">` with Hero, CategoryTiles,
  NewArrivals, FeaturedCollection, HowItWorks, SellBand → `SiteFooter` → `MobileTabBar` →
  QuickViewDialog, SavedDrawer, SellDialog, MobileMenu.
- **Skip link:** `href="#new-arrivals"`, `sr-only focus:not-sr-only focus:fixed focus:left-4
  focus:top-4 focus:z-[60] focus:rounded-lg focus:border-2 focus:border-ink focus:bg-gold
  focus:px-4 focus:py-2.5 focus:text-sm focus:font-extrabold focus:text-ink`. Label: "Skip to new
  arrivals".
- **Responsive:** `pb-20` reserves 80px for the mobile tab bar, removed at `md`.
- **Accessibility:** one `<main>`, proper landmark order; skip link appears on first Tab.
- **Example:** mount `<Storefront />` from `app/page.tsx`.
- **Note:** the whole tree is a client component because the provider holds state.

### 2.2 `StorefrontProvider` / `useStorefront`

- **File:** `components/storefront/storefront-context.tsx` — **Existing** (logic, no visuals)
- **Purpose:** Single source of truth for the homepage: search query, category, condition,
  collection, sort, visible count, saved ids, quick-view product, and open/closed state for
  saved drawer, sell dialog and mobile menu.
- **Exports:** `PAGE_SIZE = 8`, `StorefrontProvider`, `useStorefront()` (throws outside provider).
- **Derived state:** `results` (filtered + sorted with `useMemo`), `savedProducts`,
  `quickViewProduct`, `hasActiveFilters`.
- **Sort keys:** `newest` (by `hoursAgo` asc), `price-asc`, `price-desc`.
- **Actions:** `setQuery`, `setSort`, `chooseCategory` (clears collection, scrolls to arrivals),
  `chooseCondition`, `chooseCollection` (clears category/condition/query, scrolls),
  `clearFilter(key)`, `clearAllFilters`, `submitSearch`, `showMore` (+8), `focusSearch` (scroll
  top + focus input), `toggleSaved`, `openQuickView` (closes drawer/menu first), `closeQuickView`,
  `openSaved`, `openSell`, `setSavedOpen`, `setSellOpen`, `setMenuOpen`.
- **Scrolling:** `scrollToArrivals()` scrolls `#new-arrivals` into view with `behavior: 'smooth'`
  unless `prefers-reduced-motion: reduce`, then retries once after 380ms so it works after a sheet
  closes. `focusSearch()` also checks reduced motion.
- **Persistence:** none. Saved items and filters are in-memory only and reset on reload.
- **Accessibility:** none directly; consumers wire ARIA.
- **Example:** `const { results, chooseCategory, toggleSaved } = useStorefront()`.

### 2.3 Announcement bar

- **File:** `components/storefront/site-header.tsx` (first block) — **Existing**
- **Purpose:** Slim ink strip above the header for drop timing and service facts. Not sticky.
- **Variants:** none.
- **Visual styling:** `bg-ink text-paper`; inner `mx-auto flex h-9 max-w-6xl items-center
  justify-between gap-4 px-4 text-xs font-semibold sm:px-6`. Left: gold dot `size-1.5
  rounded-full bg-gold` + "New drops every Friday, 9am". Right: `<ul class="hidden items-center
  gap-5 text-paper/85 md:flex">` — "Pay with MoMo or card", "Free pick-up in Accra & Kumasi"
  (`hidden lg:block`), "Nationwide delivery".
- **Responsive:** facts list hidden below `md`; third fact hidden below `lg`. Height 36px at all
  sizes (measured).
- **Accessibility:** real text, decorative dot `aria-hidden`.
- **Content warning:** "Pay with MoMo or card" conflicts with the COD-only rule — see
  `DESIGN_SYSTEM.md` §21.2.
- **Example:** rendered once above `<header>`.

### 2.4 Site header + category nav

- **File:** `components/storefront/site-header.tsx` — **Existing**
- **Purpose:** Sticky navigation: logo, search, saved count, sell CTA, mobile menu trigger and
  the desktop category nav with counts.
- **Visual styling:** `sticky top-0 z-40 border-b-2 border-ink bg-paper`; inner
  `mx-auto w-full max-w-6xl px-4 sm:px-6`. Layout grid:
  - Mobile: `grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2.5 py-2.5` — logo (row 1 col 1),
    actions (row 1 col 2), SearchBox (row 2, `col-span-2`).
  - `md`: `md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-x-6 md:py-0` — logo `md:h-16`, search
    centred `md:max-w-xl`, actions `md:h-16`, nav `md:col-span-3 md:row-start-2 md:h-11`.
  - Measured total height **120px** at 1440 and at 390.
- **Header "Saved" button:** `relative inline-flex h-10 items-center gap-2 rounded-lg border-2
  border-ink bg-paper px-2.5 font-bold text-ink transition-colors hover:bg-gold/60`. Heart
  `size-[18px]`, filled red when count > 0. Label "Saved" hidden below `sm`. Count chip:
  `grid h-5 min-w-5 place-items-center rounded-md px-1 text-xs font-extrabold tabular-nums`,
  `bg-ink text-paper` when > 0, else `bg-ink/10 text-ink`.
- **Header "Sell" button:** gold recipe (§1.2) with `Tag size-4`, `hidden … sm:inline-flex`.
- **Menu button:** `md:hidden grid size-10 place-items-center rounded-lg border-2 border-ink
  bg-paper text-ink transition-colors hover:bg-gold/60`, `Menu size-5`, `aria-label="Open menu"`.
- **Desktop category nav:** `<nav aria-label="Clothing categories">` only `md:flex`; items are
  `inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-bold transition-colors`,
  active `bg-ink text-paper` (count `text-gold`), inactive `text-ink hover:bg-ink/10` (count
  `text-ink/65`), `aria-current="true"` when active (`category === tile.id && collection ===
  null`). Counts from `categoryCount()`. Trailing trust line: green dot `size-2` +
  "Sorted and listed in Accra & Kumasi" (`text-[13px] font-semibold text-ink/75`).
- **States:** hover gold wash on Saved/menu; active solid ink; pressed on Sell (translate 0.5,
  shadow off); focus ring global (ink on paper, visible).
- **Responsive:** below `md` the category nav is replaced by the mobile menu; below `sm` the
  "Sell" button moves into the mobile menu and "Saved" collapses to an icon + count.
- **Accessibility:** `aria-label` on Saved includes count ("Saved items, 3 saved"); `aria-label`
  on menu; `aria-current` on active nav; icons `aria-hidden`; `<header>` landmark. Category nav
  buttons are 32px tall — below the 44px touch target (desktop-pointer only at `md+`).
- **Note:** the search box is visually centred at desktop but `Saved`/`Sell` order stays
  Saved → Sell → Menu.

### 2.5 Logo

- **File:** `components/storefront/logo.tsx` — **Existing**
- **Purpose:** Brand link back to top.
- **Props:** `tone?: 'ink' | 'paper'` (default `ink`), `className?`, `onClick?`.
- **Visual styling:** `<a href="#top" aria-label="THRIFTED — back to top" class="inline-flex
  shrink-0 items-center gap-2">`. Mark: `grid size-9 sm:size-10 place-items-center
  rounded-[8px] border-2 border-ink bg-gold shadow-hard-sm` with a filled `Star`
  (`fill-ink text-ink`, `strokeWidth={0}`, `size-[18px] sm:size-5`). Wordmark:
  `font-display text-[22px] sm:text-2xl font-extrabold leading-none tracking-[-0.035em]` in
  `text-paper` (footer) or `text-ink` (header / mobile menu).
- **Variants:** `tone="paper"` used in the footer; default in header and mobile menu.
- **States:** focus outline; no hover styling of its own.
- **Responsive:** mark and wordmark step up at `sm`.
- **Accessibility:** accessible name is the full "THRIFTED — back to top".
- **Example:** `<Logo tone="paper" className="…" />`

### 2.6 Search box (combobox)

- **File:** `components/storefront/search-box.tsx` — **Existing**
- **Purpose:** Live product search with suggestions, popular terms, keyboard navigation and a
  no-results state. Writes directly to the provider's `query`.
- **Props:** `inputRef` (from provider), `className`.
- **Visual styling:**
  - Wrapper `<form role="search">`, labelled input (`sr-only` "Search clothes, brands and sizes",
    `id="site-search"`), `type="search"` (native cancel button hidden globally).
  - Input: `h-12 w-full rounded-lg border-2 border-ink bg-paper pl-11 pr-[6.25rem] sm:pr-[6.5rem]
    text-base font-medium text-ink placeholder:text-ink/65 shadow-[3px_3px_0_0_var(--gold)]
    transition-shadow placeholder:text-ink/65 focus:shadow-hard`. Leading `Search size-5`
    (`absolute left-3.5`). Placeholder: "Search jeans, Nike, size L…".
  - Clear button (only when query non-empty): `absolute right-[5.4rem] top-1/2 sm:right-[5.75rem]
    grid size-8 -translate-y-1/2 place-items-center rounded-md text-ink/70 transition-colors
    hover:bg-ink/10 hover:text-ink`, `X size-[18px]`, `aria-label="Clear search"`.
  - Submit button: `absolute right-1.5 top-1/2 inline-flex h-9 -translate-y-1/2 items-center
    gap-1.5 rounded-md bg-ink px-3 text-sm font-bold text-paper transition-colors hover:bg-ink/90
    active:translate-x-0.5 sm:px-3.5` — icon only below `sm`, "Search" text from `sm`.
  - Suggestions panel: `absolute inset-x-0 top-[calc(100%+0.5rem)] z-50 overflow-hidden rounded-lg
    border-2 border-ink bg-paper shadow-hard`. Header row "Matches · N found" (`text-[11px]
    font-extrabold uppercase tracking-[0.12em] text-ink/70`). Up to **4** suggestion rows
    (`MAX_SUGGESTIONS = 4`), each a 40×48px thumbnail (`h-12 w-10 rounded-[3px] border
    border-ink/15 bg-ink/5`), name (`text-sm font-bold truncate`), meta (`brand · category · size`,
    `text-xs text-ink/70`), price in display font. Highlighted row `bg-gold/45`. Footer button:
    full-width gold "See all N results" (`border-t-2 border-ink/10 bg-gold px-4 py-2.5 text-sm
    font-extrabold`).
  - No-results block: "Nothing matches “…” yet" + hint + "Clear search" text link.
  - Empty-query panel (on focus): "Popular right now" + chips from `POPULAR_SEARCHES`
    (`rounded-full border-2 border-ink bg-paper px-3 py-1 text-sm font-bold hover:bg-gold`).
- **States:** closed / open with popular / open with suggestions / open with no matches; active
  suggestion index; pressed submit; clearing. Outside `pointerdown` closes the panel.
- **Keyboard:** ArrowDown opens/advances (wraps), ArrowUp moves back (wraps), Enter opens active
  suggestion or submits and blurs, Escape closes. IME guard:
  `if (event.nativeEvent.isComposing || event.keyCode === 229) return`.
- **Responsive:** full available width; on mobile it drops to its own row beneath logo and
  actions (`col-span-2`), submit collapses to icon.
- **Accessibility:** complete combobox pattern (see `DESIGN_SYSTEM.md` §18) — labelled input,
  `role="search"`, `role="combobox"`, `aria-expanded`, `aria-autocomplete="list"`,
  `aria-controls`, `aria-activedescendant`, `role="listbox"`, `role="option"` +
  `aria-selected`; suggestion buttons use `tabIndex={-1}` and `onMouseDown preventDefault` to
  keep focus; thumbnails `alt=""` because text is adjacent.
- **Limitations:** suggestions are local filter over 14 products (no network, no debounce needed);
  no recent searches; no loading state.
- **Example:** `<SearchBox inputRef={searchInputRef} className="col-span-2 …" />`

### 2.7 Hero

- **File:** `components/storefront/hero.tsx` — **Existing**
- **Purpose:** Above-the-fold pitch and primary CTAs with a rotating "market stall" photo collage.
- **Variants:** none; content is static with two featured products pulled via `getProduct()`
  (`nike-windbreaker`, `floral-dress`) and `MIN_PRICE` computed from the catalogue (currently
  GH₵ 25).
- **Visual styling (left column):**
  - Eyebrow pill (§1.8): "Second-hand, first choice" with tag icon.
  - H1 (`id="hero-heading"`): "Good clothes.<br/>Fair prices." —
    `mt-4 text-balance font-display text-[2.6rem] font-extrabold leading-[0.98]
    tracking-[-0.035em] sm:text-6xl lg:text-[4.1rem]`. "Fair prices." is wrapped in
    `relative isolate inline-block` with a gold highlighter bar:
    `absolute inset-x-[-0.06em] bottom-[0.06em] -z-10 h-[0.4em] -rotate-1 bg-gold` (`aria-hidden`).
  - Lead: `mt-4 max-w-md text-pretty text-base font-medium leading-relaxed text-ink/80 sm:text-lg`.
  - CTAs: "Shop new arrivals" (primary ink button §1.1 with `ArrowDown`) calling
    `chooseCategory('all')`; "How it works" text link `href="#how-it-works"`.
  - Trust row: green dot + "Women, Men & kids" / "From GH₵ 25" / "Pay on pick-up or MoMo" with
    `/` separators (`text-ink/30`), `text-sm font-semibold text-ink/75`.
- **Visual styling (right column, collage):**
  - Green panel: `absolute inset-x-0 bottom-0 top-4 overflow-hidden rounded-xl border-2
    border-ink bg-green shadow-hard`; "New drop" label
    `absolute left-4 top-4 font-display text-xs sm:text-sm font-extrabold uppercase
    tracking-[0.14em] text-paper`; `kente-stripes absolute inset-x-0 bottom-0 h-3 border-t-2
    border-ink`.
  - Front photo (jacket): `absolute right-3 top-8 w-[56%] rotate-[2deg] rounded-lg border-2
    border-ink bg-paper p-1.5 shadow-hard-lg transition-transform duration-300 hover:rotate-0
    sm:right-5 sm:top-10`; inner `aspect-[4/5] rounded-[4px] bg-ink/10` with `next/image fill
    priority sizes="(min-width: 1024px) 320px, 52vw"`. Caption "Windbreaker" + price.
  - Rear photo (dress): `absolute bottom-7 left-2 w-[46%] -rotate-[3deg] … shadow-hard
    transition-transform duration-300 hover:rotate-0`; `sizes="(min-width: 1024px) 250px, 42vw"`,
    **no** `priority`. Caption "Floral dress" + price.
  - Price badge: `absolute left-[36%] top-0 -rotate-[7deg] rounded-full border-2 border-ink
    bg-gold px-4 py-2.5 sm:px-5 sm:py-3 shadow-hard-sm` — "From" (`text-[10px] uppercase
    tracking-[0.14em]`) over `GH₵ 25` (display `text-lg sm:text-xl`).
  - Collage container: `relative h-[21.5rem] sm:h-[26rem] lg:h-[27.5rem]`, wrapper
    `mx-auto w-full max-w-[25rem] lg:col-span-6 lg:max-w-none`.
- **Layout:** `<section aria-labelledby="hero-heading" class="border-b-2 border-ink">`; grid
  `lg:grid-cols-12`, text `lg:col-span-6`.
- **States:** hover straightens each polaroid (300ms); active press on CTA.
- **Responsive:** below `lg` text stacks above the capped collage; H1 41.6 → 60 → 65.6px.
- **Accessibility:** section labelled by H1; decorative stripes/highlight `aria-hidden`; photo
  alts describe garment and colour; CTAs are real button/anchor.
- **Content warning:** trust row says "Pay on pick-up or MoMo" — reconcile with COD-only rule
  when copy is in scope.

### 2.8 Category tiles

- **Files:** `components/storefront/categories.ts` (data), `category-tiles.tsx` (UI) — **Existing**
- **Purpose:** "Shop by category" — six colour-coded tiles that filter New arrivals and show piece
  counts.
- **Data (`CATEGORY_TILES`):**

  | id | Label | Icon | Tile fill | Icon chip | Meta text |
  | --- | --- | --- | --- | --- | --- |
  | `all` | All items | `LayoutGrid` | `bg-paper text-ink` | `bg-gold text-ink` | `text-ink/70` |
  | `women` | Women | `Flower2` | `bg-gold text-ink` | `bg-ink text-gold` | `text-ink/75` |
  | `men` | Men | `Shirt` | `bg-green text-paper` | `bg-paper text-green` | `text-paper` |
  | `kids` | Kids | `Baby` | `bg-red text-paper` | `bg-paper text-red` | `text-paper` |
  | `shoes` | Shoes | `SportShoe` | `bg-gold text-ink` | `bg-ink text-gold` | `text-ink/75` |
  | `bags` | Bags | `Handbag` | `bg-green text-paper` | `bg-paper text-green` | `text-paper` |

- **Tile styling:** `group flex min-w-[8.75rem] snap-start flex-col items-start gap-3 rounded-lg
  border-2 border-ink p-3.5 text-left transition-all duration-150 hover:-translate-y-0.5
  hover:shadow-hard active:translate-y-0 active:shadow-hard-sm sm:min-w-0 sm:p-4`, plus the
  tone class from the table. Icon chip: `grid size-10 place-items-center rounded-[8px] border-2
  border-ink` + tone, icon `size-5` `strokeWidth={2.25}`. Label: `font-display text-lg
  font-extrabold leading-tight tracking-[-0.01em]`. Count: `mt-0.5 block text-xs sm:text-[13px]
  font-semibold` + `tile.metaClass`, rendered "`N` piece(s)".
- **Selected state:** overrides to `bg-ink text-paper shadow-hard`; icon chip
  `border-gold bg-gold text-ink`; meta `text-paper/85`; `aria-pressed={active}`. Active when
  `category === tile.id && collection === null`.
- **Hover / active:** lifts 2px and gains a 4px hard shadow on hover; pressing returns to 0 with
  a 2px shadow. Selected tiles remain ink regardless of hover.
- **Responsive:** mobile is a horizontal snap scroller — `no-scrollbar -mx-4 mt-4 flex snap-x
  gap-2.5 overflow-x-auto px-4 pb-2`; `sm:` becomes `sm:mx-0 sm:grid sm:grid-cols-3
  sm:gap-3 sm:overflow-visible sm:px-0 sm:pb-0`; `lg:grid-cols-6`.
- **Section header:** H2 "Shop by category" (`text-2xl sm:text-[1.75rem]`), subcopy "14 pieces
  landed this week. Tap a category to see what's inside." (uses `PRODUCTS.length`), desktop-only
  "View all items" text link calling `chooseCategory('all')`.
- **Behaviour:** choosing a category clears the collection filter, resets paging and scrolls to
  `#new-arrivals` (smooth unless reduced motion).
- **Accessibility:** buttons with `aria-pressed`; section `aria-labelledby="categories-heading"`;
  icons `aria-hidden`; selected state is conveyed by fill, not colour alone (count/label invert).
- **Note:** `chooseCategory` also scrolls when "All items" is chosen.

### 2.9 New arrivals (section, sort, filters, grid, paging, empty state)

- **File:** `components/storefront/new-arrivals.tsx` — **Existing**
- **Purpose:** The shopping core: filters and lists products from the provider.
- **Section:** `<section id="new-arrivals" aria-labelledby="new-arrivals-heading"
  class="mx-auto max-w-6xl scroll-mt-[7.25rem] px-4 pt-10 sm:px-6 sm:pt-12">`.
  Eyebrow: green dot + "Just landed" (`text-[11px] font-extrabold uppercase tracking-[0.14em]
  text-green`). H2 "New arrivals" (`mt-1.5 font-display text-3xl sm:text-4xl font-extrabold
  tracking-[-0.025em]`). Subcopy `mt-1.5 max-w-md text-[15px] font-medium text-ink/75`.
- **Sort control:** labelled `select#sort-by` (`sr-only` label "Sort items"), native `<select>`:
  `h-11 w-full min-w-[11.5rem] appearance-none rounded-lg border-2 border-ink bg-paper pl-3.5
  pr-9 text-sm font-bold text-ink`, custom `ChevronDown` positioned right. Options: "Newest first"
  (`newest`), "Price: low to high" (`price-asc`), "Price: high to low" (`price-desc`).
- **Condition filter:** `role="group" aria-label="Filter by condition"`; label with
  `SlidersHorizontal`; pills `any` + `Like new` / `Great` / `Good` — `inline-flex h-9 items-center
  rounded-full border-2 border-ink px-3.5 text-sm font-bold transition-colors`, active
  `bg-ink text-paper`, inactive `bg-paper text-ink hover:bg-gold/60`, `aria-pressed`.
- **Result count:** `aria-live="polite"`, `ml-auto text-sm font-bold text-ink/75 tabular-nums` —
  "Showing {visible} of {total} item(s)".
- **Active filter row** (shown when `hasActiveFilters`): label "Filters" (`text-xs font-extrabold
  uppercase tracking-[0.1em] text-ink/65`) + chips (§1.7) for the search query
  (`Search: “…“`), the collection (`The Denim Drop` — hard-coded label), category
  (`CATEGORY_LABELS`), condition; "Clear all" link when more than one filter is active.
- **Product grid:** `mt-5 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3
  lg:grid-cols-4`; `results.slice(0, visibleCount)`; first two cards get `priority`.
- **Show more:** shown when `remaining > 0`, centred `mt-9`; outline button (§1.3) with `Plus`
  — "Show {min(remaining, 8)} more" → `showMore()` adds `PAGE_SIZE` (8).
- **Empty state:** dashed box — `mt-6 rounded-xl border-2 border-dashed border-ink/30
  bg-ink/[0.03] px-6 py-12 text-center`; H3 "No pieces match that yet" (`font-display text-xl
  sm:text-2xl`), message varies by query (`We couldn't find anything for “…” with these filters.`
  vs `Nothing is listed with these filters right now.`) + "Try a different brand, size or
  condition."; gold "Clear filters" button (`h-11 px-5 text-sm`).
- **States:** default, filtered, loading none (instant local filter), empty, show-more.
- **Responsive:** 2 → 3 → 4 columns; filter row wraps; count right-aligns with `ml-auto`.
- **Accessibility:** labelled select; `role=group` + `aria-label` for condition pills; `aria-pressed`
  on pills; chips have descriptive remove labels; live count; heading hierarchy H2 → card H3 →
  empty H3. Filter pills are 36px tall (below 44px target).
- **Known content nit:** the chunk `collection !== null` chip label is hard-coded "The Denim Drop";
  add a map if more collections are introduced. Featured copy says "all under GH₵ 130" while the
  Levi's is exactly GH₵ 130 — see §2.11.

### 2.10 Product card

- **File:** `components/storefront/product-card.tsx` — **Existing**
- **Purpose:** Grid unit for a product: photo, condition, save, identity, price, size, location.
- **Props:** `product: Product`, `priority?: boolean` (default false). Used with
  `priority={index < 2}`.
- **Root:** `<article class="group relative flex flex-col">` (no border, no card background).
- **Media frame:** `relative overflow-hidden rounded-lg border-2 border-ink/10 bg-ink/5
  transition-colors duration-200 group-hover:border-ink`. Image button covers the frame:
  `block w-full`, `aria-label="Quick view: {name}, GH₵ {price}"`; inner
  `span.relative.block.aspect-[4/5].overflow-hidden`; `next/image` `fill`
  `sizes="(min-width: 1024px) 280px, (min-width: 640px) 32vw, 48vw"`, `object-cover
  transition-transform duration-500 ease-out group-hover:scale-[1.04]`.
- **Condition badge:** top-left `absolute left-2.5 top-2.5` with `pointer-events-none`, recipe
  §1.6.
- **Save (heart) button:** `absolute right-2.5 top-2.5 grid size-10 place-items-center
  rounded-full border-2 border-ink bg-paper text-ink transition-colors hover:bg-gold
  active:scale-95`; `Heart size-[18px] strokeWidth={2.25}`, `fill-red text-red` when saved;
  `aria-pressed={saved}`, label "Save {name} to your saved items" /
  "Remove {name} from your saved items".
- **Body:** `flex flex-1 flex-col pt-2.5`:
  - Brand · category: `text-[11px] font-extrabold uppercase tracking-[0.1em] text-ink/65`.
  - Title H3: `mt-0.5 font-display text-[17px] font-bold leading-snug tracking-[-0.01em]`; inner
    button `text-left decoration-gold decoration-[3px] underline-offset-[3px] hover:underline`
    (opens quick view).
  - Price + size row: `mt-2 flex items-center justify-between gap-2`; price `font-display text-xl
    font-extrabold tracking-[-0.02em]`; size chip `inline-flex shrink-0 items-center rounded-md
    border-2 border-ink/15 px-2 py-0.5 text-xs font-bold text-ink`.
  - Meta: `mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink/70`; `MapPin
    size-3.5 shrink-0`; `truncate` text "{location} · {listed}".
- **States:** hover — frame border ink/10 → ink, photo scales 1.04; title underline gold on
  hover; heart hover gold, active scale .95, saved = red fill; focus-visible ring on each button.
- **Responsive:** fluid width in the 2/3/4-column grid; image `sizes` matches those widths; no
  hover-only information.
- **Accessibility:** three separately labelled buttons (image, title, heart) — no nested
  interactive elements; `aria-pressed` on heart; alt = product name; badges include text.
- **Limitations:** there is no "add to cart" or buy button on the card (quick view only). No
  loading/skeleton variant (see Proposed).
- **Example:** `<ProductCard key={product.id} product={product} priority={index < 2} />`

### 2.11 Featured collection — The Denim Drop

- **File:** `components/storefront/featured-collection.tsx` — **Existing**
- **Purpose:** Editorial feature that groups the three denim pieces and offers a one-tap filter.
- **Data:** `DENIM_DROP = PRODUCTS.filter(p => p.collection === 'denim')` (Levi's 501,
  H&M denim skirt, kids dungarees); `DENIM_MIN_PRICE = Math.min(...prices)` (currently GH₵ 25).
- **Panel:** `<section aria-labelledby="denim-heading" class="mx-auto max-w-6xl px-4 pt-12
  sm:px-6 sm:pt-16">` → `relative overflow-hidden rounded-xl border-2 border-ink bg-green
  text-paper shadow-hard-lg`; top trim `kente-stripes h-3 border-b-2 border-ink aria-hidden`.
  Inner grid `grid items-center gap-8 px-5 py-8 sm:px-8 sm:py-9 lg:grid-cols-12 lg:gap-6 lg:px-10
  lg:py-10`; copy `lg:col-span-5`, tiles `lg:col-span-7`.
- **Copy:** eyebrow pill "Featured collection" (§1.8 on green); H2 "The Denim<br/>Drop"
  (`mt-4 font-display text-[2.5rem] font-extrabold leading-[0.92] tracking-[-0.03em]
  sm:text-5xl`); paragraph `mt-4 max-w-sm text-[15px] sm:text-base font-medium leading-relaxed
  text-paper`; gold CTA "Shop the drop" (§1.2, `h-12 px-5 text-[15px] font-extrabold`, with
  `ArrowRight`) calling `chooseCollection('denim')`; beside it `text-sm font-bold text-paper`
  "3 pieces · from GH₵ 25".
- **Denim tile (`DenimTile`):** button `group block w-full rounded-lg border-2 border-ink bg-paper
  p-1.5 text-left text-ink shadow-hard-sm transition-all duration-200 hover:-translate-y-1
  hover:shadow-hard`, `aria-label="Quick view: {name}, GH₵ {price}"`; image `aspect-[4/5]`
  `rounded-[4px]` `bg-ink/10`, zoom `group-hover:scale-[1.05]` 500ms ease-out, `sizes="(min-width:
  1024px) 210px, 30vw"`; size badge top-left `rounded border-2 border-ink bg-paper px-1.5
  py-px text-[10px] font-extrabold`; body: brand eyebrow `text-[11px] font-extrabold uppercase
  tracking-[0.08em] text-ink/70`; name `mt-0.5 hidden font-display text-[15px] sm:line-clamp-2
  sm:text-base font-extrabold leading-tight` (**hidden on mobile**); price `mt-0.5 block
  font-display text-base sm:text-lg sm:mt-1 font-extrabold`.
- **Layout quirk (intentional):** second tile `sm:-translate-y-3`, third `sm:translate-y-3` for a
  staggered baseline at `sm+`; grid stays 3 columns even on mobile.
- **States:** hover tile lift + shadow; photo zoom; focus rings; pressing the CTA.
- **Responsive:** single-column panel below `lg`; tiles shrink but keep 3 columns; names appear
  from `sm`; stagger only from `sm`.
- **Accessibility:** section labelled by H2; tiles are buttons with descriptive labels; images alt
  = name; the decorative stripe is `aria-hidden`.
- **Known issues:** duplicated condition/badge recipes are not used here; the paragraph claim
  "all under GH₵ 130" is inaccurate because the Levi's is GH₵ 130 exactly; reword to "GH₵ 130 or
  less" or compute it.

### 2.12 How it works

- **File:** `components/storefront/how-it-works.tsx` — **Existing** (server-compatible; no
  `'use client'`)
- **Purpose:** Three-step explainer on a full-bleed ink band.
- **Visual styling:** `<section id="how-it-works" aria-labelledby="how-heading" class="mt-14
  sm:mt-16 scroll-mt-[6.5rem] border-y-2 border-ink bg-ink text-paper">`; inner `mx-auto max-w-6xl
  px-4 py-10 sm:px-6 sm:py-12`. Eyebrow "How THRIFTED works" (`text-[11px] font-extrabold
  uppercase tracking-[0.14em] text-gold`); H2 "Cheap clothes, zero stress." (`mt-1.5 text-balance
  font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.02em]`); right paragraph
  `max-w-sm text-[15px] leading-relaxed text-paper/80`.
- **Steps:** `<ol class="mt-9 grid gap-8 sm:grid-cols-3 sm:gap-6">`; each `<li class="border-t-2
  border-paper/20 pt-5 sm:pr-4">`. Icon tile: `grid size-11 shrink-0 place-items-center
  rounded-lg border-2 border-gold bg-gold/15 text-gold` with `size-5` icon (`Search`,
  `Smartphone`, `Truck`); "Step N" `text-xs font-extrabold uppercase tracking-[0.16em] text-gold`;
  H3 `mt-4 font-display text-xl font-extrabold tracking-[-0.01em]`; body `mt-1.5 text-[15px]
  font-medium leading-relaxed text-paper/80`.
- **Steps copy:** "Find your fit", "Pay how you like", "Pick up or get it delivered".
- **States:** static.
- **Responsive:** stacked below `sm`, 3 columns from `sm`; gap tightens.
- **Accessibility:** ordered list semantics; section labelled; contrast measured (gold on ink
  9.97; paper/80 on ink 10.8).
- **Content warnings:** step 2 promises "Mobile Money, card, or cash on pick-up. Your money is
  held until the piece is in your hands." and the intro says "Every seller is verified … money is
  only released when you are happy" — both describe a payment/escrow/seller-verification system
  that does not exist. Do not build against these claims; fix copy when authorised (COD).

### 2.13 Sell band

- **File:** `components/storefront/sell-band.tsx` — **Existing** (client: opens sell dialog)
- **Purpose:** Full-bleed gold recruitment band for sellers ("Start selling").
- **Visual styling:** `<section aria-labelledby="sell-heading" class="border-b-2 border-ink
  bg-gold text-ink">`; inner `mx-auto flex max-w-6xl flex-col gap-6 px-4 py-9 sm:px-6 sm:py-10
  md:flex-row md:items-center md:justify-between md:gap-10`. Eyebrow "Sell with THRIFTED"
  (`text-[11px] font-extrabold uppercase tracking-[0.14em] text-ink/75`); H2 "Wardrobe clear-out?
  Turn it into cedis." (`mt-1.5 text-balance font-display text-3xl sm:text-4xl font-extrabold
  tracking-[-0.02em]`); body `mt-2.5 text-[15px] sm:text-base font-medium leading-relaxed
  text-ink/80`; CTA "Start selling" with `ArrowRight` using the gold-band button recipe (§1.5);
  footnote `mt-2.5 text-xs font-bold text-ink/75` — "Free to list · No fees on your first 5 sales".
- **States:** CTA hover (colour only), press (translate 1 + paper shadow removed), focus gold
  outline.
- **Responsive:** column → row at `md`; CTA block `shrink-0`.
- **Accessibility:** measured contrast ink/75 and ink/80 on gold pass; section labelled.
- **Content warning:** "get paid on MoMo the day your item goes", "Free to list · No fees on
  your first 5 sales" and "List up to 20 pieces" are unverified seller-programme claims; seller
  activation is not authorised. `openSell()` currently opens the prototype form only.

### 2.14 Site footer

- **File:** `components/storefront/site-footer.tsx` — **Existing** (client: category + sell
  actions)
- **Purpose:** Brand summary, contact/opening hours, shop/category links, help links, payment
  list, legal line.
- **Visual styling:** `<footer class="bg-ink text-paper">`; `kente-stripes h-3 aria-hidden` top
  trim; inner `mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-6 sm:pt-12 md:pb-10`; grid
  `grid gap-10 md:grid-cols-12 md:gap-8`.
  - Brand col `md:col-span-4`: `<Logo tone="paper" />`, blurb `mt-4 max-w-xs text-sm font-medium
    leading-relaxed text-paper/75`, contact list `mt-5 space-y-2.5 text-sm font-semibold
    text-paper/85` with `MapPin`/`Clock` icons in `text-gold` — "Kantamanto Market, Accra · Adum,
    Kumasi", "Open Mon–Sat, 7am – 6pm".
  - Shop col `md:col-span-3`: H3 "Shop" (`text-xs font-extrabold uppercase tracking-[0.14em]
    text-gold`); `<ul class="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm font-semibold">` of
    category buttons.
  - Help col `md:col-span-2`: "Buying & selling" — "How buying works" / "Delivery & pick-up"
    (both `#how-it-works`), "Sell on THRIFTED" (opens sell dialog), "Talk to us"
    (`mailto:hello@thrifted.gh`).
  - Pay col `md:col-span-3`: "Pay your way" — "Mobile Money (MTN, Telecel, AT)", "Visa &
    Mastercard", "Cash on pick-up"; delivery note `mt-4 text-sm font-semibold text-paper/85`.
  - Bottom bar: `mt-10 flex flex-col gap-1.5 border-t-2 border-paper/15 pt-5 text-xs
    font-semibold text-paper/65 sm:flex-row sm:items-center sm:justify-between` — "© 2026
    THRIFTED Ghana · All prices in Ghana Cedis (GH₵)" and "Made in Accra. Good clothes, second
    time round."
- **Link styling:** `text-paper/85 underline-offset-4 transition-colors hover:text-gold
  hover:underline focus-visible:outline-gold` (buttons add the same focus override).
- **Responsive:** stacks below `md`; extra `pb-24` clears the mobile tab bar and `md:pb-10`
  restores normal padding on desktop.
- **Accessibility:** two `<nav aria-labelledby>` regions; headings proper; focus gold; contrast
  paper/65 on ink 7.53; icons `aria-hidden`.
- **Content warning:** payment list conflicts with COD-only rule (see §21); "© 2026" is a
  hard-coded year.

### 2.15 Mobile tab bar

- **File:** `components/storefront/mobile-tab-bar.tsx` — **Existing** (client)
- **Purpose:** Persistent bottom navigation on `< md` (Home, Search, Sell, Saved).
- **Visual styling:** `<nav aria-label="Quick navigation" class="fixed inset-x-0 bottom-0 z-40
  border-t-2 border-ink bg-paper pb-[env(safe-area-inset-bottom)] md:hidden">`; `<ul class="mx-auto
  grid max-w-lg grid-cols-4">`. Items: `flex w-full flex-col items-center gap-1 px-2 pb-2 pt-2.5
  text-[11px] font-bold text-ink`, icon `size-5`. Measured height 77px at 390×844.
  - Home → `window.scrollTo({ top: 0, behavior: 'smooth' })`
  - Search → `focusSearch()` (scrolls to top then focuses the header search)
  - Sell → centre action: icon inside `grid size-9 place-items-center rounded-lg border-2
    border-ink bg-gold shadow-hard-sm`, label "Sell"
  - Saved → `openSaved()`; heart fills red when count > 0 with a badge
    `absolute -right-2.5 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-ink px-1
    text-[10px] font-extrabold leading-none text-paper tabular-nums`
- **States:** no active-tab indicator (all four items look the same except Sell/Saved accents);
  focus ring global; pressed states not defined for the plain items.
- **Responsive:** hidden from `md`; safe-area padding included; `<main>` and footer reserve space.
- **Accessibility:** `<nav aria-label>`; Saved button `aria-label` includes count; text labels
  visible; target heights are roughly 58–68px (≥44px).
- **Known gaps:** Home scroll ignores `prefers-reduced-motion` (Search helper respects it); no
  `aria-current` for the active section; items are buttons, not links.

### 2.16 Mobile menu sheet

- **File:** `components/storefront/mobile-menu.tsx` — **Existing** (Base UI Dialog)
- **Purpose:** Left slide-in navigation for small screens: category list with counts, "How
  THRIFTED works" anchor, "Sell with THRIFTED" CTA, footer note.
- **Visual styling:** `Dialog.Backdrop` `fixed inset-0 z-50 bg-ink/60 transition-opacity
  duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0`.
  `Dialog.Popup` `fixed inset-y-0 left-0 z-50 flex w-[min(88vw,22rem)] flex-col border-r-2
  border-ink bg-paper text-ink shadow-[6px_0_0_0_var(--ink)] transition-transform duration-300
  ease-out data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full`.
- **Header:** `flex items-center justify-between gap-3 border-b-2 border-ink px-4 py-3` — `Logo`
  (closes on click) + `Dialog.Close` `grid size-10 shrink-0 place-items-center rounded-lg
  border-2 border-ink bg-paper text-ink transition-colors hover:bg-gold`, `X size-5`,
  `aria-label="Close menu"`.
- **Body:** `flex-1 overflow-y-auto px-4 py-4`; `Dialog.Title` styled as an eyebrow "Shop by
  category" (`text-[11px] font-extrabold uppercase tracking-[0.14em] text-ink/65`); sr-only
  `Dialog.Description`. Category rows: `flex w-full items-center gap-3 rounded-lg border-2
  border-ink p-2.5 text-left transition-colors`, default `bg-paper hover:bg-gold/45`, active
  `bg-ink text-paper` + `aria-current="true"`, icon chip `size-10 rounded-[8px] border-2
  border-ink` using the tile tone (active: `border-gold bg-gold text-ink`), label `font-display
  text-lg font-extrabold leading-tight`, count `text-xs font-semibold`, chevron `size-5`
  (`text-ink/45` or `text-gold` when active). Selecting closes the sheet then calls
  `chooseCategory(tile.id)`.
- **Secondary block:** `mt-5 border-t-2 border-ink/10 pt-4` — "How THRIFTED works" anchor row
  (`flex items-center justify-between rounded-lg px-1 py-2.5 text-[15px] font-extrabold
  hover:underline`), gold Sell button `mt-1 inline-flex h-11 w-full … shadow-hard-sm`.
- **Footer strip:** `border-t-2 border-ink bg-ink px-4 py-3 text-xs font-bold text-paper` — "New
  drops every Friday, 9am · Pay with MoMo".
- **States:** open/close via Base UI (starting/ending styles); active category; row hover.
- **Responsive:** only rendered at `< md` visually (trigger is `md:hidden`); sheet width
  `min(88vw, 22rem)`; scrolls internally.
- **Accessibility:** Base UI provides focus trap, Esc close and focus return; title +
  description; close labelled; `aria-current` on active; the sheet is a modal dialog.
- **Content warning:** "Pay with MoMo" footer note (COD conflict).

### 2.17 Quick view dialog

- **File:** `components/storefront/quick-view-dialog.tsx` — **Existing** (Base UI Dialog)
- **Purpose:** Product detail without leaving the page: photo, condition, price, specs, seller
  card, primary "buy" action and save. Currently includes a **simulated reservation panel**.
- **Open state:** provider's `quickViewProduct` (from `openQuickView(id)`). `lastProductRef`
  keeps the last product rendered during the close animation.
- **Backdrop / popup:** backdrop as above; popup `fixed left-1/2 top-1/2 z-50
  max-h-[min(94dvh,46rem)] w-[calc(100vw-1.5rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2
  overflow-y-auto rounded-xl border-2 border-ink bg-paper text-ink shadow-hard-lg
  transition-[opacity,scale] duration-200 ease-out data-[ending-style]:scale-95
  data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0`.
- **Layout:** `relative grid sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]`. Media:
  `relative aspect-[16/10] border-b-2 border-ink bg-ink/5 sm:aspect-auto sm:min-h-[27rem]
  sm:border-b-0 sm:border-r-2`; `next/image fill sizes="(min-width: 640px) 360px, 92vw"
  object-cover`; condition badge `absolute left-3 top-3` (§1.6). Close: `absolute right-3 top-3
  z-10 grid size-10 place-items-center rounded-full border-2 border-ink bg-paper text-ink
  shadow-hard-sm transition-colors hover:bg-gold`, `aria-label="Close quick view"`.
- **Content:** `flex flex-col p-5 sm:p-6`; brand · category eyebrow (`text-[11px] font-extrabold
  uppercase tracking-[0.12em] text-ink/65`); `Dialog.Title` `mt-1 font-display text-2xl
  sm:text-[1.75rem] font-extrabold leading-tight tracking-[-0.02em]`; price row: price
  `font-display text-3xl font-extrabold tracking-[-0.02em]` + "Listed {when}" (`text-xs
  font-bold text-ink/65`).
- **Spec table:** `<dl class="mt-4 grid grid-cols-3 divide-x-2 divide-ink/10 overflow-hidden
  rounded-lg border-2 border-ink/15">`; each cell `px-2.5 py-2.5 sm:px-3`, `dt` `text-[10px]
  font-extrabold uppercase tracking-[0.12em] text-ink/65`, `dd` `mt-0.5 text-sm font-extrabold
  leading-tight`. Content: Size (`formatSize`), Condition, Pick-up (location).
- **Description:** `Dialog.Description` `mt-3.5 sm:mt-4 text-[15px] font-medium leading-relaxed
  text-ink/80`.
- **Seller card:** `mt-4 flex items-center gap-3 rounded-lg border-2 border-ink/15 p-3`; avatar
  `grid size-10 shrink-0 place-items-center rounded-full border-2 border-ink bg-gold
  font-display text-sm font-extrabold text-ink` with initials (helper `initials()`); name `truncate
  text-sm font-extrabold`; meta row `text-xs font-semibold text-ink/70` with `Star size-3.5
  fill-gold text-ink strokeWidth={1.5}` rating (`toFixed(1)`), "·", "{sales} sales", "·", MapPin
  + location; "Verified" pill `inline-flex shrink-0 items-center gap-1 rounded-full border-2
  border-ink px-2 py-0.5 text-[11px] font-extrabold` with `ShieldCheck size-3.5 text-green`.
- **Action row:** `mt-4 flex items-center gap-2` — primary `inline-flex h-12 flex-1 items-center
  justify-center gap-2 rounded-lg border-2 border-ink bg-ink px-4 text-[15px] font-extrabold
  text-paper shadow-hard-sm transition-transform focus-visible:outline-gold
  active:translate-x-0.5 active:translate-y-0.5 active:shadow-none` labelled "Buy with MoMo ·
  {price}"; save button `grid h-12 w-12 shrink-0 place-items-center rounded-lg border-2 border-ink
  bg-paper text-ink transition-colors hover:bg-gold` with heart fill-red when saved,
  `aria-pressed`, labels "Save for later" / "Remove from saved items".
- **Simulated reservation panel (after clicking buy):** `mt-4 rounded-lg border-2 border-ink
  bg-gold/40 p-4`; heading with check icon "Reserved for 15 minutes"; text "We sent a {price} MoMo
  prompt to your number. Approve it on your phone, or pay cash when you pick up in {location}.";
  `p.mt-2 text-xs font-bold text-ink/65` — "Prototype demo — no real payment was taken."; buttons
  "Keep browsing" (ink, `h-11`, `focus-visible:outline-gold`) and "Cancel request" (text link).
  `reserved` is local state reset per product via `key={product.id}`; nothing is sent or stored.
- **States:** closed / open default / saved / reserved; closing animation keeps content.
  Verified in the browser on 2026-12-25 at 1440×900: opening the Levi's 501 quick view and
  pressing "Buy with MoMo · GH₵ 130" shows the reserved panel with the price, location, the
  "Prototype demo — no real payment was taken." note, and the "Keep browsing" / "Cancel request"
  actions; Esc closes the dialog.
- **Responsive:** below `sm` the media is 16:10 above the content; `sm+` is a two-column dialog
  5:6; popup scrolls internally; max width 768px.
- **Accessibility:** Dialog title and description wired; close labelled; save toggle has
  `aria-pressed` + label; focus trap/Esc via Base UI; `focus-visible:outline-gold` on the ink
  CTA; spec list semantics.
- **Warnings:** seller card + "Verified" pill are **static prototype data** (seller activation is
  not authorised); the "Buy with MoMo" flow is a **simulated** payment interaction kept visibly
  labelled — do not add gateways or real order success. Condition badge recipe is duplicated from
  `product-card.tsx` (consider extracting `ConditionBadge`).

### 2.18 Saved drawer

- **File:** `components/storefront/saved-drawer.tsx` — **Existing** (Base UI Dialog, right sheet)
- **Purpose:** Review saved pieces, remove them, see the total, jump back to quick view or new
  arrivals.
- **Popup:** `fixed inset-y-0 right-0 z-50 flex w-[min(92vw,26rem)] flex-col border-l-2
  border-ink bg-paper text-ink shadow-[-6px_0_0_0_var(--ink)] transition-transform duration-300
  ease-out data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full`;
  backdrop as standard.
- **Header:** `flex items-center justify-between gap-3 border-b-2 border-ink px-4 py-3.5
  sm:px-5` — `Dialog.Title` "Saved items" (`font-display text-xl font-extrabold tracking-[-0.02em]`),
  `Dialog.Description` `text-sm font-semibold text-ink/70` ("Tap a heart on anything you like." /
  "{n} piece(s) waiting for you."), close button `grid size-10 … rounded-lg border-2 border-ink
  bg-paper hover:bg-gold` + X, `aria-label="Close saved items"`.
- **Empty state:** `flex flex-1 flex-col items-center justify-center gap-2.5 px-6 py-10
  text-center`; gold heart disc `grid size-14 place-items-center rounded-full border-2 border-ink
  bg-gold` with `Heart size-6`; H3 "Nothing saved yet"; paragraph `max-w-xs text-sm font-medium
  leading-relaxed text-ink/75`; ink button "Browse new arrivals" (`h-11 px-5 text-sm`,
  `shadow-hard-sm`, `focus-visible:outline-gold`) closes drawer and resets filters (`chooseCategory('all')`).
- **List:** `flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5`; rows `flex gap-3 rounded-lg
  border-2 border-ink/15 p-2.5`; thumb button `relative block h-[5.5rem] w-[4.4rem] shrink-0
  overflow-hidden rounded-md border-2 border-ink/10 bg-ink/5` (`next/image sizes="80px"`), opens
  quick view; brand eyebrow `text-[10px] uppercase tracking-[0.1em] text-ink/65`; name button
  `text-left font-display text-[15px] font-bold leading-snug underline-offset-2 hover:underline`;
  price `font-display text-base font-extrabold`; remove button `inline-flex items-center gap-1
  rounded-md px-1.5 py-1 text-xs font-bold text-ink/70 transition-colors hover:bg-ink/10
  hover:text-ink` with X + "Remove" and `aria-label="Remove {name} from saved items"`.
- **Footer:** `border-t-2 border-ink px-4 py-4 sm:px-5`; total row `flex items-center
  justify-between gap-3 text-sm font-bold` — "Total if you buy all {n}" (`text-ink/75`) and
  `font-display text-lg font-extrabold` sum (`formatPrice`); gold button "Keep browsing"
  (`h-11 w-full text-sm`, `shadow-hard-sm`, `focus-visible:outline-gold`).
- **States:** empty / populated / item removed live; slide open/close; saved count in header
  reflects immediately.
- **Responsive:** width `min(92vw, 26rem)`; list scrolls; safe on 320px; z-50 above tab bar.
- **Accessibility:** Dialog title + visible description; labelled close; thumbnails have alt;
  every action labelled; focus trap/Esc; empty-state CTA with gold focus.
- **Note:** there is intentionally no "Checkout" button (no checkout exists); the summary is
  informational only.

### 2.19 Sell dialog + form

- **File:** `components/storefront/sell-dialog.tsx` — **Existing** (Base UI Dialog + local form)
- **Purpose:** Prototype "clear your wardrobe" listing request with client-side validation and a
  summary confirmation. Nothing is sent or stored.
- **Popup:** `fixed left-1/2 top-1/2 z-50 max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-lg
  -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border-2 border-ink bg-paper
  text-ink shadow-hard-lg transition-[opacity,scale] duration-200 ease-out
  data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95
  data-[starting-style]:opacity-0`; backdrop standard.
- **Form header:** close button `absolute right-3 top-3 grid size-10 … rounded-lg border-2
  border-ink bg-paper hover:bg-gold` (`aria-label="Close sell form"`); eyebrow "Sell with
  THRIFTED" (`text-[11px] font-extrabold uppercase tracking-[0.14em] text-green`); `Dialog.Title`
  "Clear some wardrobe space." (`mt-1.5 font-display text-2xl sm:text-3xl font-extrabold
  tracking-[-0.02em]`); `Dialog.Description` `mt-1.5 text-[15px] font-medium leading-relaxed
  text-ink/75`.
- **Fields (`INPUT_CLASS`):** `h-11 w-full rounded-lg border-2 border-ink bg-paper px-3
  text-[15px] font-semibold text-ink placeholder:font-medium placeholder:text-ink/65`.
  - `sell-what` — "What are you selling?" text input, placeholder "e.g. Bag of jeans and shirts,
    sizes 32–34". Error if trimmed length < 3: "Tell us a little about what you are selling."
  - `sell-category` — "Category" select inside `SelectShell` (relative wrapper + `ChevronDown
    absolute right-3 size-4`), options `Mixed bag`, `Women`, `Men`, `Kids`, `Shoes`, `Bags`
    (hard-coded `CATEGORY_OPTIONS`, includes two options that are not product categories).
  - `sell-price` — "Asking price per piece (GH₵)" `type="number" inputMode="numeric" min={5}
    max={2000} step={5}`, placeholder "e.g. 45". Error when empty/NaN/<5/>2000: "Enter a price
    between GH₵ 5 and GH₵ 2,000."
  - `sell-area` — "Pick-up area" select: `Accra`, `Kumasi`, `Tema`, `Takoradi`, `Elsewhere in
    Ghana` (hard-coded `AREA_OPTIONS`).
- **Field wrapper (`Field`):** label `mb-1.5 block text-sm font-extrabold`; error
  `mt-1.5 flex items-start gap-1.5 text-sm font-bold text-red` with `CircleAlert size-4`.
  Inputs get `aria-invalid` and `aria-describedby="…-error"` when invalid.
- **Submit:** ink button `mt-5 inline-flex h-12 w-full items-center justify-center gap-2
  rounded-lg border-2 border-ink bg-ink text-[15px] font-extrabold text-paper shadow-hard-sm
  transition-transform focus-visible:outline-gold active:translate-x-0.5 active:translate-y-0.5
  active:shadow-none` — "Send listing request" + arrow. Disclaimer below: "Prototype form —
  nothing is sent or stored." (`text-xs font-semibold text-ink/65`).
- **Success state:** `pt-8 sm:pt-6`; gold check disc `inline-grid size-12 place-items-center
  rounded-full border-2 border-ink bg-gold`; `Dialog.Title` "That's your listing ready";
  `Dialog.Description` explains that on the real THRIFTED an agent would WhatsApp within a day;
  summary `<dl class="mt-4 divide-y-2 divide-ink/10 rounded-lg border-2 border-ink/15 text-sm">`
  rows (Items, Category, Asking price "`GH₵ X` per piece", Pick-up area) using `SummaryRow`
  (`flex justify-between gap-4 px-3 py-2.5`); gold "Done" button; disclaimer "Prototype demo —
  nothing was sent or stored."
- **States:** idle, invalid (field-level errors, focus stays where the user is), valid → success;
  dialog open/close via Base UI. `SellForm`'s state lives inside `Dialog.Popup`, which unmounts
  when the dialog closes, so the form resets on close. Verified in the browser on 2026-12-25:
  submitting "Bag of jeans" / GH₵ 45 shows the summary ("Items: Bag of jeans · Category: Mixed
  bag · GH₵ 45 per piece · Accra"), and reopening the dialog shows empty fields.
- **Responsive:** mobile near-full-width (`100vw-1.5rem`), max 92dvh with internal scroll; fields
  stack and become two columns (`sm:grid-cols-2`) for Category + Price.
- **Accessibility:** labels for every field; errors announced; `noValidate` with explicit rules;
  title + description; focus trap; close labelled; gold focus on the ink submit inside dialog.
- **Warnings:** do not treat this as seller onboarding; seller activation is not authorised and
  the form stores nothing. `min/max/step` are UI hints only — validation is the real check.

### 2.20 `Button` (shadcn base-nova) — **Existing · unused**

- **File:** `components/ui/button.tsx`, generated by shadcn (`components.json` style
  `base-nova`), wraps `@base-ui/react/button` with `cva`.
- **Usage today:** **none.** No storefront file imports it.
- **Variants:** `default` (bg-primary/text-primary-foreground), `outline`, `secondary`, `ghost`,
  `destructive`, `link`.
- **Sizes:** `default` h-8 px-2.5 · `xs` h-6 · `sm` h-7 · `lg` h-9 · `icon` size-8 ·
  `icon-xs` size-6 · `icon-sm` size-7 · `icon-lg` size-9.
- **Styling differences from THRIFTED:** 1px `border`, `rounded-lg`, `text-sm font-medium`,
  `focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50`,
  `active:translate-y-px`, `disabled:opacity-50`, and `dark:` variants — none of the 2px ink
  outline / hard shadow / extrabold / uppercase feel of the storefront.
- **Recommendation:** leave unused. Either delete it in a cleanup task or restyle it to the
  recipes in §1 before adopting. Do not mix it into storefront UI as-is.
- **Example (if used):** `<Button variant="outline" size="sm">…</Button>` — not currently
  applicable.

---

## 3. State treatments — current status

| State | Status | Implementation |
| --- | --- | --- |
| Empty (no filter results) | **Existing** | New arrivals dashed box, §2.9 |
| Empty (saved list) | **Existing** | Saved drawer empty view, §2.18 |
| Empty (search no matches) | **Existing** | SearchBox no-results block, §2.6 |
| Empty (search, empty query) | **Existing** | "Popular right now" chips, §2.6 |
| Validation errors | **Existing** | Sell form `Field` + `aria-invalid`, §2.19 |
| Loading / skeletons | **Proposed** | No async data exists yet; nothing implemented |
| Error state (fetch failure) | **Proposed** | Not implemented; only Next.js default error boundary |
| Toast notifications | **Proposed** | Saved toggle and "remove" are silent (state visible on card/drawer) |
| Alerts / inline banners | **Proposed** | Announcement bar is a static strip, not a reusable Alert |
| Disabled buttons | **Existing (only in unused `ui/button`)** | `disabled:opacity-50`; storefront buttons are never disabled |
| Success confirmation | **Existing (simulated)** | Sell dialog success panel; quick-view reservation panel |

---

## 4. Proposed components (NOT implemented)

These are recommendations to keep future work consistent. Do **not** document them as existing.
When one is built, add it to §2 with the actual classes and move it out of this list.

| Proposed component | Why / intended spec (consistent with existing tokens) |
| --- | --- |
| **`ConditionBadge` (extraction)** | The `CONDITION_STYLES` map is duplicated in `product-card.tsx` and `quick-view-dialog.tsx`. Extract a single component with the §1.6 classes + `aria` text. First refactor candidate. |
| **Button primitives (`StoreButton`/`Button`)** | The §1 recipes repeat across 15+ call sites. A small local component (variants: `ink`, `gold`, `outline`, `onGold`, `text`; sizes `sm`/`md`/`lg`) would stop drift. Do not reuse `ui/button` as-is. |
| **`Toast`** | For "Saved", "Removed", "Listing request sent" feedback. Bottom-centre above the mobile tab bar (`bottom-24 md:bottom-6`), paper fill, 2px ink border, `shadow-hard`, left status bar in green/gold/red, 4s auto-dismiss, pause on hover/focus, `role="status"`/`aria-live="polite"`, Esc to dismiss. Enter: fade + 8px rise, 200ms; exit 150ms. Never stack more than 2. |
| **`Alert` / inline banner** | For COD notice, drop announcements, form-level errors. Variants `info` (paper + ink border), `success` (green tint / green border), `warning` (gold), `error` (red). Always icon + text, never colour alone. |
| **Filter drawer (mobile)** | Currently condition filters are inline pills and categories live in the menu. If filter count grows (price, size, brand), add a bottom sheet triggered by a "Filters (n)" outline button, reusing the Base UI dialog/sheet pattern and chip recipe. |
| **Loading skeletons** | Static tinted blocks (`bg-ink/[0.06]`) with aspect ratios matching 4:5 media and text rows; **no infinite shimmer** (low-end Android + reduced motion). Only when a real async source replaces `lib/products.ts`. |
| **Error state** | Reuse the dashed empty-state box with "Something went wrong" + "Try again" outline button; keep the rest of the page usable. |
| **Checkout / pay-on-delivery form** | Only when commerce is authorised. Fields: name, phone, city, pick-up point or delivery address, order summary, **payment method = cash on delivery only**. Must keep order status and payment status separate. Do not build payment gateway UI. Not now. |
| **Order summary / Order status badge** | Separate "Order: pending/confirmed/ready/delivered" and "Payment: unpaid/paid on delivery" badges; neutral + green/gold status mapping. Not now. |
| **Account / auth UI** | No auth exists. If authorised later, use the recommended auth stack and keep the same field/button recipes. Not now. |
| **Admin components** | None exist. Future admin should be functional and quiet (tables, filters, status toggles) using the same tokens, not the marketing layout. Not now. |
| **Image gallery in quick view** | Quick view shows a single image today; if multiple photos are added, use a thumbnail row under the 4:5 frame with `aria-selected`/`aria-current`. Proposed. |
| **Search results page / route** | Search is inline on the homepage only. If a `/search` route is added, keep the same card grid and filter chips. Proposed. |
| **Breadcrumbs** | Not needed for a single-page storefront; would be needed for product/category routes. Proposed. |

---

## 5. Provider contract used by components

For reference when composing new UI inside the provider:

```ts
type StorefrontValue = {
  query: string
  category: Category | 'all'
  condition: Condition | 'any'
  collection: CollectionId | null
  sort: SortKey
  results: Product[]
  visibleCount: number
  hasActiveFilters: boolean
  savedIds: string[]
  savedProducts: Product[]
  quickViewProduct: Product | null
  savedOpen: boolean
  sellOpen: boolean
  menuOpen: boolean
  searchInputRef: RefObject<HTMLInputElement | null>
  setQuery(value: string): void
  setSort(value: SortKey): void
  chooseCategory(value: Category | 'all'): void
  chooseCondition(value: Condition | 'any'): void
  chooseCollection(value: CollectionId): void
  clearFilter(key: 'query' | 'category' | 'condition' | 'collection'): void
  clearAllFilters(): void
  submitSearch(): void
  showMore(): void
  focusSearch(): void
  toggleSaved(id: string): void
  openQuickView(id: string): void
  closeQuickView(): void
  openSaved(): void
  setSavedOpen(open: boolean): void
  openSell(): void
  setSellOpen(open: boolean): void
  setMenuOpen(open: boolean): void
}
```

Product shape (`lib/products.ts`): `{ id, name, brand, price, size, condition, category, image,
location, listed, hoursAgo, seller: { name, rating, sales }, description, tags[], collection? }`.
Categories: `women | men | kids | shoes | bags`; conditions: `Like new | Great | Good`; sort:
`newest | price-asc | price-desc`; collection: `denim`.
