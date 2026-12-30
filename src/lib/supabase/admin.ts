import type { User } from 'firebase/auth';
import type { Tables } from '../../types/database.types';
import { getFirebaseAuth } from '../firebase/client';
import { getSupabaseClient } from './client';

export type AdminRole = 'super_admin' | 'admin';

export type AdminRecord = Pick<
  Tables<'admin_users'>,
  'firebase_uid' | 'role' | 'is_active' | 'created_at' | 'updated_at'
>;

export type AdminAuthorizationStatus =
  | 'loading'
  | 'unauthenticated'
  | 'authorized'
  | 'denied'
  | 'error';

export type AdminAuthorizationResult =
  | { status: 'unauthenticated'; isAdmin: false; record: null }
  | { status: 'authorized'; isAdmin: true; record: AdminRecord | null }
  | { status: 'denied'; isAdmin: false; record: null };

export type AdminRouteDecision =
  | { kind: 'loading' }
  | { kind: 'redirect-login'; target: string }
  | { kind: 'authorized'; record: AdminRecord | null }
  | { kind: 'denied' }
  | { kind: 'error'; message: string };

type FirebaseAdminIdentity = Pick<User, 'uid'>;

export interface AdminAuthorizationBackend {
  checkIsAdmin(): Promise<boolean>;
  findOwnAdminRecord(firebaseUid: string): Promise<AdminRecord | null>;
}

export interface AdminAuthorizationDependencies {
  getCurrentUser(): FirebaseAdminIdentity | null;
  backend: AdminAuthorizationBackend;
}

/**
 * Validates that a post-login redirect target is a strictly relative internal route.
 * Blocks protocol-relative URLs, backslashes, external schemes, and control characters.
 */
export function sanitizePostLoginRedirect(nextParam: string | null | undefined): string {
  if (!nextParam) return '/profile';
  const trimmed = nextParam.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    trimmed.includes('://') ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return '/profile';
  }
  return trimmed;
}

/**
 * Pure route guard decision helper for `/admin`.
 * Fails closed unless Firebase authentication is complete AND the database
 * authorization check has explicitly confirmed `status === 'authorized'`.
 */
export function resolveAdminRouteDecision(params: {
  authLoading: boolean;
  user: FirebaseAdminIdentity | null;
  adminStatus: AdminAuthorizationStatus;
  record: AdminRecord | null;
  errorMessage: string | null;
}): AdminRouteDecision {
  if (params.authLoading) {
    return { kind: 'loading' };
  }
  if (!params.user) {
    return { kind: 'redirect-login', target: '/login?next=%2Fadmin' };
  }
  if (params.adminStatus === 'loading') {
    return { kind: 'loading' };
  }
  if (params.adminStatus === 'error') {
    return {
      kind: 'error',
      message:
        params.errorMessage ??
        'We could not verify your administrator permissions right now. Please try again.',
    };
  }
  if (params.adminStatus === 'authorized') {
    return { kind: 'authorized', record: params.record };
  }
  return { kind: 'denied' };
}

/**
 * Creates a read-only administrator authorization service.
 * Derives identity strictly from Firebase Auth's current user and delegates
 * authorization exclusively to the database (`public.is_thrifted_admin()`).
 * Intentionally exposes no client-side write or self-promotion operations.
 */
export function createAdminAuthorizationService(dependencies: AdminAuthorizationDependencies) {
  return Object.freeze({
    async checkCurrentUser(): Promise<AdminAuthorizationResult> {
      const user = dependencies.getCurrentUser();
      if (!user || !user.uid.trim()) {
        return { status: 'unauthenticated', isAdmin: false, record: null };
      }

      const isAdmin = await dependencies.backend.checkIsAdmin();
      if (isAdmin !== true) {
        return { status: 'denied', isAdmin: false, record: null };
      }

      let record: AdminRecord | null = null;
      try {
        const fetched = await dependencies.backend.findOwnAdminRecord(user.uid);
        if (fetched && fetched.firebase_uid === user.uid && fetched.is_active === true) {
          record = fetched;
        }
      } catch {
        // Optional metadata lookup failed; RPC authorization already succeeded.
        record = null;
      }

      return { status: 'authorized', isAdmin: true, record };
    },
  });
}

export function classifyAdminAuthorizationError(error: unknown): string {
  const record = error && typeof error === 'object' ? (error as Record<string, unknown>) : null;
  const code = record && typeof record.code === 'string' ? record.code.trim() : '';
  const status = record && typeof record.status === 'number' ? record.status : null;
  const message =
    record && typeof record.message === 'string'
      ? record.message.toLowerCase()
      : typeof error === 'string'
        ? error.toLowerCase()
        : '';

  if (
    code === 'PGRST202' ||
    code === '42883' ||
    (message.includes('is_thrifted_admin') &&
      (message.includes('could not find the function') || message.includes('does not exist')))
  ) {
    return 'Administrator verification is unavailable because public.is_thrifted_admin() is not present on this database.';
  }
  if (
    status === 401 ||
    code === 'PGRST301' ||
    code === 'PGRST302' ||
    /jwt|token|unauthenticated|auth/.test(message)
  ) {
    return 'Your session token could not be verified for administrator permissions. Please sign out, sign back in, and retry verification.';
  }
  if (/failed to fetch|network|timeout|econnrefused|offline|fetch/.test(message)) {
    return 'Unable to reach the administrator permission service due to a network error. Check your connection and retry verification.';
  }
  return 'Administrator permission verification failed unexpectedly. Please retry verification.';
}

const adminAuthorizationService = createAdminAuthorizationService({
  getCurrentUser: () => getFirebaseAuth().currentUser,
  backend: {
    async checkIsAdmin() {
      const { data, error } = await getSupabaseClient().rpc('is_thrifted_admin');
      if (error) throw error;
      return data === true;
    },
    async findOwnAdminRecord(firebaseUid) {
      const { data, error } = await getSupabaseClient()
        .from('admin_users')
        .select('firebase_uid, role, is_active, created_at, updated_at')
        .eq('firebase_uid', firebaseUid)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  },
});

export const checkCurrentAdminAuthorization = () => adminAuthorizationService.checkCurrentUser();
