# THRIFTED — Dark mode principles & implementation proposal

**Status: NOT IMPLEMENTED.** Checked on 2026-12-25 against `app/globals.css`,
`app/layout.tsx`, `components/storefront/*`, rendered light/dark browser contexts and screenshots.
This document describes a considered future approach; nothing below should be wired into the app
without a separately authorised dark-mode implementation task.

There is no `.dark` theme block, no storefront `dark:` utility, no theme toggle, no persisted
preference, and no screenshot/reference for dark mode. `app/layout.tsx` sets `viewport.colorScheme:
'light'` and `themeColor: '#fbf6ea'`; `app/globals.css` sets `:root { color-scheme: light }`.
All storefront components use fixed `paper`/`ink` class names. `design/tokens.css` contains a
role-based **proposed** palette but is not imported by the application.

---

## 1. Identity in dark mode

Dark mode should feel like the same Accra market stall after sundown: warm charcoal paper, cream
ink, the same unmistakable mustard, market green, terracotta, thick printed outlines and hard
shadows. Do **not** invert the light theme; do not use pure black, purple gradients, glow effects,
or glassmorphism.

Keep the signature design language:

- 2px strong structural outlines (the border flips to a warm light neutral on dark surfaces).
- 8px / 11px corners (`rounded-lg` / `rounded-xl`), not soft 20px cards.
- Hard, zero-blur, offset shadows. In dark mode the shadow must still be visible but should not
  become an emissive glow.
- Same Bricolage Grotesque + Figtree families, same type scale and weights.
- Same paper-photo framing on product images; never invert, tint or filter merchandise photos.
- Same kente stripe gold/ink/green/red pattern on its existing three 12px trims only.
- Same button presses, hover colour feedback and reduced-motion rules.

---

## 2. Why the existing `paper` / `ink` tokens cannot simply swap

In light mode `paper` is both page/card fill **and** foreground on `ink`; `ink` is both text and
a surface/background. These components hardcode both roles in the same tree:

- **Primary button:** `bg-ink text-paper` (ink surface, paper text).
- **Gold button:** `bg-gold text-ink` (must keep dark ink text on gold).
- **Green tile:** `bg-green text-paper` (market-green surface with paper text).
- **Ink band/footer:** `bg-ink text-paper`; the component also contains `text-gold` accents.
- **Paper card inside green panel:** `bg-paper text-ink`.
- **Product tile/photo frame inside dark/green panel:** paper tile + ink border/text.

If `--paper` becomes dark and `--ink` becomes light, then a gold button becomes light text on
gold; `bg-ink text-paper` may reverse roles twice; green/red tiles lose contrast; existing
`border-ink` becomes cream everywhere; the hard shadows switch to light; the hero/footer bands
become light; dark surfaces stop being identifiable. Conversely if the tokens do not swap,
`bg-paper` components stay cream in dark mode. Correct dark mode needs **role-based tokens and
component migration**, not only variable overrides or `dark:` classes.

---

## 3. Proposed role palette (not applied)

Values are proposed to preserve warmth; contrast ratios are measured by WCAG relative luminance
against the listed foreground/background pair. Not production-approved until verified against
screenshots and a contrast audit.

| Role | Proposed colour | Against | Ratio | Use |
| --- | --- | --- | --- | --- |
| Page background | `#14110e` | Text `#f4eee2` | **16.28:1** | Main canvas, formerly paper |
| Standard surface | `#1e1a16` | Text `#f4eee2` | **14.96:1** | Cards, inputs, sheets, popover |
| Raised surface | `#26211c` | Muted `#b3aa9c` | **6.95:1** | Dropdowns, suggestion rows, hover states |
| Inverse surface | `#0d0b09` | Foreground `#f4eee2` | **17.00:1** | Footer/bands that need a deeper level than page |
| Foreground | `#f4eee2` | `#14110e` | **16.28:1** | Main text and text on status surfaces |
| Muted text | `#b3aa9c` | `#14110e` | **8.19:1** | Secondary copy, meta, labels |
| Structural line | `#f1e9da` | `#14110e` | **15.59:1** | 2px outlines; non-text contrast exceeds 3:1 |
| Brand gold | existing `#f7b72b` | `#14110e` | **10.54:1** | Brand accent, button fill; unchanged |
| Gold foreground | existing `#1b1714` | `#f7b72b` | **9.97:1** | Gold button text/icon; unchanged |
| Dark-theme green surface | `#1b7047` | `#f4eee2` | **5.26:1** | Men/Bags tiles, "Like new", featured panel |
| Green text/accent | `#4fbf8a` | `#14110e` | **8.20:1** | "Just landed", verification, icons |
| Dark-theme red surface | `#b63820` | `#f4eee2` | **5.08:1** | Kids tile, error panel |
| Red text/accent | `#ef6a4d` | `#14110e` | **6.13:1** | Form error text, filled saved heart |

