# THRIFTED frontend — backend integration guide

This branch (`v0/thrifted-marketplace-frontend`) is the complete THRIFTED marketplace
frontend, built to sit in front of the **existing** THRIFTED backend. It does not
replace or reshape that backend.

> **What is demo today.** Every screen runs against an isolated in-browser demo
> backend (`lib/demo/*`) with sample data. Sign-in uses three shared demo accounts
> and a shared password (`demo1234`). Nothing here is a real payment, a real
> customer record or production analytics.

---

## 1. What is in this branch

| Area | Route(s) | Notes |
| --- | --- | --- |
| Public storefront | `/` | Hero, categories, filterable new arrivals, Denim Drop, popular pieces, how-it-works, buying desk |
| Catalogue | `/shop` (`?q=`, `?category=`) | Search, category, size, condition, price, availability, sort, grid/list, pagination, empty states, loading skeleton |
| Product detail | `/product/[id]` | Gallery, condition, size, stock, add to cart, save, make an offer, COD/delivery info, related pieces |
| Saved / Cart / Checkout | `/saved`, `/cart`, `/checkout`, `/checkout/success/[orderId]` | COD only; delivery or free pick-up; guest checkout allowed |
| Help & policies | `/help` | Buying steps, delivery, returns, contact, FAQ |
| Auth | `/sign-in`, `/register`, `/forgot-password` | Demo auth seam for Firebase Authentication |
| Customer account | `/account`, `/account/orders`, `/account/orders/[id]`, `/account/offers`, `/account/messages`, `/account/messages/[threadId]`, `/account/notifications`, `/account/addresses`, `/account/settings` | Orders, offers, messaging, notifications, addresses, profile |
| Store owner | `/owner`, `/owner/inventory`, `/owner/inventory/new`, `/owner/inventory/[id]`, `/owner/orders`, `/owner/orders/[id]`, `/owner/offers`, `/owner/messages`, `/owner/messages/[threadId]`, `/owner/settings` | Single-owner desk |
| Super admin | `/admin`, `/admin/products`, `/admin/products/new`, `/admin/products/[id]`, `/admin/orders`, `/admin/orders/[id]`, `/admin/customers`, `/admin/customers/[id]`, `/admin/sellers`, `/admin/messages`, `/admin/messages/[threadId]`, `/admin/offers`, `/admin/notifications`, `/admin/settings` | Analytics, product/order/customer/seller/messaging/offer management, announcements |

Shared systems:

- `app/globals.css` — THRIFTED tokens (paper, ink, gold, green, red), role-based
  dark palette (`[data-theme='dark']`), hard shadows, kente stripes, focus ring.
- `components/ui-kit/*` — Button (+ variants), Field/inputs, badges, Modal/Confirm,
  EmptyState, Skeletons, charts (accessible bar/column lists).
- `components/store/*` — storefront shell, header, search, footer, mobile nav, sell desk.
- `components/account/*`, `components/messages/*`, `components/dashboard/*`,
  `components/owner/*`, `components/admin/*` — account and dashboard views.
- `lib/types.ts` — portable domain types.
- `lib/format.ts` — price/size/date formatting, labels, image library.
- `lib/services/contracts.ts` — **the integration seam** (see §2).
- `lib/demo/seed.ts`, `lib/demo/backend.ts` — demo data + demo implementation.
- `components/providers/marketplace-provider.tsx` — React context that exposes
  `{ state, backend, hydrated }`; every view reads state and calls `backend.*`.
- `lib/services/authorization.ts` — UI routing guards only (not security).

---

## 2. The integration seam — `ThriftedServices`

`lib/services/contracts.ts` defines `ThriftedServices`, the full method surface
the UI is written against. `DemoBackend` (`lib/demo/backend.ts`) implements it
with an in-memory store persisted to `localStorage` under `thrifted-demo-v1`.

To connect production, replace `createDemoBackend()` in
`components/providers/marketplace-provider.tsx` with an adapter that implements
`ThriftedServices` in front of the existing backend. No page or component needs
to change beyond how the provider obtains state (see §8).

