# THRIFTED — Animation & motion guide

Verified against the code on 2026-12-25 (`main` @ `1957256`). **Existing** = implemented in
`components/storefront/*` or `app/globals.css`. **Proposed** = recommendation, not in the code.

No animation library is installed. All existing motion is CSS transitions (plus Base UI's
starting/ending style states and a few `matchMedia` checks for smooth scrolling). There are
**no keyframes, no `animate-*` utilities, no entrance animations, no parallax and no scroll
hijacking** in the storefront.

---

## 1. Animation philosophy

- **Motion is feedback, not ornament.** It confirms a press, a hover, a card opening, a sheet
  sliding in, or a state change. If nothing changed for the user, nothing should move.
- **Fast.** 150ms for hover/lift, 200ms for state/dialog, 300ms for sheets, 500ms only for the
  slow photo zoom. Nothing over 500ms.
- **Physical, not floaty.** Buttons behave like pressed keys: they translate down-right by
  exactly the offset of their hard shadow and the shadow disappears. No spring physics, no
  scale-bounce, no blur.
- **Cheap for low-end Android.** Animate `transform` and `opacity` only. No layout properties
  (`width`, `height`, `top`, `margin`), no `filter`, no `backdrop-filter`, no continuous
  `box-shadow` or `background-position` animation, no JS animation loops.
- **Restrained.** One hover language across cards/tiles; one press language across buttons; one
  open/close language for overlays. No infinite decorative motion, no auto-playing carousels, no
  scroll-triggered reveals, no parallax, no confetti.
- **Respect the user.** Reduced-motion users get instant state changes and `auto` scrolling.

---

## 2. Duration tokens

| Token (`design/tokens.css`, proposed) | Value | Existing usage |
| --- | --- | --- |
| `--duration-fast` | **150ms** | Category tile hover lift / press (`duration-150`) |
| `--duration-base` | **200ms** | Colour hover transitions, image-frame border, Backdrop fade, dialog scale/opacity, denim tile lift (`duration-200`) |
| `--duration-slow` | **300ms** | Drawer/sheet slide (`duration-300`), hero polaroid straighten (`duration-300`) |
| `--duration-image` | **500ms** | Product photo zoom (`duration-500`) |

Rules for new motion: pick from these four values. If a case genuinely needs something else, add
a documented token first. Never exceed 500ms for UI feedback; no `duration-700`/`duration-1000`.

---

## 3. Easing functions

| Token | Value | Status | Used for |
| --- | --- | --- | --- |
| `--ease-out` (`ease-out`) | `cubic-bezier(0, 0, 0.2, 1)` | **Existing** | All transforms/opacity: dialog scale, drawer slide, tile lift, photo zoom, hero photo rotate |
| default Tailwind ease | `cubic-bezier(0.4, 0, 0.2, 1)` | **Existing** (implicit) | `transition-colors` when no ease class is set (almost all colour hovers) |
| `--ease-standard` | `cubic-bezier(0.4, 0, 0.2, 1)` | **Proposed** | Name for colour/opacity fades if you want it explicit |
| `--ease-press` | `cubic-bezier(0.2, 0, 0, 1)` | **Proposed** | Snappy press-down (not currently used; the press is near-instant) |

Rules: use `ease-out` for anything that moves (`translate`, `scale`, `rotate`) and the default
easing for colour changes. Do not use `ease-in`, `bounce`, `back` or long `linear` runs for UI.

---

## 4. Button interactions — the press model

**Existing.** A button's hard shadow defines its "height": the press moves the button by the
shadow offset and removes the shadow. The transform is transitioned; `shadow-none` applies
instantly.