**Important:** do not use gold text on green/red fills (`gold on existing green` = 2.98:1; gold on
red lower), or red on gold (2.89:1). Use paper text on green/red surfaces and near-black text on
gold.

Proposed semantic custom properties (the role values are sketched in `design/tokens.css` under
`[data-theme='dark']`):

```css
[data-theme='dark'] {
  color-scheme: dark;
  --background: #14110e;
  --surface: #1e1a16;
  --surface-raised: #26211c;
  --inverse-surface: #0d0b09;
  --inverse-foreground: #f4eee2;
  --foreground: #f4eee2;
  --muted-foreground: #b3aa9c;
  --line: #f1e9da;
  --focus-ring: #f7b72b;
  --gold: #f7b72b;
  --gold-foreground: #1b1714;
  --green: #1b7047;
  --green-foreground: #f4eee2;
  --green-text: #4fbf8a;
  --red: #b63820;
  --red-foreground: #f4eee2;
  --red-text: #ef6a4d;
}
```

The future implementation may choose different exact dark surfaces after visual QA, but must keep
the contrast minimum and 3–5 colour discipline.

---

## 4. Background and surface hierarchy (future implementation)

| Level | Dark surface | Example |
| --- | --- | --- |
| 0 | `--background: #14110e` | `<html>`, body, main, outer scroll surface |
| 1 | `--surface: #1e1a16` | Search field, product card frame, dialog/drawer, standard input |
| 2 | `--surface-raised: #26211c` | Search suggestions, option list, active row / hover fill, spec table interior |
| Inverse | `--inverse-surface: #0d0b09` | Footer, How-it-works band, top announcement strip, ink primary button (deepened a touch) |
| Brand fill | gold / green / red surfaces | Keep their foreground paired via `--gold-foreground`, `--green-foreground`, `--red-foreground` |
| Photography | source image as authored | Never invert or apply a global dark filter; surround with a surface frame |

The tonal steps between the three levels are deliberately small (about 1.04–1.18:1), matching how
subtle the light theme's paper → wash step is (paper `#fbf6ea` vs wash `#eee9dd`). Hierarchy is
carried by the 2px cream line and the hard shadow, not by lightness jumps — so the **line must
never be dropped** on surfaces that sit on top of each other.

The light theme's paper photo tile inside a green collection panel is a print on a table. In dark
mode it may stay **warm light paper** as a deliberate photo/merch frame (not a generic card), or
become `--surface` with a warm line. Pick one and apply consistently to `DenimTile`, hero
polaroids and ProductCard image frames.

---

## 5. Typography colours

| Purpose | Dark-mode token | Do not use |
| --- | --- | --- |
| Headlines / body | `--foreground` (`#f4eee2`) | Pure white `#fff` (too stark), `--green` on body text |
| Secondary copy / meta | `--muted-foreground` (`#b3aa9c`) | Low-opacity `text-white/50` on dark — measure it |
| Links on dark surfaces | `--foreground`, hover `--gold` | Gold as small text on green/red |
| Gold buttons / chips | `--gold-foreground` (`#1b1714`) | `--foreground` (cream) on gold |
| Green status surface | `--green-foreground` (`#f4eee2`) | Existing green as text on dark (use brighter `--green-text`) |
| Red status surface | `--red-foreground` (`#f4eee2`) | Existing red as text on dark (use brighter `--red-text`) |
| Placeholder | `--muted-foreground` (at full opacity) | Low-opacity text below 4.5:1 |

