/**
 * Saved-pieces service for the v0 storefront.
 *
 * Saves live in `public.favorites` (`user_id`, `listing_id`) with owner-scoped
 * RLS and are keyed to the authenticated Firebase UID.
 */
import { getFirebaseAuth } from '@/lib/firebase/client'
import { getSupabaseClient } from '@/lib/supabase/client'

function requireUserId(): string {
  const user = getFirebaseAuth().currentUser
  if (!user?.uid) {
    throw new Error('Sign in to save pieces to your account.')
  }
  return user.uid
}

export async function fetchFavoriteIds(): Promise<string[]> {
  const userId = requireUserId()
  const { data, error } = await getSupabaseClient()
    .from('favorites')
    .select('listing_id')
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
  return (data ?? []).map((row) => row.listing_id)
}

export async function addFavorite(listingId: string): Promise<void> {
  const userId = requireUserId()
  const { error } = await getSupabaseClient()
    .from('favorites')
    .upsert({ user_id: userId, listing_id: listingId }, { onConflict: 'user_id,listing_id' })
  if (error) throw new Error(error.message)
}

export async function removeFavorite(listingId: string): Promise<void> {
  const userId = requireUserId()
  const { error } = await getSupabaseClient()
    .from('favorites')
    .delete()
    .eq('user_id', userId)
    .eq('listing_id', listingId)
  if (error) throw new Error(error.message)
}
