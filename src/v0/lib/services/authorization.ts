import type { SessionUser } from '../types'

/**
 * UI ROUTING GUARDS ONLY.
 *
 * These decide which dashboard shell an authenticated session may render. They are not a
 * security boundary. In production the backend verifies the Firebase UID and
 * Supabase is_thrifted_admin() for every admin request; the frontend must never
 * be the thing that grants super-admin access.
 */
export function canAccessOwner(session: SessionUser | null): boolean {
  return session?.role === 'owner' || session?.role === 'admin'
}

export function canAccessAdmin(session: SessionUser | null): boolean {
  return session?.role === 'admin'
}

export function isCustomer(session: SessionUser | null): boolean {
  return session?.role === 'customer'
}
