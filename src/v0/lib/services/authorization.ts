import {
  classifyAdminAuthorizationError,
  type AdminAuthorizationResult,
} from '../../../lib/supabase/admin'
import {
  classifySellerAuthorizationError,
  isMissingSellerAuthorizationRpcError,
  type SellerAuthorizationResult,
} from '../../../lib/supabase/seller'
import type { Role, SessionUser } from '../types'

export type AdminAuthState =
  | { status: 'unauthenticated' }
  | { status: 'authorized' }
  | { status: 'denied' }
  | { status: 'error'; message: string }

export type SellerAuthState =
  | { status: 'unauthenticated' }
  | { status: 'authorized' }
  | { status: 'denied' }
  | { status: 'error'; message: string; missingSchemaRpc: boolean }

export type UserRoleResolution = {
  role: Role | null
  isAdmin: boolean
  isStoreOwner: boolean
  roleError: string | null
  adminState: AdminAuthState
  sellerState: SellerAuthState
}

/**
 * Resolves Super Admin and Seller authorization independently against database RPCs.
 * Never skips the seller check for admins, never grants permissions from email,
 * never treats Admin and Store Owner as mutually exclusive, and never silently
 * classifies an authorization or network failure as `'customer'`.
 */
export async function resolveUserRoles(params: {
  hasUser: boolean
  checkAdmin: () => Promise<Pick<AdminAuthorizationResult, 'status'>>
  checkSeller: () => Promise<Pick<SellerAuthorizationResult, 'status'>>
}): Promise<UserRoleResolution> {
  if (!params.hasUser) {
    return {
      role: null,
      isAdmin: false,
      isStoreOwner: false,
      roleError: null,
      adminState: { status: 'unauthenticated' },
      sellerState: { status: 'unauthenticated' },
    }
  }

  const [adminResult, sellerResult] = await Promise.allSettled([
    params.checkAdmin(),
    params.checkSeller(),
  ])

  const adminState: AdminAuthState =
    adminResult.status === 'fulfilled'
      ? { status: adminResult.value.status }
      : { status: 'error', message: classifyAdminAuthorizationError(adminResult.reason) }

  const sellerState: SellerAuthState =
    sellerResult.status === 'fulfilled'
      ? { status: sellerResult.value.status }
      : {
          status: 'error',
          message: classifySellerAuthorizationError(sellerResult.reason),
          missingSchemaRpc: isMissingSellerAuthorizationRpcError(sellerResult.reason),
        }

  const isAdmin = adminState.status === 'authorized'
  const isStoreOwner = sellerState.status === 'authorized'

  if (adminState.status === 'error') {
    return {
      role: isStoreOwner ? 'owner' : null,
      isAdmin: false,
      isStoreOwner,
      roleError: adminState.message,
      adminState,
      sellerState,
    }
  }

  if (isAdmin) {
    return {
      role: 'admin',
      isAdmin: true,
      isStoreOwner,
      roleError: null,
      adminState,
      sellerState,
    }
  }

  if (sellerState.status === 'error') {
    return {
      role: null,
      isAdmin: false,
      isStoreOwner: false,
      roleError: sellerState.message,
      adminState,
      sellerState,
    }
  }

  if (isStoreOwner) {
    return {
      role: 'owner',
      isAdmin: false,
      isStoreOwner: true,
      roleError: null,
      adminState,
      sellerState,
    }
  }

  if (adminState.status === 'unauthenticated' || sellerState.status === 'unauthenticated') {
    return {
      role: null,
      isAdmin: false,
      isStoreOwner: false,
      roleError: null,
      adminState,
      sellerState,
    }
  }

  return {
    role: 'customer',
    isAdmin: false,
    isStoreOwner: false,
    roleError: null,
    adminState,
    sellerState,
  }
}

/**
 * UI ROUTING GUARDS ONLY.
 *
 * These decide which dashboard shell an authenticated session may render. They are not a
 * security boundary. In production the backend verifies the Firebase UID and
 * Supabase `is_thrifted_admin()` / `is_thrifted_authorized_seller()` for every request;
 * Admin status never automatically grants Store Owner permissions.
 */
export function canAccessOwner(session: SessionUser | null): boolean {
  if (!session) return false
  if (typeof session.isStoreOwner === 'boolean') return session.isStoreOwner
  return session.role === 'owner'
}

export function canAccessAdmin(session: SessionUser | null): boolean {
  if (!session) return false
  if (typeof session.isAdmin === 'boolean') return session.isAdmin
  return session.role === 'admin'
}

export function isCustomer(session: SessionUser | null): boolean {
  return session?.role === 'customer'
}
