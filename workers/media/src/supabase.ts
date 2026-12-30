import { isValidUuid } from './keys';
import { type WorkerEnv, WorkerHttpError } from './types';

interface SupabaseConversationRow {
  id?: unknown;
  buyer_uid?: unknown;
  seller_uid?: unknown;
}

function isSecretOrServiceRoleKey(key: string): boolean {
  const trimmed = key.trim();
  if (trimmed.startsWith('sb_secret_')) return true;

  const payload = trimmed.split('.')[1];
  if (!payload) return false;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))) as {
      role?: unknown;
    };
    return claims.role === 'service_role';
  } catch {
    return false;
  }
}

export function resolveSupabasePublicConfig(
  env: Pick<WorkerEnv, 'SUPABASE_URL' | 'SUPABASE_PUBLISHABLE_KEY'>
): { url: string; publishableKey: string } {
  const rawUrl = env.SUPABASE_URL?.trim();
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!rawUrl || !publishableKey) {
    throw new WorkerHttpError({
      status: 500,
      code: 'supabase_not_configured',
      message: 'Supabase conversation verification is not configured.',
    });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    throw new WorkerHttpError({
      status: 500,
      code: 'supabase_not_configured',
      message: 'Supabase URL configuration is invalid.',
    });
  }

  const isLocalHttp =
    parsedUrl.protocol === 'http:' &&
    (parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1');
  if (parsedUrl.protocol !== 'https:' && !isLocalHttp) {
    throw new WorkerHttpError({
      status: 500,
      code: 'supabase_not_configured',
      message: 'Supabase URL must use HTTPS.',
    });
  }

  if (isSecretOrServiceRoleKey(publishableKey)) {
    throw new WorkerHttpError({
      status: 500,
      code: 'supabase_secret_key_forbidden',
      message: 'Worker must not use a Supabase service-role or secret key.',
    });
  }

  return {
    url: parsedUrl.toString().replace(/\/+$/, ''),
    publishableKey,
  };
}

/**
 * Verifies conversation participation via Supabase RLS using ONLY the public
 * Supabase publishable key and the caller's Firebase ID token (`Authorization: Bearer`).
 */
export async function verifyConversationParticipant(params: {
  env: Pick<WorkerEnv, 'SUPABASE_URL' | 'SUPABASE_PUBLISHABLE_KEY'>;
  firebaseIdToken: string;
  viewerUid: string;
  conversationId: string;
  fetchFn?: typeof fetch;
}): Promise<{ id: string; buyerUid: string; sellerUid: string }> {
  const cleanConvId = params.conversationId.trim().toLowerCase();
  if (!isValidUuid(cleanConvId)) {
    throw new WorkerHttpError({
      status: 400,
      code: 'invalid_conversation_id',
      message: 'Invalid conversation ID.',
    });
  }

  const { url, publishableKey } = resolveSupabasePublicConfig(params.env);
  const fetchImpl =
    params.fetchFn ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));

  const queryUrl = `${url}/rest/v1/marketplace_conversations?select=id,buyer_uid,seller_uid&id=eq.${encodeURIComponent(
    cleanConvId
  )}&limit=1`;

  let response: Response;
  try {
    response = await fetchImpl(queryUrl, {
      method: 'GET',
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${params.firebaseIdToken}`,
        Accept: 'application/json',
      },
    });
  } catch {
    throw new WorkerHttpError({
      status: 503,
      code: 'conversation_verification_unavailable',
      message: 'Unable to verify conversation participation right now.',
    });
  }

  if (response.status === 401 || response.status === 403) {
    throw new WorkerHttpError({
      status: 403,
      code: 'forbidden_conversation_access',
      message: 'You are not authorized to access attachments for this conversation.',
    });
  }

  if (!response.ok) {
    throw new WorkerHttpError({
      status: 503,
      code: 'conversation_verification_unavailable',
      message: 'Unable to verify conversation participation right now.',
    });
  }

  let rows: unknown;
  try {
    rows = await response.json();
  } catch {
    throw new WorkerHttpError({
      status: 503,
      code: 'conversation_verification_unavailable',
      message: 'Conversation verification returned an invalid response.',
    });
  }

  const row = Array.isArray(rows) ? (rows[0] as SupabaseConversationRow | undefined) : undefined;
  if (
    !row ||
    typeof row.id !== 'string' ||
    row.id.toLowerCase() !== cleanConvId ||
    typeof row.buyer_uid !== 'string' ||
    typeof row.seller_uid !== 'string'
  ) {
    throw new WorkerHttpError({
      status: 403,
      code: 'forbidden_conversation_access',
      message: 'You are not a participant in this conversation.',
    });
  }

  if (row.buyer_uid !== params.viewerUid && row.seller_uid !== params.viewerUid) {
    let sellerCheckResponse: Response;
    try {
      sellerCheckResponse = await fetchImpl(`${url}/rest/v1/rpc/is_thrifted_authorized_seller`, {
        method: 'POST',
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${params.firebaseIdToken}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: '{}',
      });
    } catch {
      throw new WorkerHttpError({
        status: 503,
        code: 'conversation_verification_unavailable',
        message: 'Unable to verify store owner authorization right now.',
      });
    }

    let isAuthorizedSeller = false;
    if (sellerCheckResponse.ok) {
      try {
        isAuthorizedSeller = (await sellerCheckResponse.json()) === true;
      } catch {
        isAuthorizedSeller = false;
      }
    }

    if (!isAuthorizedSeller || row.buyer_uid === params.viewerUid) {
      throw new WorkerHttpError({
        status: 403,
        code: 'forbidden_conversation_access',
        message: 'You are not a participant in this conversation.',
      });
    }
  }

  return {
    id: row.id.toLowerCase(),
    buyerUid: row.buyer_uid,
    sellerUid: row.seller_uid,
  };
}