Maintain current fonts and sizes. Same 16px search text (prevents mobile zoom), same 15px body
copy / 1.625 line-height, same Bricolage display headings and Figtree UI labels.

---

## 6. Component migration matrix

**This matrix is a future implementation guide only.** Every current component uses static light
classes (`bg-paper`, `text-ink`, `border-ink`, etc.). Dark-mode migration must cover each one,
not stop after changing the background.

| Component | Proposed dark mapping |
| --- | --- |
| `<html>`, body | Set `[data-theme='dark']` on `<html>`; background = `--background`, text = `--foreground`; set `<meta name="theme-color">` to the dark surface via `viewport` or a dynamic mechanism |
| Header / announcement bar | Header `--surface`, text `--foreground`, border `--line`; top announcement `--inverse-surface`; gold dot unchanged; search + saved controls use surface |
| Category nav | Inactive text `--foreground`; hover `--surface-raised`; active `--inverse-foreground` on `--inverse-surface`; count `--muted-foreground`; category tiles need status-paired foreground tokens |
| Hero | Canvas `--background`; highlighter + price badge gold unchanged with ink text; green panel `--green` + `--green-foreground`; photo cards remain paper or `--surface` (one consistent choice); hard shadow stays visible |
| Category tiles | `all` = `--surface` + foreground; gold unchanged; Men/Bags dark green surface + paper; Kids dark red surface + paper; selected = inverse surface + inverse foreground; icon-chip colors follow the same pairings |
| Product card | Card remains unboxed on page; image frame `--surface-raised`, border `--line`; condition badge uses status role; heart background `--surface`, border `--line`; saved heart `--red-text`; all text `--foreground` / `--muted-foreground` |
| Filters / select | Inactive `--surface` + foreground + line; active `--inverse-surface` + `--inverse-foreground`; gold filter chips retain ink text on gold |
| Featured Denim Drop | Green panel uses dark-theme `--green` + paper; tile remains paper photo card (or surface) with `--line` border; gold CTA keeps near-black foreground |
| How it works | Inverse surface (deep charcoal) + foreground; gold eyebrow/icons unchanged; dividers `--line` with a validated opacity (do not assume `border-paper/20` remains sufficient) |
| Sell band | Gold unchanged with near-black text; CTA uses inverse surface + foreground; paper shadow role should shift to a visible dark outline/offset shadow (test) |
| Footer | Inverse surface + foreground; links foreground → gold hover; line uses `--line`; gold accents unchanged |
| Mobile tab bar | `--surface`, `--line` top edge; labels foreground; Sell chip remains gold + ink; Saved heart = `--red-text` |
| Mobile menu / Saved drawer | Popup `--surface`, text foreground, borders `--line`, hard shadow dark; backdrop remains a black translucent scrim (darkened page still needs it) |
| Quick view / Sell dialog | Popup `--surface`; inputs also `--surface-raised` or surface; all text foreground/muted; close background surface; gold/reserved state uses gold/ink pair; errors `--red-text` |
| `components/ui/button.tsx` | **Currently unused**; its `dark:` styles are irrelevant unless the component is adopted and restyled |

Search code for `bg-paper`, `text-ink`, `border-ink`, `text-paper`, `text-green`, `bg-green`,
`text-red`, `bg-red`, `var(--ink)` and `var(--paper)` before considering the migration complete.
A class may encode an intentional pairing (e.g. `bg-gold text-ink`) and should **not** be
replaced indiscriminately.

---

## 7. Borders, focus and shadows

- Structural outline: proposed warm neutral `--line: #f1e9da`, 2px. Contrast against background
  15.59:1; meets the non-text ≥3:1 threshold by a wide margin. 1px separators can use the same
  token at a measured opacity.
- Avoid a 14%-opacity white border on charcoal: it may fade too far; use the solid `--line` token
  for controls and primary card frames.