| Contract | Methods | Wire to |
| --- | --- | --- |
| `AuthService` | `signIn`, `register`, `requestPasswordReset`, `signOut`, `updateProfile` | Firebase Authentication (existing), profile fields from the existing customer record |
| `CatalogService` | `createProduct`, `updateProduct`, `setProductPublished`, `archiveProduct`, `deleteProduct` | Existing product store (Supabase), owner/admin authorised |
| `CartService` | `addToCart`, `setCartQuantity`, `removeFromCart`, `clearCart`, `toggleSaved` | Local cart/session in production unless the existing app already has a server cart; saved items belong to the customer record |
| `OrderService` | `placeOrder`, `updateOrderStatus` | Existing checkout logic + orders store. Recompute prices, stock and delivery fee server-side. |
| `OfferService` | `makeOffer`, `respondToOffer` | Existing offers store; staff actions authorised server-side |
| `MessagingService` | `startConversation`, `sendMessage`, `markConversationRead` | Existing secure messaging implementation |
| `NotificationService` | `markNotificationRead`, `markAllNotificationsRead`, `broadcastAnnouncement` | Existing notifications; broadcasts must be a backend function, not a client call |
| `AddressService` | `addAddress`, `updateAddress`, `removeAddress`, `setDefaultAddress` | Customer addresses, scoped to the signed-in customer |
| `StoreSettingsService` | `updateSettings` | Single-row store settings; owner/admin authorised |
| `CustomerService` | `setCustomerStatus` | Super admin only (`is_thrifted_admin()`); do not expose to seller role |
| `DemoLifecycle` | `hydrate`, `resetDemo` | Demo only — drop in production |

`lib/services/contracts.ts` also documents `MediaService.upload`. The demo
product editor reads a local file as a data URL (browser storage only). In
production, uploads go to Cloudflare R2 through the existing media worker and
only the returned public URL is saved on the product.

### Mapping notes (do not invent schema)

The existing repository is the source of truth for tables, columns, RLS and
edge functions. The frontend DTOs in `lib/types.ts` are deliberately simple so
they can be projected from the real records:

- **Product** — `id`, `name`, `brand`, `price`, `originalPrice?`, `size`,
  `condition` (`Like new` / `Great` / `Good`), `category`, `image` + `images[]`,
  `location`, `listed`, `hoursAgo`, `sellerId`, `description`, `tags[]`,
  `stock`, `published`, `archived`, `collection?`.
- **Order** — `id` (display ID such as `THR-1054`), `createdAt`, `customerId`,
  `customerName`, `phone`, `fulfilment` (`delivery` | `pickup`), optional
  `address` / `pickupPoint`, `items[]` (snapshot of name, brand, image, size,
  condition, unit price, quantity), `subtotal`, `deliveryFee`, `total`,
  `status`, `paymentMethod: 'cod'`, `paymentStatus`, `note?`, `timeline[]`.
- **Offer** — product/customer references, `amount`, `askingPrice`, `message?`,
  `createdAt`, `expiresAt`, `status`, `respondedAt?`.
- **Conversation / Message** — customer + subject + optional `orderId`,
  `updatedAt`, messages with `sender` (`customer` | `store`), `body`, `at`, `read`.
- **Notification** — `audience` (`customer` | `admin`), optional `customerId`,
  `kind` (`order` | `offer` | `message` | `promo` | `alert`), `title`, `body`,
  `href?`, `createdAt`, `read`.
- **Seller** — single record for the owner today (`authorization: 'store_owner'`).

Nothing in the demo introduces tables, migrations, RLS policies, API endpoints,
payment gateways or seller permissions. Where a field is not supplied by the
existing backend today, project it in the adapter or hide the UI that needs it.

---

## 3. Authentication (Firebase) — how the seam works

- The demo accounts in `DEMO_ACCOUNTS` (`lib/demo/backend.ts`) exist only to
  make the built frontend explorable:
  - `akosua@thrifted.demo` — customer (`cust-1`, Akosua Mensah)
  - `owner@thrifted.demo` — store owner
  - `admin@thrifted.demo` — super admin
  - shared password `demo1234`
- Production: replace `AuthService` with Firebase Authentication calls
  (`signInWithEmailAndPassword`, `createUserWithEmailAndPassword`,
  `sendPasswordResetEmail`, `signOut`). The signed-in user's role/capability
  comes from the backend's existing authorisation checks, not from a client
  field. `SessionUser.role` in the adapter should be derived from the verified
  server response.
- The account form also validates names, emails, phone numbers and passwords in
  the UI; the backend must still validate everything it accepts.

### Authorisation — read this before wiring

