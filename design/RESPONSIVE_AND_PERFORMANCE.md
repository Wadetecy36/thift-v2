# THRIFTED — Responsive design & performance guide

Verified against the code on 2026-12-25 (`main` @ `1957256`, Next.js 16.4.6, React 19,
Tailwind CSS 4.3.3). Statements labelled **Existing** are in the repository. **Proposed** items
are recommendations that are not implemented. **No production performance measurement exists**
for THRIFTED; the only recorded numbers are the dev-mode lab baseline in §11.

The design intent: a shopper on a mid-range or low-end Android phone, on a patchy mobile
connection in Accra or Kumasi, should see products and prices quickly and be able to search,
filter, save and open quick view with almost no JavaScript work per interaction.

---

## 1. Mobile-first layout rules

**Existing**

1. **Write base styles for 360–390px**, then add `sm:` (40rem/640px), `md:` (48rem/768px) and
   `lg:` (64rem/1024px). Those three breakpoints are the only ones in the storefront; there are
   no `xl`/`2xl` styles.
2. **One container:** `mx-auto max-w-6xl px-4 sm:px-6` (1152px max, 16px gutters below 640px,
   24px from 640px). Full-bleed bands (How it works, Sell band, Footer) extend edge-to-edge with
    the same inner container.
3. **Stack first, split later.** Hero copy stacks above the photo collage until `lg`. Sell band
   stacks until `md`. Footer columns stack until `md`, then a 12-column grid (4/3/2/3).
4. **Product grid:** 2 columns on mobile → 3 at `md` → 4 at `lg`, with `gap-x-3 gap-y-7` →
   `sm:gap-x-4 sm:gap-y-8`. Prices, badges and the heart button stay fully visible at 2 columns;
   no horizontal card scroller.
5. **Category tiles** are the one deliberate horizontal scroller: `flex snap-x overflow-x-auto
   no-scrollbar -mx-4 px-4` with `min-w-[8.75rem]` tiles; from `sm` they become a 3-col grid
   (6 at `lg`).
6. **Navigation swaps rather than squeezes:** the desktop category nav is `hidden md:flex`; the
   mobile trigger (`md:hidden`) opens the left sheet, and the bottom tab bar is `md:hidden`.
7. **Overlays adapt by width:** centered dialogs are `w-[calc(100vw-1.5rem)]` with a `dvh`
   max-height and internal scroll; sheets are `min(88vw,22rem)` and `min(92vw,26rem)`.
8. **Touch targets and inputs:** primary controls are 40–48px tall; the search field is 48px
   (`h-12`) with **16px text** (`text-base`) so iOS Safari does not zoom on focus; form inputs
   are 44px (`h-11`) with 15px text. New controls should be ≥44px.
9. **Safe areas and clearance:** the tab bar uses `pb-[env(safe-area-inset-bottom)]`; `<main>`
   has `pb-20 md:pb-0`; the footer has `pb-24 md:pb-10`; anchor targets use `scroll-mt` to clear
   the 120px sticky header.
10. **Avoid arbitrary values** when a Tailwind step works; the existing exceptions are
    intentional micro-sizes (`text-[11px]`, `h-[21.5rem]`), sheet widths and dialog widths.

---

## 2. Small-screen behaviour — section by section (measured at 390×844)

Measured in a headless Chromium at 390×844, light mode, 2026-12-25: document height **6103px**,
**no horizontal overflow** (`documentElement.scrollWidth === innerWidth`), announcement bar
**36px**, sticky header **120px**, mobile tab bar **77px**, `<main>` bottom padding **80px**.

