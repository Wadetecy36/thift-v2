# THRIFTED Cloudflare R2 Media Worker

Private Cloudflare R2 (`MEDIA_BUCKET`) media upload, public-via-Worker listing/avatar retrieval, Supabase-verified private chat attachment retrieval, and ownership-enforced deletion backed by Firebase Authentication (`thrifted-173b8`).

## Architecture & Security Safeguards

- **Private R2 Bucket**: R2 public access (`r2.dev`) and custom bucket domains stay disabled. All reads and writes go through the Worker.
- **Public Media (`listings/` and `avatars/`)**: Objects uploaded with `purpose = "listings"` or `purpose = "avatars"` use server-generated `<uid>/<purpose>/<uuid>.<ext>` keys and are publicly retrievable via `GET /v1/media/:key` without Firebase Bearer auth or signed URLs, with pinned image MIME headers, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy: default-src 'none'; sandbox`.
- **Private Chat Attachments (`messages/`)**:
  - Require a valid `conversationId` UUID on upload (`<uid>/messages/<conversationId>/<uuid>.<ext>`) and verified conversation participation before upload.
  - Remain strictly private: anonymous `GET` and raw owner-only Bearer `GET` are rejected.
  - Both sender and recipient must pass Supabase `marketplace_conversations` RLS participation verification using the caller's **Firebase ID token** and the public **`SUPABASE_PUBLISHABLE_KEY`** (never a Supabase `service_role` key) via `POST /v1/media/sign` to receive a short-lived HMAC-SHA256 retrieval URL (`300s` default, `900s` max).
  - Cross-conversation access and object-ownership-only access are rejected.
- **Server-side Firebase RS256 verification**: Validates tokens against Google's Secure Token JWKs (`iss = https://securetoken.google.com/thrifted-173b8`, `aud = thrifted-173b8`, `exp`/`iat`/`nbf`, and sanitized `sub`).
- **Strict upload validation & ownership deletion**: Enforces streaming size limits, MIME + binary magic-byte validation (`image/jpeg`, `image/png`, `image/webp`), rejects client-supplied paths, and restricts `DELETE` to the verified Firebase UID owner.
- **Strict CORS & rate limiting**: Restricts mutating/authenticated requests to `ALLOWED_ORIGINS` (`https://thift-v2.vercel.app`) and enforces per-IP and per-UID rate limits.

## Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` / `HEAD` | `/health` | None | Health check |
| `POST` | `/v1/media` | Firebase Bearer | Multipart upload (`file`, `purpose` in `listings \| avatars \| messages \| media`, `conversationId` required for `messages`) |
| `POST` | `/v1/media/sign` | Firebase Bearer + Supabase participant | Mints a short-lived HMAC-SHA256 `signedUrl` for `{ key, conversationId?, ttlSeconds? }` on `messages/` objects |
| `GET` / `HEAD` | `/v1/media/:key` | None for `listings/` & `avatars/`; `?exp=&sig=` for `messages/` | Streams validated image safely from private `MEDIA_BUCKET` |
| `DELETE` | `/v1/media/:key` | Firebase Bearer (Owner) | Deletes object owned by requesting `uid` |

## Setup & Deployment

**Production changes require separate explicit authorization.** The commands below are documented for a future approved deployment; do not deploy or create R2 buckets without authorization.

1. **Install Worker dependencies** (isolated inside `workers/media/`):

   ```bash
   cd workers/media
   npm install
   ```

2. **Create private R2 buckets & confirm public access is off** (approved environment only):

   ```bash
   npx wrangler r2 bucket create thrifted-media
   npx wrangler r2 bucket create thrifted-media-preview
   ```

   Verify in **Cloudflare Dashboard -> R2 -> thrifted-media -> Settings** that `r2.dev` Public Development URL and public custom domains are **disabled**.

3. **Configure Worker variables & secrets**:
   - In `workers/media/wrangler.toml` (or Cloudflare Dashboard -> Worker Variables), set:
     - `SUPABASE_URL`: your THRIFTED Supabase project HTTPS URL
     - `SUPABASE_PUBLISHABLE_KEY`: your Supabase **publishable / anon** key (Worker explicitly rejects `service_role` or `sb_secret_` keys)
   - Set the HMAC signing secret via Wrangler CLI:

   ```bash
   openssl rand -base64 32 | npx wrangler secret put MEDIA_SIGNING_SECRET
   ```

4. **Verify tests and types before deploying**:

   ```bash
   npm run typecheck
   npm run test
   ```

   `npm test` intentionally runs `tsx --test tests/*.test.ts`; invoking bare `bun test` bypasses this Worker test setup.

5. **Deploy the Worker** (only after explicit approval for the approved environment):

   ```bash
   npm run deploy
   ```

The frontend requires an explicit `VITE_MEDIA_WORKER_URL` and has no production Worker URL fallback. For local development, the configured Worker URL may be `http://localhost:<port>`; non-local URLs must use HTTPS.

## Staging isolation

Use `wrangler.staging.toml` for staging only. It defines a distinct Worker name (`thrifted-media-staging`) and separate R2 buckets (`thrifted-media-staging` and `thrifted-media-staging-preview`), and it must not contain production origins, buckets, Supabase refs, or secrets.

Before filling `wrangler.staging.toml`, create the staging Supabase project and independently verify its ref and origin. Then set staging-only Worker secrets outside git:

```bash
cd workers/media
wrangler secret put MEDIA_SIGNING_SECRET -c wrangler.staging.toml
wrangler secret put SUPABASE_PUBLISHABLE_KEY -c wrangler.staging.toml
```

Staging dev/deploy scripts invoke the repository guard and fail until the linked project matches the verified staging ref and no placeholders remain. Never reuse production Worker secrets or production R2 buckets for staging. The frontend must set `VITE_MEDIA_WORKER_URL` explicitly to the staging Worker URL; there is no production fallback. See `docs/STAGING_SETUP.md`.