| Button type | Shadow at rest | Press classes | Examples |
| --- | --- | --- | --- |
| 4px primary | `shadow-hard` (4px 4px) | `transition-transform active:translate-x-1 active:translate-y-1 active:shadow-none` | Hero "Shop new arrivals", quick-view "Keep browsing", saved empty "Browse new arrivals" |
| 4px on gold band | `shadow-[4px_4px_0_0_var(--paper)]` | same as above | Sell band "Start selling" |
| 2px accent / outline | `shadow-hard-sm` (2px 2px) | `transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none` | Header "Sell", "Show more", "Shop the drop", "Done", "Clear filters", mobile-menu Sell, saved-drawer "Keep browsing", quick-view buy button, sell-dialog submit |
| Search submit (inside field) | none | `transition-colors hover:bg-ink/90 active:translate-x-0.5` (no transform transition — the press is instant) | Search box submit |
| Heart save | none (circle) | `transition-colors hover:bg-gold active:scale-95` | Product card heart |
| Card/tile (selectable) | shadow appears on hover | `transition-all duration-150 hover:-translate-y-0.5 hover:shadow-hard active:translate-y-0 active:shadow-hard-sm` | Category tiles |
| Denim tile | `shadow-hard-sm` | `transition-all duration-200 hover:-translate-y-1 hover:shadow-hard` | Featured collection tiles |
| Text link | none | `transition-colors`, underline decoration changes on hover | "View all items", "Clear all", footer links |
| Header Saved / Menu / close buttons | none | `transition-colors hover:bg-gold/60` or `hover:bg-gold` | Header, dialogs, sheets |

Rules for new buttons:

1. If it has a hard shadow, it **must** press (translate matching the offset + `shadow-none`),
   and the press must use `transition-transform` (not on the shadow).
2. If it's a plain colour-hover button, use `transition-colors` only.
3. Never combine `hover:scale-*` on buttons; scale is reserved for the heart press and photo
   hover.
4. Keep `focus-visible` outlines instant (no transition on outline).

---

## 5. Hover and pressed states (inventory)

| Component | Hover | Pressed / active | Selected / toggled |
| --- | --- | --- | --- |
| Header Saved button | `hover:bg-gold/60` (colours, 150ms default) | — | gold heart? no — heart `fill-red text-red`; count chip `bg-ink text-paper` |
| Header Sell button | none beyond shadow | translate 0.5 + shadow off | — |
| Header menu button | `hover:bg-gold/60` | — | — |
| Header category nav | `hover:bg-ink/10` | — | `bg-ink text-paper` (+ `aria-current`) |
| Search submit | `hover:bg-ink/90` | `active:translate-x-0.5` | — |
| Search input | — | — | `focus:shadow-hard` (shadow transitions 150ms default) |
| Search suggestion row | pointer hover sets active index; active row `bg-gold/45` | — | `aria-selected` |
| Popular search chip | `hover:bg-gold` | — | — |
| Hero CTA | — | translate 1 + shadow off | — |
| Hero polaroids | `hover:rotate-0` 300ms | — | — |
| Category tile | `hover:-translate-y-0.5 hover:shadow-hard` (150ms all) | `active:translate-y-0 active:shadow-hard-sm` | `bg-ink text-paper shadow-hard` + `aria-pressed` |
| Condition filter pill | `hover:bg-gold/60` | — | `bg-ink text-paper` + `aria-pressed` |
| Filter chip remove | `hover:bg-ink hover:text-paper` | — | — |
| Product card image button | frame `group-hover:border-ink`, image `group-hover:scale-[1.04]` | — | — |
| Product card title | gold 3px underline | — | — |
| Product card heart | `hover:bg-gold` | `active:scale-95` | `fill-red text-red` + `aria-pressed` |
| "Show more" | `hover:bg-gold/60` | translate 0.5 + shadow off | — |
| Denim tile | `hover:-translate-y-1 hover:shadow-hard` (200ms all), image scale 1.05 | — | — |
| Quick-view CTA / save | save `hover:bg-gold` | CTA translate 0.5 + shadow off; save none | save fill-red + `aria-pressed` |
| Quick-view close / sheet close | `hover:bg-gold` | — | — |
| Saved drawer remove | `hover:bg-ink/10 hover:text-ink` | — | — |
| Footer links | `hover:text-gold hover:underline` | — | — |

