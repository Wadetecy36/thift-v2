/**
 * Delivery address service for the v0 account area.
 *
 * Addresses live in `public.addresses` with owner-scoped RLS. Every operation
 * derives the Firebase UID from the current authenticated user and never
 * accepts a caller-supplied identity.
 */
import { getFirebaseAuth } from '@/lib/firebase/client'
import { getSupabaseClient } from '@/lib/supabase/client'
import { addressFromDb, addressToDbInput } from '../mapping'
import type { Address, AddressInput } from '../types'

function requireUserId(): string {
  const user = getFirebaseAuth().currentUser
  if (!user?.uid) {
    throw new Error('Sign in to manage your delivery addresses.')
  }
  return user.uid
}

export async function fetchAddresses(): Promise<Address[]> {
  const userId = requireUserId()
  const { data, error } = await getSupabaseClient()
    .from('addresses')
    .select('*')
    .eq('user_id', userId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []).map(addressFromDb)
}

export async function createAddress(input: AddressInput): Promise<Address> {
  const userId = requireUserId()
  const client = getSupabaseClient()
  const payload = addressToDbInput(input, userId)
  if (payload.is_default) {
    const { error: clearError } = await client
      .from('addresses')
      .update({ is_default: false })
      .eq('user_id', userId)
      .eq('is_default', true)
    if (clearError) throw new Error(clearError.message)
  }
  const { data, error } = await client.from('addresses').insert(payload).select('*').single()
  if (error) throw new Error(error.message)
  return addressFromDb(data)
}

export async function updateAddress(id: string, input: AddressInput): Promise<Address> {
  const userId = requireUserId()
  const client = getSupabaseClient()
  const payload = addressToDbInput(input, userId)
  if (payload.is_default) {
    const { error: clearError } = await client
      .from('addresses')
      .update({ is_default: false })
      .eq('user_id', userId)
      .eq('is_default', true)
      .neq('id', id)
    if (clearError) throw new Error(clearError.message)
  }
  const { data, error } = await client
    .from('addresses')
    .update(payload)
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return addressFromDb(data)
}

export async function deleteAddress(id: string): Promise<void> {
  const userId = requireUserId()
  const { error } = await getSupabaseClient()
    .from('addresses')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
}

export async function setDefaultAddress(id: string): Promise<void> {
  const userId = requireUserId()
  const client = getSupabaseClient()
  const { error: clearError } = await client
    .from('addresses')
    .update({ is_default: false })
    .eq('user_id', userId)
    .eq('is_default', true)
    .neq('id', id)
  if (clearError) throw new Error(clearError.message)
  const { error } = await client
    .from('addresses')
    .update({ is_default: true })
    .eq('id', id)
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
}
