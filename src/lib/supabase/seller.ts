import type { User } from 'firebase/auth';
import { getFirebaseAuth } from '../firebase/client';
import { getSupabaseClient } from './client';

export type SellerAuthorizationStatus =
  | 'loading'
  | 'unauthenticated'
  | 'authorized'
  | 'denied'
  | 'error';

export type SellerAuthorizationResult =
  | { status: 'unauthenticated'; isAuthorizedSeller: false }
  | { status: 'authorized'; isAuthorizedSeller: true }
  | { status: 'denied'; isAuthorizedSeller: false };

export type SellerRouteDecision =
  | { kind: 'loading' }
  | { kind: 'redirect-login'; target: string }
  | { kind: 'authorized' }
  | { kind: 'denied' }
  | { kind: 'error'; message: string };

type FirebaseSellerIdentity = Pick<User, 'uid'>;

export interface SellerAuthorizationBackend {
  checkIsAuthorizedSeller(): Promise<boolean>;
}

export interface SellerAuthorizationDependencies {
  getCurrentUser(): FirebaseSellerIdentity | null;
  backend: SellerAuthorizationBackend;
}

/**
 * Pure route guard decision helper for seller-management routes.
 * Fails closed unless Firebase authentication is complete AND the database
 * authorization RPC has explicitly confirmed `status === 'authorized'`.
 */
export function resolveSellerRouteDecision(params: {
  authLoading: boolean;
  user: FirebaseSellerIdentity | null;
  sellerStatus: SellerAuthorizationStatus;
  errorMessage?: string | null;
  returnTarget?: string;
}): SellerRouteDecision {
  if (params.authLoading) {
    return { kind: 'loading' };
  }
  if (!params.user) {
    const next = params.returnTarget || '/seller/dashboard';
    return { kind: 'redirect-login', target: `/login?next=${encodeURIComponent(next)}` };
  }
  if (params.sellerStatus === 'loading') {
    return { kind: 'loading' };
  }
  if (params.sellerStatus === 'error') {
    return {
      kind: 'error',
      message:
        params.errorMessage ??
        'We could not verify your store-management permissions right now. Please try again.',
    };
  }
  if (params.sellerStatus === 'authorized') {
    return { kind: 'authorized' };
  }
  return { kind: 'denied' };
}

function extractSupabaseErrorInfo(error: unknown): { code: string; status: number | null; message: string } {
  if (!error || typeof error !== 'object') {
    return {
      code: '',
      status: null,
      message: typeof error === 'string' ? error : '',
    };
  }
  const record = error as Record<string, unknown>;
  const code = typeof record.code === 'string' ? record.code.trim() : '';
  const status = typeof record.status === 'number' ? record.status : null;
  const parts = [record.message, record.details, record.hint]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .join(' ');
  return { code, status, message: parts };
}

export function isMissingSellerAuthorizationRpcError(error: unknown): boolean {
  const { code, message } = extractSupabaseErrorInfo(error);
  const normalized = message.toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    (normalized.includes('is_thrifted_authorized_seller') &&
      (normalized.includes('could not find the function') ||
        normalized.includes('does not exist') ||
        normalized.includes('schema cache')))
  );
}

export function classifySellerAuthorizationError(error: unknown): string {
  if (isMissingSellerAuthorizationRpcError(error)) {
    return 'Store-seller verification is unavailable because public.is_thrifted_authorized_seller() is not present in the connected database schema (migration 20261226203000_single_seller_authorization.sql). Listing creation stays locked until the function and active seller_users enrollment exist.';
  }
  const { code, status, message } = extractSupabaseErrorInfo(error);
  const normalized = message.toLowerCase();
  if (
    status === 401 ||
    code === 'PGRST301' ||
    code === 'PGRST302' ||
    /jwt|token|unauthenticated|auth/.test(normalized)
  ) {
    return 'Your session token could not be verified for store-seller permissions. Please sign out, sign back in, and retry verification.';
  }
  if (/failed to fetch|network|timeout|econnrefused|offline|fetch/.test(normalized)) {
    return 'Unable to reach the store-seller permission service due to a network error. Check your connection and retry verification.';
  }
  return 'Store-seller permission verification failed unexpectedly. Please retry verification or check active seller_users enrollment.';
}

/**
 * Creates a read-only single-seller authorization service.
 * Derives identity strictly from Firebase Auth's current user and delegates
 * authorization exclusively to the database (`public.is_thrifted_authorized_seller()`).
 * Never authorizes based on client-side email comparisons.
 */
export function createSellerAuthorizationService(dependencies: SellerAuthorizationDependencies) {
  return Object.freeze({
    async checkCurrentUser(): Promise<SellerAuthorizationResult> {
      const user = dependencies.getCurrentUser();
      if (!user || !user.uid.trim()) {
        return { status: 'unauthenticated', isAuthorizedSeller: false };
      }

      const allowed = await dependencies.backend.checkIsAuthorizedSeller();
      if (allowed !== true) {
        return { status: 'denied', isAuthorizedSeller: false };
      }

      return { status: 'authorized', isAuthorizedSeller: true };
    },
  });
}

const sellerAuthorizationService = createSellerAuthorizationService({
  getCurrentUser: () => getFirebaseAuth().currentUser,
  backend: {
    async checkIsAuthorizedSeller() {
      // RPC is introduced in forward migration 20261226203000_single_seller_authorization.sql.
      // Typed via cast until generated database types are refreshed from local Supabase.
      const rpc = getSupabaseClient().rpc.bind(getSupabaseClient()) as unknown as (
        fn: string
      ) => Promise<{ data: unknown; error: unknown }>;
      const { data, error } = await rpc('is_thrifted_authorized_seller');
      if (error) throw error;
      return data === true;
    },
  },
});

export const checkCurrentSellerAuthorization = () => sellerAuthorizationService.checkCurrentUser();