All of the above also get the global `:focus-visible` outline (2px ink, 2px offset; gold override
on ink surfaces).

---

## 6. Product image transitions

**Existing**

- **Card hover zoom:** the image inside a `group` scales from 1 to **1.04** over **500ms
  ease-out** (`transition-transform duration-500 ease-out group-hover:scale-[1.04]`) inside an
  `overflow-hidden` `aspect-[4/5]` frame; the frame border colours from `border-ink/10` to
  `border-ink` over 200ms. The tile/button also lifts, so the zoom reads as "pick me up".
- **Denim tile:** same pattern at **1.05** over 500ms; the whole tile lifts 4px over 200ms.
- **Hero polaroids:** each paper frame is rotated (`rotate-[2deg]` front, `-rotate-[3deg]` rear)
  and straightens to `0deg` on hover over **300ms** (`transition-transform duration-300
  hover:rotate-0`). The price badge does not move.
- No image fade-in, no blur-up, no zoom on quick-view open.

Rules: only zoom inside an `overflow-hidden` frame; keep ≤ 1.05; 500ms ease-out; never animate
image `filter`, `brightness` or `object-position`; no tilt/3D.

**Proposed:** none needed — the existing pattern is the standard for new cards.

---

## 7. Drawer / sheet animations

**Existing** — both use `@base-ui/react/dialog` with `data-[starting-style]` /
`data-[ending-style]` states.

| Sheet | Enter | Exit | Backdrop |
| --- | --- | --- | --- |
| Mobile menu (left) | `-translate-x-full` → `translate-x-0`, `300ms ease-out` | reverse to `-translate-x-full` | `bg-ink/60`, `opacity 0 → 1`, 200ms |
| Saved drawer (right) | `translate-x-full` → `0`, `300ms ease-out` | reverse | same |

Both sheets keep their 2px ink border and 6px offset "block" shadow throughout. Content does not
fade separately. Widths: `min(88vw,22rem)` (menu), `min(92vw,26rem)` (saved). Base UI locks
scroll while open and returns focus on close.

Rules: drawers slide along their edge, 300ms ease-out, full height, backdrop 200ms. Don't bounce,
don't scale, don't slide content separately.

**Proposed:** if a bottom sheet is added (filter drawer), use the same 300ms ease-out
`translate-y-full → 0`, `rounded-t-xl` with 2px ink top border, backdrop 200ms.

---

## 8. Modal (dialog) animations

**Existing** — Quick view and Sell dialog.

- Popup: `transition-[opacity,scale] duration-200 ease-out`,
  `data-[starting-style]:scale-95 data-[starting-style]:opacity-0`, same on
  `data-[ending-style]`. Centering uses the separate `translate` properties/utilities
  (`-translate-x-1/2 -translate-y-1/2`); the animation uses the standalone `scale` property, so
  the two compose without conflict.
- Backdrop: `transition-opacity duration-200`, fade 0 → 1.
- `QuickViewDialog` keeps the last product rendered (`lastProductRef`) so the content doesn't
  vanish during the exit animation.
- Sell dialog content swaps between form and success panel instantly (no height/opacity
  transition on the swap).

Rules: centered dialogs fade + scale 0.95→1 over 200ms; never slide from a corner; don't animate
height; backdrop always fades 200ms.

---

## 9. Toast animations — **Proposed (not implemented)**

There is no toast system today. When one is added (see `COMPONENTS.md` §4):

- Enter: opacity 0→1 + `translate-y-2`→0, **200ms ease-out**. Exit: opacity → 0 + `translate-y-1`,
  **150ms**. No bounce, no spring, no stacking explosion (max 2 visible).
- Position: bottom-centre above the mobile tab bar (`bottom-24 md:bottom-6`), `z-50`.
- Auto-dismiss after ~4s, pause while hovered or focused, dismissible with Esc and a close button.
- `role="status"` / `aria-live="polite"` for non-critical feedback; the visual animation must not
  be the only signal.
- Respect reduced motion: opacity only, no translate.

---