- Focus: global ring changes from ink to **gold** (`outline: 2px solid var(--focus-ring);
  outline-offset: 2px`). Gold on charcoal is 10.54:1. Never remove an outline on a dark surface.
- Hard shadows: mirror the light theme. In light mode outline and shadow are both the strongest
  contrast extreme (`var(--ink)` on paper); in dark mode they become the warm cream `--line`
  (`#f1e9da`) on charcoal, so buttons, tiles and sheets keep their offset "printed block" look.
  A near-black shadow would be almost invisible on `#14110e` and the identity would disappear.
  Proposed `--shadow-color: #f1e9da` in `design/tokens.css`; it is a tuning knob — if visual QA
  finds full-strength cream too loud, soften the single token rather than dropping shadows on
  individual components. Never use gold shadows or a blurred glow.
- On the mustard Sell band, the light theme's paper shadow becomes dark ink in dark mode (a cream
  or near-black offset both read against mustard; choose the one that matches the band's CTA
  treatment and verify contrast).
- Subtle depth should come from the 3-level surface hierarchy and the 2px line, not from blurred
  shadows or gradients.

---

## 8. Buttons

| Variant | Dark-mode treatment |
| --- | --- |
| Ink primary (`bg-ink text-paper`) | Map to `--inverse-surface` / `--inverse-foreground`; keep 2px line, hard shadow, same press feedback |
| Gold accent (`bg-gold text-ink`) | Unchanged: mustard fill + `--gold-foreground` near-black text |
| Paper outline (`bg-paper text-ink`) | Map to `--surface` + `--foreground`, 2px `--line` border; hover to `--surface-raised` or gold tint |
| Text link on dark | Foreground, 2px underline; hover gold; visible gold focus |
| On gold full-width band | Near-black CTA / paper text in light theme currently; in dark mode use inverse-surface + cream foreground with a cream hard shadow (mirror of ink button + paper shadow), and verify contrast |

The press translation still matches the hard shadow (2px → 0.5; 4px → 1), independent of theme.

---

## 9. Inputs

- Background: `--surface` (or raised for search suggestion internals); text `--foreground`;
  placeholder `--muted-foreground` (solid colour, not low opacity); 2px `--line` outline;
  focus outline 2px gold + 2px offset.
- Select option menus must also use dark surfaces where native/browser styling allows it; test on
  Chrome Android and Safari iOS (native `<select>` popup may not be fully themeable).
- Error: `--red-text` with icon and descriptive text; `aria-invalid` + `aria-describedby` remain.
- Keep search 16px, form inputs 15px and 44px tall.

---

## 10. Product images and media

- Keep source photography untouched: no `filter: brightness()`, `invert()`, `mix-blend-mode`,
  transparent wash, or opacity overlay on the product itself.
- Preserve `alt` text and 4:5 aspect ratio.
- Frame: choose warm paper (signature print/frame) or `--surface` + `--line`; do not add a
  decorative halo.
- Hero collage's green backing and stripe trim remain recognisable; darken only the backing
  palette if necessary, not the imagery.

---

## 11. Theme switching, persistence and flash prevention

**Not implemented.** There is no switch and no preference persistence.

When an authorised implementation is undertaken, choose a default and preference model explicitly:

- **Proposed default:** `system`, with explicit `light` / `dark` override. Never silently force
  dark mode for everyone or read only `prefers-color-scheme` when a saved override exists.
- **Proposed storage:** a server-readable, same-site cookie such as `theme=dark|light|system`
  (or the existing auth/session store if one is later authorised). Cookie lets the root layout set
  `<html data-theme>` before first paint. Do **not** default to `localStorage` as the only store;
  it cannot be read by a Server Component and can cause a flash. If cookie is not available, a
  tiny pre-hydration inline script can read a validated localStorage preference and set the
  attribute before paint — use CSP-safe Next.js nonce/integration and keep script minimal.
- **No flash (FOUC):** determine theme before HTML/first paint (cookie from `cookies()` in the
  root layout is the preferred pattern); set `data-theme` on `<html>`, `color-scheme: dark`, and
  correct `themeColor`. Do not set theme in a `useEffect` after hydration — the user will see the
  wrong paper background first.