| Region | Below `sm` (<640px) | `sm` (640–767px) | `md` (768–1023px) | `lg` (≥1024px) |
| --- | --- | --- | --- | --- |
| Announcement bar | 36px ink strip, only "New drops every Friday, 9am" | same | right-hand facts list appears (2 items) | third fact "Free pick-up…" appears |
| Header | 2-row grid: logo + Saved(count) + Menu; search full-width row 2; no "Sell" (in menu); no category nav | + "Sell" gold button, "Saved" label, "Search" label | single-row 3-col header: logo / centred search / Saved + Sell; category nav row appears; menu hidden | + extra top-bar fact |
| Search suggestions | panel full header width, max 4 rows, icon-only submit | same with text submit | centred under field (`max-w-xl`) | same |
| Hero | copy stacked; collage `max-w-[25rem]`, height 344px; H1 41.6px | H1 60px; collage height 416px; photo hover straightens | same | 6/6 columns; collage height 440px; H1 65.6px |
| Category tiles | horizontal snap scroller, 140px tiles | 3-col grid × 2 rows | same | 6 columns, one row |
| Product grid | 2 columns | 2 columns, wider gaps | 3 columns | 4 columns |
| New arrivals controls | sort select full-left row; condition pills wrap (5 pills); count wraps right | same | same | same |
| Featured collection | stacked copy above 3 mini tiles; names hidden, price shown; no stagger | names (`line-clamp-2`) and vertical stagger appear | same | 5/7 split inside panel |
| How it works | 3 steps stacked with top rules | 3 columns | same | same |
| Sell band | stacked copy + CTA | same | horizontal row (copy left, CTA right) | same |
| Footer | stacked columns; `pb-24` clears tab bar | same | 12-col grid; `pb-10` | same |
| Mobile tab bar | fixed, 4 items, 77px, safe-area padding | visible | hidden | hidden |
| Mobile menu | left sheet `min(88vw,22rem)` | sheet | trigger hidden | — |
| Quick view | media 16:10 on top, content below, dialog `100vw-1.5rem`, max 94dvh | two columns 5fr/6fr from `sm`, left media ≥ 27rem | same | same |
| Saved drawer | right sheet `min(92vw,26rem)` | same | same | same |
| Sell dialog | `100vw-1.5rem`, max 92dvh, fields stacked | Category + Price side-by-side | same | same |

### Small-screen pitfalls to preserve

- Do **not** remove the `pb-20` on `<main>` or the `pb-24` on the footer while the tab bar exists —
  the last rows would sit under the fixed bar.
- The sticky header is two rows on mobile; anything that increases it must update
  `html { scroll-padding-top: 7rem }` and the `scroll-mt-[7.25rem]` / `scroll-mt-[6.5rem]`
  targets.
- The hero collage is absolutely positioned inside a fixed-height box (`h-[21.5rem]` mobile). New
  copy/labels inside it must fit without clipping at 320px.
- Long product names wrap to 2–3 lines in the 2-col grid (no `line-clamp` on the card title);
  keep card meta `truncate` so `location · listed` never pushes the layout.
- Dialogs are portalled by Base UI and sit above the tab bar (`z-50` vs `z-40`).

---

## 3. Budget Android optimisation

**Design constraints for low-end devices (target: 1–2 GB RAM Android phone, 4-year-old mid-tier
CPU, 3G/4G with high latency):**

| Area | Rule |
| --- | --- |
| Main thread | Keep JavaScript small; interactions (filter, sort, save, quick view) must not wait on the network. Current filtering/sorting of 14 products is synchronous `useMemo` work — trivial. If the catalogue grows to hundreds, keep filter logic in a worker or server, not a giant client array. |
| DOM size | 8 cards rendered at a time (`PAGE_SIZE = 8`), "Show 8 more" appends. Do not render the entire catalogue at once on mobile. |
| Images | Use `next/image` with accurate `sizes` (see §4). Product images should stay small WebP (current assets 43–161 KB). Do not add decorative background images. |
| Fonts | Two variable families, latin subset, `next/font` self-hosted, `display: swap`. Do not add weights as separate files or a third family. |
| CSS effects | Solid offset box-shadows, flat fills, border-radius. **No `backdrop-filter`, no large blur, no blend modes, no filters, no parallax, no particle/canvas effects, no video hero.** |
| Animation | Transform/opacity transitions ≤ 500ms; no infinite animations except a minimal spinner during a user-initiated wait; `prefers-reduced-motion` honoured. |
| Runtime | No `localStorage` polling, no timers, no `requestAnimationFrame` loops, no heavy observer libraries. |
| Resilience | The page works after initial HTML/CSS/JS; it does not need the network for search/filter/save (local static data). Keep it that way until a real API is authorised. |

**Measured vs target:** the only measurements are the dev-mode lab numbers in §11. Budget-Android
targets (LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1) are **targets, not results**.

---

## 4. Responsive image sizing

**Existing.** Every image is `next/image` with `fill`, an aspect-ratio wrapper and `object-cover`.
Source assets are `.webp` in `public/products/` (14 files, 43,834–160,662 bytes). No remote image
hosts and no `images` config in `next.config.mjs`.

