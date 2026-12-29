/**
 * Seller directory service for the admin seller view.
 *
 * `seller_profiles` is intentionally public storefront data. Seller
 * authorisation itself is never inferred on the client: only
 * `is_thrifted_authorized_seller()` can confirm the current user's store-owner
 * status, and other accounts are reported with `authorization: 'none'`.
 */
import { getFirebaseAuth } from '@/lib/firebase/client'
import { getSupabaseClient } from '@/lib/supabase/client'
import { checkCurrentSellerAuthorization } from '@/lib/supabase/seller'
import { sellerFromProfile } from '../mapping'
import type { Seller } from '../types'

export async function fetchSellers(): Promise<Seller[]> {
  const { data, error } = await getSupabaseClient()
    .from('seller_profiles')
    .select('user_id, shop_name, location, bio, created_at')
    .order('created_at', { ascending: true })
  if (error) throw new Error(error.message)

  let authorizedUid: string | null = null
  if (getFirebaseAuth().currentUser) {
    try {
      const result = await checkCurrentSellerAuthorization()
      if (result.status === 'authorized') {
        authorizedUid = getFirebaseAuth().currentUser?.uid ?? null
      }
    } catch {
      authorizedUid = null
    }
  }

  return (data ?? []).map((row) => sellerFromProfile(row, row.user_id === authorizedUid))
}
