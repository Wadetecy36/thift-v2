# THRIFTED Database Schema

The local schema is defined by `supabase/migrations/20261204010000_firebase_marketplace_foundation.sql` and forward migrations `20261204020000_storage_update_listing_ownership.sql`, `20261204030000_firebase_storage_hardening.sql`, `20261204040000_firebase_anon_rls.sql`, and `20261204050000_authenticated_profiles.sql`.

The private `profiles` table stores Firebase UID (`id`), Firebase-synchronized email/avatar metadata, and user-editable full name, phone, and default location. RLS restricts access to the matching Firebase JWT subject; profile email must match the JWT email. The client cannot update the UID.

## Tables

| Table | Identity | Authorization |
|---|---|---|
| `profiles` | Firebase UID `TEXT` | Owner read/create/update |
| `seller_profiles` | Firebase UID `TEXT` | Public read; owner create/update/delete |
| `categories` | UUID | Public read for active rows |
| `listings` | UUID; seller UID | Public published/in-stock rows; seller owns all other operations |
| `listing_images` | UUID listing-image row | Public for published listings; seller owns metadata operations |
| `favorites` | Firebase UID plus listing UUID | Owner manage |
| `addresses` | UUID; Firebase UID | Owner manage |
| `notification_preferences` | Firebase UID | Owner read/create/update |
| `marketplace_conversations` | UUID; buyer/seller Firebase UIDs + listing UUID | Participants & admins read; buyer creates on published listing; server-maintained unread counters (`20261223190000`) |
| `marketplace_messages` | UUID; conversation UUID + sender/recipient UIDs | Participants & admins read; participants send as self; recipient advances delivery/read timestamps (`20261223190000`) |

See `docs/MESSAGING_FOUNDATION.md` for full buyer-to-seller messaging schema, RPCs, and Realtime integration details.

## Storage

Private bucket `product-images` stores `<firebase-uid>/<listing-uuid>/<image-uuid>.webp`.

Listing deletion cascades image metadata, but it does not delete Storage objects; cleanup must use the Storage API.