| Component | Aspect wrapper | `sizes` attribute | `priority` |
| --- | --- | --- | --- |
| Hero — jacket (front polaroid) | `aspect-[4/5]`, 56% of a `max-w-[25rem]`/column collage | `(min-width: 1024px) 320px, 52vw` | **yes** |
| Hero — dress (rear polaroid) | `aspect-[4/5]`, 46% width | `(min-width: 1024px) 250px, 42vw` | no |
| Product card | `aspect-[4/5]` inside 2/3/4-col grid | `(min-width: 1024px) 280px, (min-width: 640px) 32vw, 48vw` | first two cards only (`index < 2`) |
| Featured denim tile | `aspect-[4/5]` | `(min-width: 1024px) 210px, 30vw` | no |
| Quick view media | `aspect-[16/10]` mobile / left column ≥ 27rem desktop | `(min-width: 640px) 360px, 92vw` | no |
| Saved drawer thumbnail | `h-[5.5rem] w-[4.4rem]` | `80px` | no |
| Search suggestion thumbnail | `h-12 w-10` | `40px` | no |

Rules:

- Any new image uses `fill` inside a sized/aspect-ratio wrapper **or** explicit `width`/`height`
  — never an unsized `<img>`. This is what keeps CLS at 0 in the lab run.
- `sizes` must describe the actual rendered width at each breakpoint. If you change grid columns
  or container widths, update the `sizes` string.
- `priority` only for the first meaningful viewport image(s). Adding `priority` to many images
  competes for bandwidth on 3G and delays the real LCP image (today: hero jacket, which is the
  measured LCP element).
- Backgrounds behind images are `bg-ink/5`, `bg-ink/10` or `bg-ink/15`, so a slow or failed load
  shows a warm neutral block rather than a white flash.
- Decorative images are not used; all product imagery is content with alt text.

---

## 5. WebP, AVIF and delivery format

**Existing / verified in the installed Next.js 16.4.6 defaults**
(`node_modules/next/dist/shared/lib/image-config.js`):

- Next's image optimiser default `formats` is **`['image/webp']`** — optimised responses are WebP.
  **AVIF is supported by Next but not enabled** in this project (`next.config.mjs` has no
  `images` block).
- Default `deviceSizes`: 640, 750, 828, 1080, 1200, 1920, 2048, 3840; `imageSizes`: 32, 48, 64,
  96, 128, 256, 384; `minimumCacheTTL`: 14400s (4 hours).
- Source files are already `.webp`; the optimiser still resizes them per `sizes`/DPR.

**Proposed (not applied):** to serve AVIF to browsers that accept it, add to `next.config.mjs`:

```js
images: { formats: ['image/avif', 'image/webp'] }
```

Measure before/after on a throttled connection — AVIF encoding is slower on first request
(cached afterwards) and can hurt TTFB on cold cache. Do not enable it as part of a docs-only
change; treat it as a separate, measured performance experiment.

Asset guidance for new product photos: 4:5, min 800×1000, WebP (or AVIF source if the pipeline
supports), target ≤ 120 KB, no PNG/JPEG uploads, no images above ~200 KB.

---

## 6. Lazy loading

**Existing**

- Below-the-fold `<Image>` components without `priority` lazy-load by default (browser
  `loading="lazy"` behaviour from `next/image`).
- The first two product cards are marked `priority` because they sit just below the hero on
  mobile; the hero jacket is `priority`; all other images (hero dress, denim tiles, quick view,
  saved drawer, search suggestions) load lazily.
- Only 8 cards render initially; "Show more" appends another 8 (total 14 today).
- Overlays (dialogs/drawers) render their images only when opened, because their content is
  portal-mounted on open.

**Proposed**

- If a below-the-fold section gets heavy (e.g., a video or large gallery), use `next/dynamic`
  with `ssr: false` for purely client widgets, or keep `next/image` and let it lazy-load.
- Do not add `loading="eager"` or extra `priority` marks.
- When a real catalogue/API arrives, paginate or virtualise beyond ~24 cards; keep the initial
  HTML small.

---

## 7. JavaScript bundle & code splitting

**Existing**

- Stack: Next 16 App Router + React 19; runtime dependencies are `@base-ui/react`,
  `@vercel/analytics` (production only), `class-variance-authority`, `clsx`, `lucide-react`,
  `tailwind-merge`, `tw-animate-css` (CSS import). No data-fetching, state-management, animation,
  date or chart libraries.
- **All homepage components are client components** (`'use client'` in every storefront file
  except `how-it-works.tsx`), and `StorefrontProvider` wraps the whole page, so the provider state
  and all interactive pieces hydrate together. The measured dev hydration of the provider tree
  was ~66–76ms on the lab machine (dev instrumentation included).
- Icons are named imports from `lucide-react` (tree-shakeable in production builds).
- `components/ui/button.tsx` and `tw-animate-css` classes are not in the rendered storefront but
  may still be processed as CSS/imports.
- No route-level code splitting is used beyond Next's default per-route chunks (there is one
  route). No `next/dynamic` usage.
