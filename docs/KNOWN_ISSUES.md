# THRIFTED Known Issues

## Security verification blockers

- No real hosted Firebase token has been tested against Supabase RLS.
- Firebase web values, providers, authorized domains, and Vercel configuration are unverified.
- Hosted Supabase development third-party Firebase Auth and migrations are unverified.

## Functional limitations

- Listings, seller profiles, favorites, addresses, and most marketplace data remain localStorage/demo state. Personal profile name, phone, and default location now use Supabase.
- Product image uploads remain local/base64; Supabase Storage is not used by the UI.
- Email verification is sent but registration/login is not gated on `emailVerified`.
- Payment integration is not implemented.

## Data lifecycle

- Deleting a seller profile with listings is restricted by `ON DELETE RESTRICT`.
- Database deletion of listing metadata does not remove corresponding Storage objects.