- `lib/services/authorization.ts` (`canAccessOwner`, `canAccessAdmin`) only
  chooses which dashboard shell to render. It is **not** a security boundary and
  must never be the thing that grants access.
- Super admin access must be enforced by the existing backend verification:
  verified Firebase UID + Supabase `is_thrifted_admin()`. `AuthGate` and the
  dashboard shells assume the backend rejects unauthorised reads/writes; they
  simply show an "authorisation required" state when no admin session is present.
- Store-owner access follows the existing seller/owner authorisation, which is
  independent of super admin. No new seller permissions are created by this UI.
- Do not implement admin checks with email comparisons, frontend-only role
  flags, hardcoded credentials or hidden URLs.
- Customer data is scoped by the signed-in customer: the customer order detail
  view refuses to render an order that does not belong to the session customer,
  and the messaging workspace filters to the session customer's conversations.
  The backend must enforce the same rules (RLS / conversation authorisation).
- The demo lets the super admin suspend/reactivate a customer account; with the
  adapter this maps to the existing account-status field. Suspended accounts are
  blocked from demo sign-in. Keep the production rule in the backend.

---

## 4. Checkout, orders and COD

- **Cash on Delivery is the only payment method.** There is no Stripe, Paystack,
  Mobile Money gateway or card processing in this UI, and none should be added
  without a backend/payment decision.
- `paymentMethod` is `'cod'`. `paymentStatus` is separate from fulfilment
  `status`:
  - `unpaid` → shown as "Unpaid · cash on delivery"
  - `paid_on_delivery` → shown once cash is collected
- In the demo backend, marking an order **delivered** sets `paymentStatus` to
  `paid_on_delivery`, and cancelling returns stock to inventory. In production,
  keep the order state machine and payment capture in the backend; the UI only
  sends the requested transition.
- The demo checkout computes delivery fee from the store settings (free over the
  threshold, free for pick-up), validates the form and creates a demo order.
  **Never trust client-computed totals in production.** Recompute subtotal,
  delivery fee and total server-side from the products and settings, then return
  the authoritative order.
- Fulfilment flow used by the UI: `pending → confirmed → packed → shipped →
  delivered`, with `cancelled` available before delivery. Pick-up orders skip
  `shipped`. Closed orders (`delivered`, `cancelled`) cannot change.
- The demo order ID is `THR-####`. Map to the real order identifier in the
  adapter if it differs; keep the display ID separate from the internal key if
  needed.
- Order notifications (`order`, `offer`, `message`) in production should be
  created by the backend when the underlying mutation happens, not by the browser.

---

## 5. Offers, messaging, notifications

- **Offers**: customers sign in to send an offer below the asking price on a
  published, in-stock piece. Staff accept or decline from `/owner/offers` or
  `/admin/offers`. The customer receives a notification either way. The UI
  treats accepted/rejected/expired/pending as stored states. Expiring stale
  offers after 48 hours needs a scheduled backend job in production — the demo
  does not auto-expire.
- **Accepted offers** are a notification state in this frontend; there is no
  automatic repricing at checkout. If the existing backend supports buying at an
  accepted offer price, add that price server-side in `placeOrder`; otherwise keep
  the customer message directing them to checkout at the asking price.
- **Messaging**: customers start conversations from an order (the order number
  and subject are attached) or reply in `/account/messages`. Staff answer from
  the owner/admin inbox. The existing secure messaging implementation must stay
  responsible for conversation authorisation, encryption and message integrity;
  the frontend never bypasses it and only renders conversations returned for the
  signed-in party.
- **Notifications**: the customer notifications page and the admin notification
  feed read the same `Notification` shape. Links use `/account/...` for
  customers and `/admin/...` for admins. Announcements are a demo broadcast to
  active customers in the browser; production fan-out belongs in a backend
  function with proper authorisation.

---

## 6. Store settings and storefront content

- Store name, tagline, contact details, hours, announcement, delivery fee, free
  delivery threshold, pick-up points, delivery information and returns policy are
  edited in `/owner/settings` and `/admin/settings`. In the demo they update the
  header announcement, footer, checkout fees and product delivery panel live
  because everything reads from the same state.
- Production: load settings once (server or shared fetch) and pass them down;
  checkout must still recompute fees server-side from those settings.
- Policies also appear on `/help` (static copy in that page). Keep the help page
  copy in sync with the settings, or render it from the settings fetch when you
  wire the backend.

---

## 7. Media