- **Toggle UI:** if added, a 44px outlined button with Sun/Moon icons from lucide, visible text or
  accessible name "Use dark theme" / "Use light theme", `aria-pressed` reflects dark; do not
  use an icon-only unlabeled control. Keep it in mobile menu or footer so the header does not
  become crowded.
- **System updates:** if mode is `system`, listen to `matchMedia('(prefers-color-scheme: dark)')`
  and clean up the listener; do not override explicit user choice.
- **Provider:** Next.js 16 `headers()`/`cookies()` are async; root layout must `await cookies()`.
  Avoid adding a theme provider library unless the project needs more than one simple preference.

This section is a proposed implementation approach — no theme cookie, toggle or persistence
exists today.

---

## 12. Status colours and order/payment states

Keep status semantics distinct and never claim a state not backed by real data.

| Meaning | Proposed dark role | Pairing |
| --- | --- | --- |
| Like new / verified / success | `--green` surface + `--green-foreground`, or `--green-text` on dark | Text retains "Like new" / "Verified" label; do not use colour alone |
| Great / primary / attention | gold surface + ink text | Contrast 9.97:1; use sparingly |
| Good / neutral | surface + foreground | Keep the label visible |
| Error / destructive | `--red` surface + `--red-foreground`, or `--red-text` on dark | Pair icon + message; no red-only cue |
| Pending order | muted foreground + surface | Label "Pending" |
| Payment status | separate order status | COD: "Unpaid" → "Paid on delivery" (only when a real order system exists) |

Order status and payment status must remain **separate**. Do not add card/MoMo gateway states,
fake payment buttons, simulated order success or fake seller verification to make dark mode look
complete.

---

## 13. Accessibility and contrast checks

- Text contrast: at least 4.5:1 for body/small text, 3:1 only for large text (≥24px regular /
  ≥18.66px bold). The proposed palette's primary pairs are above 4.5.
- Non-text boundaries/icons: at least 3:1 against adjacent surfaces; solid `--line` on charcoal
  exceeds it. Soft/low-opacity borders need explicit measurement.
- Keyboard focus: 2px gold ring + 2px offset on dark surfaces; retain visible focus for all buttons,
  links, inputs, selects and dialog close controls.
- Reduced motion: same requirements as light mode. Dark mode does not justify animated theme
  transitions; if theme transition is used, fade colour only ≤150ms and disable for reduced-motion.
- Test contrast for hover, active, disabled, error and selected states; do not only test default.
- Test Windows High Contrast / `forced-colors` separately — colour tokens may be overridden.
- Automated axe and screen-reader tests are not currently configured; do not claim conformance
  until tested.

---

## 14. Verification before shipping (proposed checklist)

1. Implement token roles and migrate every fixed-colour storefront component (search `bg-paper`,
   `text-ink`, etc.; see §6).
2. Set the theme before first paint from a server-readable cookie or validated pre-paint script;
   verify no flash on cold reload with light and dark saved preference.
3. Update `viewport.themeColor` / `colorScheme` strategy and check the mobile browser chrome.
4. Take screenshots in **both** modes at 390×844 and 1440×900; inspect product photos, category
   tiles, hero, both bands, dialogs, search popover, mobile tab bar, header and footer.
5. Test contrast for all text + surface states (including disabled, hover, selected and errors)
   with axe/Lighthouse or a contrast calculator; record pair ratios.
6. Keyboard test: skip link, header, search combobox, filters, quick-view, saved sheet, menu,
   sell dialog, theme switch; focus must be visible in every theme.
7. Reduced motion test (emulate system preference) and screen-reader label check.
8. Android Chrome + iOS Safari spot check — native `<select>`, status-bar theme, safe areas, theme
   persistence after reload.
9. Run `pnpm exec tsc --noEmit` and `pnpm build`, verify no hydration mismatch or console error.

**Until this checklist is complete, dark mode is a proposal, not a supported theme.**
