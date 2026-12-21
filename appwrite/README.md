# THRIFTED Appwrite Messaging Functions (Phase 1)

Isolated backend Functions for THRIFTED's persistent buyer-seller messaging experiment.
Firebase Authentication and Supabase remain completely unchanged.

## Functions

| Function | Directory | Entry point | Runtime | Execute access | Dependencies |
| --- | --- | --- | --- | --- | --- |
| `auth-bridge` | `appwrite/functions/auth-bridge` | `lib/main.js` (from `src/main.ts`) | Node.js 22 | **`Any`** (public HTTPS; verifies Firebase RS256 JWT + rate limits) | `node-appwrite@^33.1.0` |
| `messaging-api` | `appwrite/functions/messaging-api` | `lib/main.js` (from `src/main.ts`) | Node.js 22 | **`Users`** (authenticated SDK `createExecution`; verifies `x-appwrite-user-jwt` via `Account.get()`) | `node-appwrite@^33.1.0` |

## Build Commands

```bash
npm --prefix appwrite/functions/auth-bridge run build
npm --prefix appwrite/functions/messaging-api run build
```

## Exact Least-Privilege API Key Scopes (Based on Actual SDK Calls)

### `auth-bridge` API Key
Code calls: `users.get`, `users.create`, `users.updatePrefs`, `users.createToken`, `tablesDB.getRow`, `tablesDB.createRow`, `tablesDB.incrementRowColumn`, `tablesDB.updateRow`.
- `users.read`
- `users.write`
- `rows.read`
- `rows.write`
- *(Verify in Console whether `users.createToken` also requires `tokens.write` on your Cloud version; only add it if `users.createToken` returns a scope error.)*
- **Do NOT grant**: `databases.write`, `tables.write`, `columns.write`, `files.*`, `keys.*`.

### `messaging-api` API Key
Code calls: `tablesDB.createTransaction`, `tablesDB.updateTransaction`, `tablesDB.getRow`, `tablesDB.listRows`, `tablesDB.createRow`, `tablesDB.updateRow`, `tablesDB.incrementRowColumn`, `tablesDB.decrementRowColumn`, `storage.getFile`, `storage.getFileDownload`, `storage.updateFile`, `storage.deleteFile`.
(`verifyAppwriteJwt` uses a separate JWT-bound client with **no API key**.)
- `rows.read`
- `rows.write`
- `files.read`
- `files.write` (covers `updateFile` and `deleteFile`)
- **Do NOT grant**: `users.*`, `databases.write`, `tables.write`, `columns.write`, `buckets.*`, `keys.*`.
- *(Note: Appwrite Cloud Console may require `databases.read` / `tables.read` alongside `rows.read` if your key UI enforces hierarchical scopes — enable only if prompted.)*

## Required Environment Variables (Appwrite Cloud Console — never commit values)

### `auth-bridge`
- `APPWRITE_FUNCTION_API_ENDPOINT` (auto-injected by Appwrite Cloud; fallback `APPWRITE_ENDPOINT`)
- `APPWRITE_FUNCTION_PROJECT_ID` (auto-injected by Appwrite Cloud; fallback `APPWRITE_PROJECT_ID`)
- `APPWRITE_API_KEY` (scoped as above)
- `FIREBASE_PROJECT_ID` (`thrifted-173b8`)
- `ALLOWED_ORIGINS` — comma-separated exact origins (never `*`)
- Optional: `APPWRITE_DATABASE_ID` (`thrifted_messaging`), `APPWRITE_RATE_LIMITS_TABLE_ID` (`rate_limits`), `REQUIRE_EMAIL_VERIFIED` (`false`), `TOKEN_TTL_SECONDS` (`300`), `IP_RATE_LIMIT_MAX` (`20`), `IP_RATE_LIMIT_WINDOW_SECONDS` (`60`), `UID_RATE_LIMIT_MAX` (`10`), `UID_RATE_LIMIT_WINDOW_SECONDS` (`3600`)

