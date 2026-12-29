/**
 * Read-only admin oversight feeds.
 *
 * RLS permits super-admin SELECT on every offer, conversation and message
 * (`is_thrifted_admin()`), but the participant-scoped client services filter
 * by the current user's UID. These helpers read the full directory for the
 * admin oversight screens. They never mutate data; all admin actions still
 * go through the existing server-authoritative order RPCs.
 */
import { getSupabaseClient } from '@/lib/supabase/client'
import {
  mapDbOfferToOffer,
  type DbOfferWithEvents,
} from '@/lib/supabase/offers'
import {
  mapDbConversationToApp,
  type DbMarketplaceConversationRow,
  type MarketplaceConversation,
} from '@/lib/supabase/messaging'
import type { Offer as LegacyOffer } from '@/types/marketplace'

export async function fetchAdminOffers(): Promise<LegacyOffer[]> {
  const { data, error } = await getSupabaseClient()
    .from('offers')
    .select('*, offer_events(*)')
    .order('updated_at', { ascending: false })

  if (error) throw new Error(error.message)
  return ((data ?? []) as DbOfferWithEvents[]).map((row) =>
    mapDbOfferToOffer(row, row.offer_events ?? []),
  )
}

export async function fetchAdminConversations(): Promise<MarketplaceConversation[]> {
  const { data, error } = await getSupabaseClient()
    .from('marketplace_conversations')
    .select('*')
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .order('id', { ascending: false })
    .limit(100)

  if (error) throw new Error(error.message)
  return ((data ?? []) as DbMarketplaceConversationRow[]).map((row) =>
    mapDbConversationToApp(row),
  )
}