- `@vercel/analytics/next` is conditionally rendered only when `NODE_ENV === 'production'`.

**Rules for new code**

1. **Push `'use client'` down.** Static sections (HowItWorks, headings, footer link lists) can be
   server components; interactive leaves (buttons that call provider actions) need the client
   boundary. Today the provider forces the whole tree client — if you add new pages, keep the
   provider scoped to the interactive subtree rather than the whole route.
2. **Do not add libraries for small needs:** no `framer-motion`, `lodash`, `date-fns`, `axios`,
   icon packs, carousel or virtualization libraries unless there is a measured need and the
   bundle impact is reported.
3. **Lazy-load heavy overlays** if they grow: `next/dynamic(() => import('./…'), { ssr: false })`
   for dialogs that pull in significant code; keep the trigger lightweight.
4. **Keep state local where possible** — a new component should not subscribe to the provider if
   it only needs one action.
5. **Debounce only when needed** — search is local and synchronous today; if it becomes a network
   call, debounce ~250–300ms and cancel stale requests.
6. **Check the production build** (`pnpm build`) after dependency/config changes and inspect the
   route's First Load JS; report numbers rather than guessing.

---

## 8. Rendering performance

**Existing**

- `results` and `savedProducts` are derived with `useMemo` in the provider; sorting/filtering 14
  items is negligible.
- Filtering re-renders the page tree (provider value changes), which re-renders all consumers;
  with 14 products and 8 cards this is fine. If the catalogue grows, split context or memoise
  cards (`React.memo`) and move filter state closer to the grid.
- Images reserve layout space (aspect-ratio wrappers), so adding cards or opening dialogs does
  not shift content (CLS 0 in the lab run).
- Animations are CSS transforms/opacity only; there are no layout-triggering animations.
- No `useEffect` data fetching; the only effects are the search box's outside-pointer listener
  (while the panel is open) and the reduced-motion scroll helper timeout.
- No hydration mismatches observed in the browser run; no console errors checked beyond the dev
  overlay in the vitals run.

**Watch-outs when adding features:** avoid `useState` for values derivable from props/query;
avoid re-creating large arrays in render; don't attach scroll/resize listeners without
`passive: true` and cleanup; never read layout (`getBoundingClientRect`, `offsetHeight`) inside
scroll handlers; keep Base UI dialogs mounted only when open (they already portal on open).

---

## 9. Network resilience

**Existing**

- The homepage needs **no network requests after load**: products, search, filters, saved items
  and the sell form are local state over `lib/products.ts`. Filtering/search work offline once
  the page is loaded. Saved state is in memory only and is lost on reload (expected in the
  prototype).
- Product images are the only post-load requests; failures leave the neutral `bg-ink/5` block
  with the alt text.
- `@vercel/analytics` loads only in production builds.
- Fonts are self-hosted by `next/font` and cached with the app's static assets; `display: swap`
  means text renders immediately in the fallback (Figtree/Bricolage fallbacks are metric-adjusted
  by `next/font`).
- Security headers in `next.config.mjs`: `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(),
  geolocation=()`, `Strict-Transport-Security: max-age=63072000`. No CSP is configured.

**Proposed (for when a real backend/API is authorised)**

- Fetch on the server where possible (RSC) and cache; use SWR or route handlers with
  `stale-while-revalidate` only if client-side caching is needed.
- Show skeletons that match the final card geometry, never a full-page spinner; keep the last
  good data visible on refetch errors.
- Timeouts (e.g. 8–10s), one retry with backoff for idempotent reads, explicit error states with
  a "Try again" action.
- Saved items should become a server-persisted feature (auth + database) when authorised —
  never quietly swap in `localStorage` as "persistence".
- Payment/checkout must not add gateway SDKs unless authorised; COD flows must validate on the
  server and keep order status separate from payment status.
- Optimistic UI only for reversible actions (save/unsave) with rollback on failure.

---

## 10. Core Web Vitals

| Metric | Target (mobile, p75) | Current evidence | Notes |
| --- | --- | --- | --- |
| LCP | ≤ 2.5s | Dev lab: 168ms (hero `nike-windbreaker.webp`, `priority`) | Dev measurement is not representative. Re-measure with `pnpm build && pnpm start` on throttled mobile before claiming. |
| INP | ≤ 200ms | **Not measured** | Interactions are local state updates; risk is low but unverified on real devices. |
| CLS | ≤ 0.1 | Dev lab: **0.0** (no entries) | Fixed aspect-ratio media + font `display: swap` with adjusted fallbacks. Re-check after any layout change. |
| TTFB | ≤ 0.8s (server) | Dev lab: 70.9ms | Local dev server; production TTFB depends on hosting/region. |
| FCP | — | Dev lab: 168ms | Same caveat. |