### `messaging-api`
- `APPWRITE_FUNCTION_API_ENDPOINT` (auto-injected; fallback `APPWRITE_ENDPOINT`)
- `APPWRITE_FUNCTION_PROJECT_ID` (auto-injected; fallback `APPWRITE_PROJECT_ID`)
- `APPWRITE_API_KEY` (scoped as above)
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY` (non-secret publishable key only; never service-role key)
- Optional: `APPWRITE_DATABASE_ID` (`thrifted_messaging`), `APPWRITE_CONVERSATIONS_TABLE_ID` (`conversations`), `APPWRITE_MESSAGES_TABLE_ID` (`messages`), `APPWRITE_RATE_LIMITS_TABLE_ID` (`rate_limits`), `APPWRITE_ATTACHMENTS_BUCKET_ID` (`chat-attachments`), `SEND_RATE_LIMIT_MAX` (`20`), `SEND_RATE_LIMIT_WINDOW_SECONDS` (`60`)

## Reconciled Appwrite TablesDB Schema (`thrifted_messaging`)

All 3 tables use **Row Security ON**, **empty table-level permissions (`[]`)**, and Appwrite system **`$createdAt` / `$updatedAt`** (no custom `createdAt` column).

### `conversations`
- `conversationKey`: `Varchar(64)`, required (unique index recommended)
- `buyerUid`: `Varchar(128)`, required
- `sellerUid`: `Varchar(128)`, required
- `buyerAppwriteId`: `Varchar(36)`, required (index with `lastMessageAt` desc for inbox)
- `sellerAppwriteId`: `Varchar(36)`, required (index with `lastMessageAt` desc for inbox)
- `listingId`: `Varchar(128)`, required
- `listingTitleSnapshot`: `Varchar(255)`, optional
- `lastMessageText`: `Varchar(2000)`, optional
- `lastMessageSenderUid`: `Varchar(128)`, optional
- `lastMessageAt`: `Datetime`, optional
- `buyerUnreadCount`: `Integer`, required
- `sellerUnreadCount`: `Integer`, required
- `buyerLastReadAt`: `Datetime`, optional
- `sellerLastReadAt`: `Datetime`, optional
- `status`: `Varchar(32)`, required

Recommended indexes:
- Unique index on `conversationKey` (or composite `(buyerUid, sellerUid, listingId)`)
- Key index on `(buyerAppwriteId, lastMessageAt)`
- Key index on `(sellerAppwriteId, lastMessageAt)`

### `messages`
- `conversationId`: `Varchar(64)`, required
- `senderUid`: `Varchar(128)`, required
- `senderAppwriteId`: `Varchar(36)`, required
- `recipientUid`: `Varchar(128)`, required
- `recipientAppwriteId`: `Varchar(36)`, required
- `body`: `Text`, optional (`null` for attachment-only messages)
- `clientTempId`: `Varchar(64)`, required
- `attachmentFileId`: `Varchar(36)`, optional
- `attachmentMime`: `Varchar(64)`, optional
- `attachmentOwnerAppwriteId`: `Varchar(36)`, optional
- `deliveryState`: `Varchar(16)`, required (`sent | delivered | read`)
- `deliveredAt`: `Datetime`, optional
- `readAt`: `Datetime`, optional

Recommended indexes:
- Key index on `(conversationId, $createdAt)` (if Console disallows `$createdAt` in custom indexes, Appwrite supports ordering by `$createdAt` natively on filtered `conversationId` queries — verify in Console)
- Key index on `(conversationId, recipientAppwriteId, deliveryState, $createdAt)` (or `(conversationId, recipientAppwriteId, deliveryState)`)
- Unique index on `(conversationId, senderAppwriteId, clientTempId)`
- **Index on `attachmentFileId`**: use a **unique** index only if Appwrite Cloud allows multiple `NULL` values on your table; otherwise use a standard **key** index (the Function already checks `findMessageByAttachment` before locking permissions)

### `rate_limits`
- `keyHash`: `Varchar(64)`, required (full 64-char SHA-256 hex; row `$id` is `'rl_' + keyHash.slice(0, 32)`)
- `windowStart`: `Datetime`, required
- `requestCount`: `Integer`, required
- `expiresAt`: `Datetime`, required

Recommended index:
- Key index on `expiresAt` (optional, for periodic cleanup)

## Storage Bucket (`chat-attachments`)
- `fileSecurity: true`
- Bucket permissions: `create("users")` only (`read`, `update`, `delete` empty)
- Allowed extensions: `webp, jpg, jpeg, png`
- Max file size: `2 MB`

## Pre-Deployment Notes
- **Single timestamp source (`messaging-api`)**: `sendMessage` uses `transaction.$createdAt` from Appwrite's database clock for both `messages.$createdAt` (Server SDK Timestamp Override inside `createRow`) and `conversations.lastMessageAt` within the same atomic transaction; `markConversationRead` also uses `transaction.$createdAt`. Verify on your first staging send that Appwrite Cloud's transaction commit persists the `$createdAt` override on `messages`.
- **Trusted client IP (`auth-bridge`)**: IP rate limiting reads only Appwrite's platform-injected `x-appwrite-client-ip` header (validated with `net.isIP`). Caller-supplied `x-forwarded-for` and `x-real-ip` headers are ignored. If `x-appwrite-client-ip` is absent or invalid, IP bucketing is skipped (never collapsing callers into a shared bucket) while account-based Firebase UID rate limiting remains enforced.

