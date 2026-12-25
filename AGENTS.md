# AGENTS.md — THRIFTED engineering & design rules

Permanent instructions for **every** AI coding agent working on THRIFTED (v0, Kimi, Claude,
Qwen, Antigravity, or a human using an agent). Read this file completely before changing
anything. It applies to the whole repository.

THRIFTED is a Ghanaian second-hand clothing marketplace. It is a **single-vendor** store selling
its own inventory. The interface is a warm-paper, near-black-outlined, mustard-yellow-accented
"market signage" design built on Next.js 16 (App Router), React 19, Tailwind CSS v4 and Base UI.

---

## 1. Read before you touch anything

In this order:

1. **`AGENTS.md`** — this file.
2. **`DESIGN_SYSTEM.md`** — palette, type, spacing, borders, radii, shadows, a11y, performance,
   known conflicts.
3. The topic guide for your change:
   - UI structure / components → `design/COMPONENTS.md`
   - responsive, images, bundles, Core Web Vitals → `design/RESPONSIVE_AND_PERFORMANCE.md`
   - motion → `design/ANIMATION_GUIDE.md`
   - theme work → `design/DARK_MODE.md`
   - layout intent / visual reference → `design/REFERENCE_GUIDE.md` + `design/reference/*.png`
4. **The actual code** — `app/globals.css`, `app/layout.tsx`, `app/page.tsx`,
   `components/storefront/*`, `components/ui/button.tsx`, `lib/products.ts`, `lib/utils.ts`,
   `next.config.mjs`, `package.json`.

If documentation and code disagree, **the code is the current reality** and the documentation is a
bug: note the discrepancy in your final report instead of silently trusting either one. Do not
"fix" the design docs to match an accidental change.

---

## 2. Hard boundaries — never modify without explicit authorisation

THRIFTED is a front-end prototype; there is no backend in this repository. If a future task adds
one, these remain off-limits for design/feature work:

- **Do not modify:** database schema, migrations, RLS policies, database functions or triggers,
  storage policies, authentication configuration, admin authorisation, environment variables,
  secrets, backend infrastructure, or existing API contracts.
- **Do not introduce:** card payment integrations, Mobile Money payment gateways, payment SDKs,
  fake payment flows, fake inventory, fake analytics, simulated order success, fake seller
  verification, or seller activation flows.
- **Payment model:** cash on delivery is the current business model. Order status and payment
  status must remain separate concepts. No code in this repo currently processes payments.