**Production verification steps:** run `pnpm build` and `pnpm start`, then
`agent-browser vitals http://localhost:3000 --json` at 390×844 (mobile emulation) and 1440×900,
and run Lighthouse mobile with "Slow 4G, 4× CPU slowdown". Record route, viewport, mode
(dev/prod) and device for every number. Do not report dev numbers as production results.

---

## 11. Recorded lab baseline (dev mode only)

Captured 2026-12-25 with `agent-browser vitals http://localhost:3000 --json` against the local
`pnpm dev` server (Next dev mode, headless Chromium, viewport 390×844, light mode, single run):

| Metric | Value |
| --- | --- |
| URL | `http://localhost:3000/` |
| TTFB | 70.9 ms |
| First Contentful Paint | 168 ms |
| Largest Contentful Paint | 168 ms — element `<img>`, resource `/products/nike-windbreaker.webp` (45,131 px² painted area) |
| Cumulative Layout Shift | 0.0, no entries |
| INP | not collected (no interaction events in the run) |
| React hydration (Root) | 75.7 ms total dev-mode (includes dev overlay boundaries); `StorefrontProvider` 65.9 ms |
| Page geometry at 390×844 | document height 6,103px; no horizontal overflow; header 120px; top bar 36px; tab bar 77px; main bottom padding 80px |

**Caveats:** dev mode serves unminified JS and the dev overlay, so hydration and JS timings are
inflated; localhost has no network latency; the headless browser runs on desktop-class hardware.
This is a regression baseline for layout geometry and CLS only — **not** a statement about
low-end Android or production Core Web Vitals.

---

## 12. Low-memory device considerations

- **Keep the DOM lean:** 8 cards, one page, a handful of dialogs that mount on open. Avoid
  rendering hidden dialogs/drawers' full content; Base UI portals them when open (already true).
- **No media beyond images:** no video, canvas, WebGL, lottie or GIFs.
- **CSS cost:** hard shadows are painted once and cheap; avoid large `filter: blur()`,
  `backdrop-filter`, `mix-blend-mode`, and huge gradient layers. The `kente-stripes` gradient is
  a 12px strip — keep it small.
- **Transforms over layout:** all existing motion uses `transform`/`opacity`. Keep it.
- **Memory:** images are sized per viewport; don't set `deviceSizes` higher or request
  4K images for thumbnails. The saved drawer and quick view reuse the same product image URLs
  (browser cache hit).
- **Font memory:** two variable fonts latin-only. Avoid adding more.
- **Touch/scroll:** `overflow-x-auto` on the category scroller is the only nested scroller apart
  from dialog internals; use `-webkit-overflow-scrolling` defaults (modern Android handles it).
  Avoid `scroll` event listeners.
- **Battery/data:** no polling, no analytics beyond Vercel's production script, no auto-playing
  media.

---

## 13. Testing on slower networks and devices

**Before claiming a performance change (Proposed checklist):**

1. `pnpm build` then `pnpm start` (production mode) — never benchmark on `pnpm dev`.
2. Chrome DevTools → Network → "Slow 4G" (or custom: 1.6 Mbps down, 750 kbps up, 150ms RTT),
   CPU "4× slowdown"; reload with cache disabled and record LCP, CLS, TBT/INP.
3. `agent-browser vitals http://localhost:3000 --json` at 390×844 and 1440×900; note mode and
   viewport; keep the output with the PR.
4. Lighthouse mobile audit (performance + accessibility) on the production server; save the
   report.
5. Real device check if available: Chrome remote debugging on an Android phone (USB), test:
   first load on 4G, search typing, filter taps, quick view open/close, saved drawer, mobile
   menu, sell form validation, keyboard/nav with TalkBack if possible.
6. Layout checks: 320×568, 360×640, 390×844, 768×1024, 1440×900 — verify no horizontal scroll
   (`document.documentElement.scrollWidth <= innerWidth`) and that the bottom tab bar does not
   cover content or CTAs.
7. Reduced motion: enable "Emulate CSS prefers-reduced-motion: reduce" and verify smooth-scroll
   helpers fall back to `auto` and new CSS motion is disabled (currently incomplete — see
   `ANIMATION_GUIDE.md`).

**What has been tested so far:** browser checks at 1440×900 and 390×844, geometry measured, one
dev vitals run, contrast ratios computed from token values. **Not tested:** real Android devices,
production Lighthouse, screen readers, `prefers-reduced-motion` emulation, 320px viewport, slow
network emulation, INP.