## 10. Loading animations — **Proposed (mostly)**

- **Existing:** there are no loading states because nothing is fetched. The Sell dialog submit is
  synchronous; quick-view "reserve" is synchronous and simulated.
- **Proposed rules when async work arrives:**
  - Prefer a **static skeleton** (tinted blocks, `bg-ink/[0.06]`, matching the 4:5 card geometry
    and text rows) over a shimmer. If a pulse is used, keep it slow and subtle and **disable it
    under reduced motion** — never an infinite attention-grabbing animation.
  - A small spinner is acceptable only inside a button the user just pressed, for the duration of
    a real request (border spinner, 600–800ms rotation, `motion-reduce:animate-none` plus a text
    label so the status is not motion-only).
  - Never show a full-page loader or block scrolling while loading.

---

## 11. Page transitions — **Not needed now**

- One route today (`/`); navigation is in-page (scroll to sections, overlays). No route
  transition, no view-transition API, no exit animations on navigation.
- **Proposed when routes are added:** instant navigation with the Next.js App Router; if a
  transition is introduced, keep it to a subtle 150–200ms opacity fade or shared-element the
  product image, never a full-screen wipe. Route changes should reset scroll to top except when
  the browser restores it. Do not add a page-transition library for a marketplace where speed is
  the point.

---

## 12. Scroll behaviour

**Existing**

- Native scrolling only. No `scroll-behavior: smooth` in CSS (so no surprises for
  reduced-motion users); `html { scroll-padding-top: 7rem }` compensates for the sticky header;
  anchor targets add `scroll-mt-[7.25rem]` (`#new-arrivals`) and `scroll-mt-[6.5rem]`
  (`#how-it-works`).
- JS smooth scrolling only where product logic needs it:
  - `scrollToArrivals()` (category/collection selection, "See all results") —
    `scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })`, retried
    once after **380ms** so it lands correctly after a sheet's scroll lock is released.
  - `focusSearch()` (mobile tab bar Search) — `window.scrollTo({ top: 0, behavior:
    reducedMotion ? 'auto' : 'smooth' })` then focuses the input with `preventScroll`.
  - **Gap:** `MobileTabBar` "Home" calls `window.scrollTo({ top: 0, behavior: 'smooth' })`
    without the reduced-motion check. Fix when touching this component.
- No scroll listeners, no sticky reveal/hide on the header, no scroll-snap on the page (only the
  category tile row uses `snap-x` + `snap-start`), no scroll-jacking.
- Overlays lock body scroll while open (Base UI Dialog).

Rules: no `scroll-behavior: smooth` globally; any programmatic scroll must check
`prefers-reduced-motion`; no scroll-triggered animations; no sticky elements that move on scroll.

---

## 13. Reduced-motion support

**Existing**

- JS: `window.matchMedia('(prefers-reduced-motion: reduce)').matches` is checked in the two
  provider scroll helpers (`scrollToArrivals`, `focusSearch`).
- CSS: **none.** There are no `motion-reduce:` variants and no `@media (prefers-reduced-motion)`
  rule in `app/globals.css`. Hover lifts/zooms/rotations, dialog scale/fade and drawer slides
  still run for reduced-motion users. `MobileTabBar` scroll is unguarded.

**Proposed (not applied)** — add to `app/globals.css` when motion work is authorised:

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

…or per-component `motion-reduce:transition-none motion-reduce:hover:translate-y-0
motion-reduce:hover:shadow-none motion-reduce:hover:rotate-0 motion-reduce:hover:scale-100`.
Also wrap the tab bar's Home scroll in the same `matchMedia` check used by the provider.

Principles for reduced motion:

- Keep **opacity** changes (they are not vestibular triggers) but make them instant or ≤100ms.
- Remove **translation, scale, rotation** on hover/press and overlay entry.
- Never disable focus indicators or state changes — state must still change, just without
  motion.
- `scroll-behavior: auto` for programmatic scrolls.

---

## 14. Do / don't

