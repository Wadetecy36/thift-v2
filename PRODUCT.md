# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

*(Inferred from repository and prior briefs — update anytime to override.)*

- **Primary buyers:** Shoppers across Ghana (Accra, Kumasi, Takoradi, Tema, and nationwide) looking for affordable, curated vintage and second-hand clothing, shoes, bags, and accessories priced in Ghana Cedis (GHS).
- **Sellers:** Local closet owners and thrift curators listing one-of-one (single-stock) or multi-stock pieces, accepting Mobile Money (MTN MoMo, Telecel Cash, AT Money), and negotiating offers directly with buyers.
- **Administrators:** Business owner / super admins managing live inventory, product photos, pricing, and stock via `/admin`.

## Product Purpose

THRIFTED gives second-hand and vintage garments a clear, trustworthy online marketplace in Ghana so buyers can judge condition honestly before buying and sellers can turn unworn clothing into cash without messy DM threads.

## Positioning

Unlike general classifieds or informal social-media thrift pages, every garment on THRIFTED is graded on a transparent 4-tier vintage cloth condition scale (**Minted**, **Slight use**, **Worn**, **Thrift**), shows real stock counts (`1 of 1` or remaining quantity), and supports structured price-offer negotiation and direct checkout in GHS.

## Operating Context

- **Currency:** Integer pesewas / Ghana Cedis (`GH₵` / `GHS`).
- **Delivery:** Pickup & Rider Delivery, Pickup only, or Rider Delivery across Ghana cities.
- **Payments:** MTN MoMo, Telecel Cash, AT Money.
- **Authentication & Backend:** Firebase Authentication (sole identity provider) + Supabase PostgreSQL, Storage, RLS, and Realtime (hosted `listings.condition` constraint preserved as `'New' | 'Slightly used' | 'Used'`, mapped cleanly from the 4-tier display grade stored in `garment_art.conditionGrade`).

## Capabilities and Constraints

- Preserve existing React 19, TypeScript, Vite, Tailwind CSS 4, and Motion architecture.
- Keep zero mock/fake statistics, fabricated discounts, or unverified claims (`previousPrice > price` for any markdown label).
- Preserve both light and dark themes and existing accessibility controls (large text, high contrast, underline links, reduced motion).
- Maintain existing Android wrapper / PWA install flows without breaking mobile web usability.

## Brand Commitments

- Brand name: **THRIFTED**
- Tone: Straightforward, trustworthy, approachable vintage & second-hand fashion — never corporate SaaS, never loud classifieds spam, never luxury pretension.

## Evidence on Hand

- Storefront catalog sourced from Supabase (`listings`, `listing_images`) with localStorage-backed demo fallback for non-migrated flows.
- Real category and condition-grade counts computed from active in-stock listings.

## Product Principles

1. **Honest grading first:** Every listing surfaces its cloth condition grade (`Minted`, `Slight use`, `Worn`, `Thrift`) clearly and consistently.
2. **Garments lead, chrome recedes:** Photography, price, size, and condition take priority over banners, badges, and decorative noise.
3. **Calm, scannable discovery:** Clear filtering by category, condition, price, location, and offers without redundant shortcut grids.
4. **Plain human language:** Everyday shopping actions (`Search`, `Sell an item`, `Make offer`, `Load more`) over technical jargon or all-caps clutter.

## Accessibility & Inclusion

- WCAG AA contrast (≥ 4.5:1 body text, ≥ 3:1 large text) in both light and dark themes.
- Visible keyboard `focus-visible` rings, ≥ 40px desktop / ≥ 44px mobile touch targets, and full `prefers-reduced-motion` support.
- Built-in accessibility modal (Large text, High contrast, Underline links, Reduce motion).