- **Seller model:** single-vendor only. Seller-related UI and data exist in this prototype
  (`lib/products.ts` sellers, quick-view seller card, "Verified" pill, "Every seller is
  verified" copy) but **independent seller functionality is not authorised**. Do not build on it.
- **Do not change dependency major versions** or swap the stack (Next.js App Router, Tailwind v4,
  Base UI, lucide-react, `next/font`) as a side effect of a design task.

Design-system documentation work is **not** permission to redesign the homepage or add features.

---

## 3. Inspect first

Before editing:

- [ ] Read the target file and its nearest caller/provider.
- [ ] Search for existing usage before creating anything:
      `Grep` for the token, component, class or copy you intend to add.
- [ ] Check whether the change is tokens (`app/globals.css`) or a component
      (`components/storefront/`). Do not hard-code a value that already has a token.
- [ ] Check the relevant topic doc for existing decisions and "Proposed" items — **a proposed
      component/token is not implemented; do not assume it exists.**
- [ ] For any claim about behaviour (does the dialog trap focus? does the filter work?), verify in
      code or in the browser. Never claim something works because it looks right.

Repository map:

```
app/
  globals.css          tokens, base layer, kente-stripes + no-scrollbar utilities
  layout.tsx           metadata, viewport, Bricolage Grotesque + Figtree fonts, html bg
  page.tsx             renders <Storefront />
components/
  storefront/          all homepage UI (client components; StorefrontProvider holds state)
    storefront.tsx         shell, skip link, section order
    storefront-context.tsx query/category/condition/collection/sort/paging/saved/overlays
    site-header.tsx        announcement strip + sticky header + category nav
    logo.tsx, search-box.tsx, hero.tsx, category-tiles.tsx, categories.ts
    new-arrivals.tsx, product-card.tsx, featured-collection.tsx
    how-it-works.tsx, sell-band.tsx, site-footer.tsx
    mobile-menu.tsx, mobile-tab-bar.tsx
    quick-view-dialog.tsx, saved-drawer.tsx, sell-dialog.tsx
  ui/button.tsx        shadcn base button — EXISTS BUT IS UNUSED in the storefront
lib/
  products.ts          14-product static catalogue + types + formatPrice/formatSize/search helpers
  utils.ts             cn()
public/products/       14 product images (.webp)
design/                this design system package (docs + tokens.css + reference captures)
```

---

## 4. Design rules — non-negotiable

### Use tokens, not new values

- **Colour:** only `paper #fbf6ea`, `ink #1b1714`, `gold #f7b72b`, `green #1e7a4d`,
  `red #c53d22`, and tints derived by opacity / `color-mix` of those (existing patterns:
  `text-ink/75`, `bg-gold/60`, `bg-ink/5`, `border-ink/15`, `border-paper/20`,
  `text-paper/85`). **Never add a hex, HSL, RGB, Tailwind palette colour
  (`amber-500`, `gray-200`) or gradient.** The design system uses 5 colours, full stop.
- **Text on colour:** `text-ink` on `gold`; `text-paper` on `ink`, `green`, `red`. Never
  `text-gold` on green or red, never `text-red` on gold, never `text-white`/`text-black`.
  (0–100 rules and measured contrast ratios are in `DESIGN_SYSTEM.md` §3.4.)
- **Type:** only `font-display` (Bricolage Grotesque, headings/prices/names) and `font-sans`
  (Figtree, body/UI). Weights 400–800 only (`font-extrabold` is the signature). Do not add a
  font family or weight 900.
- **Spacing:** Tailwind's 4px scale. Do not use arbitrary spacing when a step exists.
- **Structure:** `max-w-6xl px-4 sm:px-6` container; `rounded-lg` (8px) for controls/cards,
  `rounded-xl` (11.2px) for panels/dialogs, `rounded-full` for pills/hearts/avatars;
  **2px ink outlines** (`border-2 border-ink`) on every interactive surface; **hard offset
  shadows** (`shadow-hard-sm` 2px, `shadow-hard` 4px, `shadow-hard-lg` 6px) with **zero blur**.
- **Texture:** `kente-stripes` only as a 12px trim (`h-3`) on the hero panel, featured panel and
  footer. Nowhere else.
- **Icons:** `lucide-react` only, sized 14/16/18/20/24px, `aria-hidden` when decorative. No
  emoji as icons, no second icon library, no hand-drawn decorative SVG.
- **Motion:** only the documented durations (150/200/300/500ms), transforms/opacity, no
  infinite/ambient animation, no parallax, no scroll hijacking, always with a reduced-motion
  path (`motion-reduce:` or the JS check pattern). Follow `design/ANIMATION_GUIDE.md`.

When an established pattern exists, **use it**. Do not invent a new button style, badge
treatment, card frame, radius, shadow or colour because it "looks nicer". If the design system
genuinely lacks something, add it as **Proposed** in the docs first, get agreement, then
implement and update the docs.

### Reuse components

- Check `components/storefront/` first. Most patterns are inline utilities rather than exported
  variants — copy the exact class recipe from the component documented in
  `design/COMPONENTS.md` (e.g., primary ink button, gold button, outline button, condition
  badge, filter chip, sheet header).
- **Do not import `components/ui/button.tsx` into storefront UI.** It is the shadcn `base-nova`
  button with 1px borders, `ring-3` focus, 8–9px sizing and `dark:` classes; using it as-is
  breaks the 2px hard-shadow button language. Leave it unused unless a task explicitly asks to
  adopt/restyle it.
- New storefront components go in `components/storefront/` and use `cn()` from `@/lib/utils`.
  Keep `'use client'` only where hooks/state/event handlers are needed; do not add a new client
  component at the top of the tree when a small leaf would do.
- Overlays use `@base-ui/react/dialog` (`Dialog.Root/Portal/Backdrop/Popup/Title/Description/Close`)
  and the existing backdrop/popup classes so focus trap, Esc and scroll lock come for free.

### Copy and data honesty

- Prices use `formatPrice()` (`GH₵ 130`), sizes `formatSize()` (`Size L`, `One size`), counts
  "piece/pieces", category labels from `CATEGORY_LABELS`. Currency is GH₵, locale `en-GH`.
- Plain, local, friendly copy. Sentence case for headings. Short sentences.
- **Never fabricate** inventory, orders, payments, ratings, seller verification, analytics or
  success states. Any simulated flow must be visibly labelled like the existing
  "Prototype demo — no real payment was taken." / "Prototype demo — nothing was sent or stored."
- Do not extend MoMo/card promises (they conflict with the COD-only rule — see
  `DESIGN_SYSTEM.md` §21). If copy touching payment is in scope, use neutral "Pay on pick-up"
  style wording and flag the pre-existing conflicts instead of adding more.
- Saved items today live only in React state (`savedIds` in the provider). Do not quietly add
  localStorage or a database for them; persistence is an integration decision, not a UI tweak.

---

## 5. Responsive rules

- **Mobile-first.** Base classes target 360–390px; `sm` (640) / `md` (768) / `lg` (1024) add
  layout. Only these three breakpoints are used today.
- Keep the bottom tab bar in mind: it is `fixed`, shown below `md`, measured ~77px. `<main>` has
  `pb-20 md:pb-0` and the footer `pb-24 md:pb-10`. Do not put content or CTAs where the bar
  covers it; add `pb-[env(safe-area-inset-bottom)]` on bottom-anchored bars.
- Sticky header is 120px tall (plus a 36px non-sticky announcement strip). Anchor targets need
  `scroll-mt` and the global `scroll-padding-top: 7rem` must keep matching if header height
  changes.
- Touch targets 44×44px minimum on mobile (icon-only buttons in the codebase are 40–48px;
  prefer ≥44px for new ones).
- Dialogs/sheets on small screens: centered dialogs use `w-[calc(100vw-1.5rem)]` and a `dvh`
  max-height with internal scroll; sheets are `w-[min(88vw,22rem)]` (menu) and
  `w-[min(92vw,26rem)]` (saved).
- Verify no horizontal page overflow at 320/360/390px — the category tile row is the only
  intentional horizontal scroller (`overflow-x-auto no-scrollbar snap-x`).
- Keep the search input at 16px (`text-base`) to prevent iOS zoom; form inputs stay ≥44px tall.

---

## 6. Dark mode rules

- **Dark mode is not implemented.** `:root` is `color-scheme: light`, `viewport.colorScheme` is
  `'light'`, no `.dark` / `dark:` in storefront code.
- Do **not** add `dark:` utilities or a theme toggle unless the task explicitly authorises dark
  mode. If it does: read `design/DARK_MODE.md` and implement the role-token migration there
  (do not simply invert `--paper`/`--ink`), persist the choice with no flash, update
  `viewport.themeColor`, and contrast-check every pair. Partial/half-done dark mode is a
  regression.

---

## 7. Animation rules

- Motion is feedback, not decoration. Stick to `duration-150`, `200`, `300`, `500` and
  `ease-out` for transforms/opacity; colours may use the default ease.
- Shadowed buttons must press: `active:translate-x-0.5 active:translate-y-0.5 active:shadow-none`
  for 2px shadows, `active:translate-x-1 active:translate-y-1 active:shadow-none` for 4px.
  Never leave a hover lift without a matching active reset.
- Animate only `transform`, `opacity` and colour/border colour. Never animate `width`, `height`,
  `top`, `left`, `margin` or continuously animate `box-shadow`.
- No infinite loops, no entrance animations on scroll, no parallax, no scroll hijacking. Spinners
  only while a user-initiated action is pending.
- Every new transition/animation needs a reduced-motion path (`motion-reduce:transition-none` /
  `motion-reduce:translate-y-0` or a `matchMedia('(prefers-reduced-motion: reduce)')` check for
  programmatic scrolling, as in `storefront-context.tsx`).
- Reduced-motion coverage is currently incomplete (see `design/ANIMATION_GUIDE.md`); do not add
  more unguarded motion.

---

## 8. Accessibility checklist for every change

- [ ] Correct semantic element (`button`, `a`, `form`, `section aria-labelledby`, `nav`).
- [ ] Every control has an accessible name; icon-only buttons have `aria-label`.
- [ ] Toggles use `aria-pressed`; current nav uses `aria-current="true"`.
- [ ] Focus is visible: global `:focus-visible` is 2px ink outline, 2px offset. On `ink`, `green`
      or `red` surfaces add `focus-visible:outline-gold` (pattern used in footer, sell band,
      quick-view confirm, saved drawer CTA).
- [ ] Text contrast ≥ 4.5:1 (use the measured table, don't guess). Don't put gold/red text on
      green, or red on gold.
- [ ] Forms: visible `<label htmlFor>`, 44px inputs, `aria-invalid` + `aria-describedby` on
      errors, error text + icon (not colour alone).
- [ ] Async/result changes announced (`aria-live="polite"` already used for the result count).
- [ ] Dialogs keep `Dialog.Title` and a description (visible or `sr-only`).
- [ ] Keyboard: Tab order, Enter/Space activate, Esc closes overlays; combobox keeps its IME
      composition guard (`isComposing` / `keyCode === 229`) and arrow-key behaviour.
- [ ] Decorative icons `aria-hidden`; images have meaningful `alt` (or `alt=""` when a text label
      is adjacent).
- [ ] Don't claim WCAG compliance without an audit — there is no automated a11y test in this repo.

---

## 9. Performance rules — build for low-end Android

- `next/image` only. Every image needs `fill`/dimensions + an accurate `sizes` (see the sizes
  inventory in `design/RESPONSIVE_AND_PERFORMANCE.md`), an aspect-ratio wrapper to reserve space
  (prevents CLS), and `object-cover`.
- `priority` only for the first meaningful image(s) in view: currently the hero jacket and the
  first two product cards. Never mark below-the-fold images priority.
- Do not add uploads of oversized/unoptimised images; product art stays `.webp` in
  `public/products/`.
- Only two fonts (`next/font/google`, latin, `display: 'swap'`). Never add a font CDN link or a
  third family.
- Keep client components small and low in the tree. `StorefrontProvider` wraps the page today;
  prefer leaf `'use client'` components for new interactive pieces. Consider `next/dynamic` for
  heavy new dialogs; don't add a charting/animation/date utility library for a small need.
- No canvas/WebGL/video/heavy blur or `backdrop-filter`. Solid offset shadows are preferred.
- Keep dependency additions minimal and justified; run `pnpm build` after dependency/config
  changes.
- Performance targets for future work: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1 on a mid/low-end
  Android over Slow 4G. **These are targets, not measured results.** No production measurement
  exists; the only recorded numbers are a dev-mode lab baseline in
  `design/RESPONSIVE_AND_PERFORMANCE.md`.

---

## 10. Change workflow

1. **Branch** from the current base; never commit directly to `main` unless the user explicitly
   asks.
2. Make the smallest change that satisfies the request. Do not "tidy" unrelated files, reformat
   broad files, rename components or move sections without being asked.
3. Update docs when you change design decisions:
   - new/changed token → `app/globals.css` + `design/tokens.css` + `DESIGN_SYSTEM.md` table
   - new/changed component → `design/COMPONENTS.md` (mark Existing vs Proposed accurately)
   - new animation → `design/ANIMATION_GUIDE.md`
   - only touch `AGENTS.md` if the rules themselves change
4. **Do not edit** `design/reference/*.png` by hand; recapture from the running app if layout
   changes (desktop 1440×900, mobile 390×844, light mode, full-page) and update the capture
   note in `design/REFERENCE_GUIDE.md`.
5. Keep `*.tsbuildinfo` and `.next/` out of commits (already git-ignored).
6. Do not deploy, publish or push `main` as part of a design/doc task unless explicitly asked.

---

## 11. Verify before finishing

Run what applies to the change, cheapest first:

- **Type check:** `pnpm exec tsc --noEmit` (no `typecheck` script exists).
- **Build:** `pnpm build` (production compile; run when touching config, dependencies, tokens,
  fonts, imports, or anything build-adjacent). There is no lint or test script configured.
- **Browser check** on the dev server (`pnpm dev`, localhost:3000) — for UI changes use a real
  browser (agent-browser) against `http://localhost:3000`, light mode, and check the affected
  viewport: 1440×900 desktop and 390×844 mobile, plus a 320/360px overflow check for layout work.
- Check `prefers-reduced-motion` behaviour for motion changes; check keyboard/focus for
  interactive changes; check contrast ratios for colour changes.
- Confirm no unintended files changed (`git status --untracked-files=all`).
- Documentation-only changes: confirm every requested file exists, internal links/paths resolve,
  and stated values match the code. Do not claim tests ran that weren't run.

If a check cannot run (missing browser, blocked sandbox, etc.), say so plainly and list what
remains unverified. A required check that didn't run is not "passing".

---

## 12. Report format

When you finish, report exactly:

1. **What changed** — one short paragraph of intent.
2. **Files created** — full paths.
3. **Files modified** — full paths.
4. **Checks run** — command + result (typecheck, build, browser viewport, contrast, etc.).
5. **Not verified / caveats** — anything you could not run or confirm; any discrepancy you found
   between docs and code; any proposed item that is still only a proposal.

Do not summarise code line-by-line. Do not claim success for anything you did not verify.
Do not use emojis in files or reports.