- Product photos live in `public/products/*` and are pooled in
  `PRODUCT_IMAGE_LIBRARY` (`lib/format.ts`). The product editor lets staff pick
  from the library or upload a local image (demo, data URL, ≤ 1.2 MB).
- Production: call the existing Cloudflare media worker/R2 upload from
  `MediaService.upload` and store only the returned URL. Next `<Image>` is
  configured to optimise local images; add the R2 hostname to
  `images.remotePatterns` when you switch sources.

---

## 8. Porting into the existing React/Vite app

The UI is intentionally modular and framework-light. In this workspace it runs
on Next.js 16 (App Router), but nothing in the components depends on server
rendering or API routes:

1. **Move the folders**: `components/{ui-kit,store,account,messages,dashboard,owner,admin,providers}`
   and `lib/{types.ts,format.ts,services,demo,theme.ts}`.
2. **Routing**: replace `next/link` with the existing app's router link, and
   `next/navigation` (`useRouter`, `usePathname`, `useSearchParams`, `useParams`)
   with the React Router equivalents. Dynamic pages receive ids as props in this
   build — pass them from React Router params instead.
3. **Images**: replace `next/image` with the existing image component or plain
   `<img>` with the same `sizes`/aspect-ratio wrappers.
4. **Styles**: copy `app/globals.css` tokens/utilities into the Vite app's
   Tailwind v4 entry stylesheet, keeping the `@theme inline` token mapping and the
   `[data-theme='dark']` block.
5. **Provider**: mount `ToastProvider` + `MarketplaceProvider`, and swap
   `createDemoBackend()` for the production `ThriftedServices` adapter. If the
   existing app needs server state (React Query, SWR, Supabase realtime), hydrate
   the provider from those sources and keep the same `backend.*` method surface.
6. **Theme**: the Next build stores the choice in a `thrifted-theme` cookie read
   on the server to avoid a flash. In Vite, read the same cookie or validated
   localStorage before first paint (tiny inline script) and set
   `data-theme` on `<html>`; `ThemeToggle` already updates the attribute + cookie.
7. **Fonts**: Bricolage Grotesque (display) + Figtree (sans) are loaded via
   `next/font/google` in `app/layout.tsx`. Load the same two families in the Vite
   app and expose `--font-bricolage` / `--font-figtree`.
8. **Route table** (§1) maps 1:1 to routes for the React Router config.

---

## 9. Demo behaviour and known limitations (say what is real)

- Demo data is sample data (`lib/demo/seed.ts`), stored in this browser
  (`localStorage: thrifted-demo-v1`). "Reset demo data" in the footer or account
  settings restores the seed. Other browsers/devices see their own copy.
- Demo sign-in accepts the three demo accounts (plus accounts registered in this
  browser, with the shared demo password). It is not secure and must be replaced
  by Firebase Authentication.
- Demo uploads become data URLs in local storage. Real uploads belong in R2.
- Offer expiry, notification fan-out, order notifications and stock restoration
  are demo logic; production belongs in backend functions/triggers.
- Charts in `/admin` are computed from the sample dataset in the browser and
  labelled as demo analytics. They are not production statistics.
- Dark mode is complete (tokens + `data-theme` cookie + toggle in header, mobile
  menu and dashboards). Theme is read on the server so there is no flash.
- No automated test suite or accessibility audit is included in this repo.

---

## 10. Suggested verification after wiring a real backend

1. Sign in with a real Firebase account and confirm the role comes from the
   backend response; a customer/owner session must not open `/admin`.
2. Request `/admin` directly while signed out, as a customer and as the admin —
   expect routing guard, gate screen, and real admin access respectively; repeat
   API calls to confirm the backend rejects unauthorised requests.
3. Place a COD delivery order and a pick-up order; confirm totals, delivery fee,
   stock decrement and order timeline are server-authoritative.
4. Advance the order through every status as owner and as admin; confirm payment
   status flips only on delivery and the customer notification arrives.
5. Send an offer as a customer, accept/decline as staff, check notifications.
6. Message from an order as a customer, reply as staff, and confirm a customer can
   never read another customer's conversation.
7. Suspend a customer as super admin and confirm sign-in is blocked server-side;
   reactivate.
8. Edit store settings and confirm the shopfront, checkout fees and footer update.
9. Upload a product photo through the media worker and confirm the stored URL.
10. Run keyboard-only and mobile-width checks (390 px) for the changed flows.
