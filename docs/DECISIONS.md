# THRIFTED Security Decisions

- Firebase is the sole application authentication provider.
- Firebase UIDs are `TEXT`; marketplace entity keys are UUIDs.
- Supabase is the PostgreSQL, Storage, RLS, and Realtime backend, not an authentication provider.
- Marketplace data stays local/demo until a flow is explicitly migrated.
- Published/in-stock listings and public seller profiles are intentionally anonymous-readable.
- Private profiles, addresses, favorites, notification preferences, and drafts require Firebase JWT ownership.
- Product currency is integer GHS pesewas.
- Storage object names use `<firebase-uid>/<listing-uuid>/<image-uuid>.webp`.
- The Supabase secret/service-role key must never enter browser environment variables or source control.
