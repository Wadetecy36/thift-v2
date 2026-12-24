# THRIFTED Buyer-to-Seller Messaging Foundation

Defined by forward-only migration `supabase/migrations/20261223190000_marketplace_messaging.sql`.

## Tables

### `public.marketplace_conversations`

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | Primary key (`gen_random_uuid()`) |
| `buyer_uid` | `text` | Buyer Firebase UID (`1..128` trimmed chars), immutable |
| `seller_uid` | `text` | Seller Firebase UID (`1..128` trimmed chars), must match `listings.seller_id`, immutable |
| `listing_id` | `uuid` | FK -> `public.listings(id) on delete cascade`, immutable |
| `last_message_at` | `timestamptz` | Updated server-side on committed message insert |
| `last_message_preview` | `text` | Truncated preview (`<= 200` chars) maintained server-side |
| `last_message_sender_uid` | `text` | Must match `buyer_uid` or `seller_uid`, maintained server-side |
| `buyer_unread_count` | `integer` | Non-negative (`>= 0`), maintained server-side |
| `seller_unread_count` | `integer` | Non-negative (`>= 0`), maintained server-side |
| `buyer_last_read_at` | `timestamptz` | Maintained server-side when buyer reads incoming messages |
| `seller_last_read_at` | `timestamptz` | Maintained server-side when seller reads incoming messages |
| `created_at`, `updated_at` | `timestamptz` | Auto-set timestamps |

Key constraints:
- `buyer_uid <> seller_uid` prevents self-conversations.
- `unique (buyer_uid, seller_uid, listing_id)` prevents duplicate threads for the same buyer, seller, and listing.
- `BEFORE INSERT` trigger ensures `listing_id` exists, `listing.status = 'published'`, `seller_uid = listing.seller_id`, and resets unread/preview fields to clean initial defaults.

### `public.marketplace_messages`

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | Primary key (`gen_random_uuid()`) |
| `conversation_id` | `uuid` | FK -> `public.marketplace_conversations(id) on delete cascade`, immutable |
| `sender_uid` | `text` | Sender Firebase UID (`1..128` trimmed chars), must equal caller `sub` |
| `recipient_uid` | `text` | Resolved/verified against the other conversation participant via `BEFORE INSERT` trigger |
| `body` | `text` | Message text (`<= 2000` chars); non-empty unless attachment metadata is present |
| `client_message_id` | `text` | Optional client idempotency key (`unique (conversation_id, sender_uid, client_message_id)` when non-null) |
| `attachment_key` | `text` | Optional R2 object key (`<= 512` chars, path-traversal guarded) |
| `attachment_url` | `text` | Optional `https://` URL (`<= 2048` chars) |
| `attachment_mime` | `text` | Optional `'image/jpeg'`, `'image/png'`, or `'image/webp'` |
| `attachment_size_bytes` | `integer` | Optional (`1..10485760` bytes) |
| `created_at` | `timestamptz` | Default `now()` |
| `delivered_at` | `timestamptz` | Null on insert; set monotonically by recipient delivery ack |
| `read_at` | `timestamptz` | Null on insert; implies `delivered_at is not null` |

## Indexes & Unread Calculation Strategy

- **Inbox queries**: `(buyer_uid, last_message_at desc nulls last, created_at desc, id desc)` and `(seller_uid, last_message_at desc nulls last, created_at desc, id desc)`.
- **Deterministic message pagination**: `(conversation_id, created_at asc, id asc)` and `(conversation_id, created_at desc, id desc)`.
- **Fast unread badge count**: Trigger-maintained `buyer_unread_count` and `seller_unread_count` plus partial indexes `where buyer_unread_count > 0` and `where seller_unread_count > 0` allow `public.get_unread_marketplace_message_count()` to compute the global badge in `O(unread conversations)` without scanning `marketplace_messages`.
- **Unread recipient lookup**: Partial index on `(recipient_uid, conversation_id, created_at asc, id asc) where read_at is null`.

## Security & RLS Model

- Both tables have `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`.
- Restrictive baseline policies on `anon, authenticated` require `public.is_thrifted_firebase_jwt() is true`.
- `marketplace_conversations`:
  - `anon, authenticated` hold only `SELECT, INSERT` (no `UPDATE` or `DELETE` grants).
  - `SELECT`: `buyer_uid = sub` OR `seller_uid = sub` OR `public.is_thrifted_admin() is true`.
  - `INSERT`: `buyer_uid = sub`, `buyer_uid <> seller_uid`, published listing matching `seller_uid`.
- `marketplace_messages`:
  - `anon, authenticated` hold `SELECT, INSERT, UPDATE (delivered_at, read_at)` (no `DELETE` grant).
  - `SELECT`: conversation participant (`sender_uid`/`recipient_uid` or parent conversation check) OR `public.is_thrifted_admin() is true`.
  - `INSERT`: `sender_uid = sub` AND caller is `buyer_uid` or `seller_uid` on the parent conversation; trigger derives/validates `recipient_uid` and zeroes `delivered_at`/`read_at`.
  - `UPDATE`: only `recipient_uid = sub` can advance `delivered_at` / `read_at`; `guard_marketplace_message_update()` rejects any edits to `id`, `conversation_id`, `sender_uid`, `recipient_uid`, `body`, `client_message_id`, `attachment_*`, or `created_at` and enforces monotonic timestamps.

## Realtime & Expected Client Integration

Both `public.marketplace_conversations` and `public.marketplace_messages` are idempotently added to `supabase_realtime`, so Postgres Changes events respect the RLS policies above when `supabase.realtime.setAuth(firebaseIdToken)` is set.

### Expected Client Flow
1. **Authenticate Realtime**: Call `supabase.realtime.setAuth(firebaseIdToken)` before subscribing and on Firebase `onIdTokenChanged`.
2. **Start / Open Chat**: Call `supabase.rpc('get_or_create_marketplace_conversation', { p_listing_id })` instead of risking duplicate client inserts.
3. **Hydrate Inbox & Unread Badge**:
   - Query `marketplace_conversations` ordered by `last_message_at.desc.nullslast,created_at.desc,id.desc`.
   - Read unread totals directly from `buyer_unread_count` / `seller_unread_count` (or `supabase.rpc('get_unread_marketplace_message_count')`).
4. **Paginate Messages Deterministically**: Order by `created_at.asc,id.asc` (or `created_at.desc,id.desc` with `(created_at, id)` cursor pagination).
5. **Send Message**: `insert` into `marketplace_messages` with `conversation_id`, `sender_uid` (current Firebase UID), `body` (and optional `client_message_id` UUID for retry idempotency + optional R2 attachment fields).
6. **Acknowledge Delivery & Read**:
   - When incoming messages arrive while online/hydrated, call `supabase.rpc('ack_marketplace_messages_delivered', { p_conversation_id })`.
   - When opening or viewing an active thread, call `supabase.rpc('mark_marketplace_messages_read', { p_conversation_id })` to mark messages read and reset the caller's unread counter atomically.
7. **Live Updates**: Subscribe to `postgres_changes` on `marketplace_conversations` (e.g., `buyer_uid=eq.<uid>` and `seller_uid=eq.<uid>`) and `marketplace_messages` (`recipient_uid=eq.<uid>` and active `conversation_id=eq.<id>`), triggering a reconciliation fetch after `SUBSCRIBED` and on reconnects.