| Do | Don't |
| --- | --- |
| 150/200/300/500ms values only | Add 700ms+ "delight" transitions |
| `transition-transform`, `transition-opacity`, `transition-colors`, `transition-[opacity,scale]` | `transition-all` on new components (existing category tile is `transition-all duration-150` — avoid spreading it) |
| Press buttons down by their shadow offset and remove the shadow | Hover-only shadows with no pressed state |
| Zoom product photos ≤ 1.05 inside an overflow-hidden frame, 500ms ease-out | Zoom/rotate on hero images on load, Ken Burns loops, 3D tilt |
| Drawers slide from their edge (300ms), dialogs fade+scale (200ms) | Drawers that bounce, dialogs that slide across the screen |
| Reduced-motion fallbacks for every new transition | Infinite shimmer/spinners/bouncing badges |
| Keep the sticky header static | Auto-hide headers on scroll, parallax, scroll-jacking |
| Let Base UI handle focus trap/Esc and rely on CSS transitions | JS animation loops (`requestAnimationFrame`), animation libraries |

---

## 15. Quick reference — existing transition inventory

| File / element | Classes (motion-relevant) |
| --- | --- |
| `site-header.tsx` Saved / menu buttons | `transition-colors hover:bg-gold/60` |
| `site-header.tsx` Sell button | `shadow-hard-sm transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none` |
| `site-header.tsx` nav items | `transition-colors` (150ms default) |
| `search-box.tsx` input | `shadow-[3px_3px_0_0_var(--gold)] transition-shadow … focus:shadow-hard` |
| `search-box.tsx` submit | `transition-colors hover:bg-ink/90 active:translate-x-0.5` |
| `search-box.tsx` chips / buttons | `transition-colors hover:bg-gold` |
| `hero.tsx` polaroids | `transition-transform duration-300 hover:rotate-0` |
| `hero.tsx` CTA | `shadow-hard transition-transform active:translate-x-1 active:translate-y-1 active:shadow-none` |
| `category-tiles.tsx` | `transition-all duration-150 hover:-translate-y-0.5 hover:shadow-hard active:translate-y-0 active:shadow-hard-sm` |
| `new-arrivals.tsx` pills / chips | `transition-colors` |
| `new-arrivals.tsx` Show more / Clear filters | `transition-transform … active:translate-x-0.5 active:translate-y-0.5 active:shadow-none` |
| `product-card.tsx` frame | `transition-colors duration-200 group-hover:border-ink` |
| `product-card.tsx` image | `transition-transform duration-500 ease-out group-hover:scale-[1.04]` |
| `product-card.tsx` heart | `transition-colors hover:bg-gold active:scale-95` |
| `featured-collection.tsx` CTA | `transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none` |
| `featured-collection.tsx` DenimTile | `transition-all duration-200 hover:-translate-y-1 hover:shadow-hard`; image `transition-transform duration-500 ease-out group-hover:scale-[1.05]` |
| `sell-band.tsx` CTA | `shadow-[4px_4px_0_0_var(--paper)] transition-transform active:translate-x-1 active:translate-y-1 active:shadow-none` |
| `mobile-tab-bar.tsx` | none on items; Home uses unguarded smooth scroll |
| `mobile-menu.tsx` | backdrop `transition-opacity duration-200`; popup `transition-transform duration-300 ease-out` + `data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full` |
| `saved-drawer.tsx` | backdrop 200ms fade; popup `transition-transform duration-300 ease-out` + `data-[…]:translate-x-full` |
| `quick-view-dialog.tsx` | backdrop 200ms fade; popup `transition-[opacity,scale] duration-200 ease-out` + `data-[…]:scale-95 data-[…]:opacity-0` |
| `sell-dialog.tsx` | same as quick view |
| `site-footer.tsx` links | `transition-colors hover:text-gold hover:underline` |
| `storefront-context.tsx` | reduced-motion-aware smooth scroll (`scrollToArrivals` with 380ms retry, `focusSearch`) |
| `globals.css` | no keyframes, no transitions, no motion media queries |
