import { MessagingError, validateUuid } from './domain.js';

export interface VerifiedListing {
  id: string;
  sellerUid: string;
  title: string;
}

export interface SupabaseListingVerifierConfig {
  supabaseUrl: string;
  supabasePublishableKey: string;
  fetchImpl?: typeof fetch;
}

function assertSafeSupabaseOrigin(urlValue: string): string {
  let parsed: URL;
  try {
    parsed = new URL(urlValue);
  } catch {
    throw new Error('SUPABASE_URL must be a valid URL.');
  }
  const isLocalHttp =
    parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    throw new Error('SUPABASE_URL must use HTTPS except for localhost development.');
  }
  return parsed.origin;
}

/**
 * Verifies a listing exists and belongs to the supplied sellerUid using Supabase's
 * public read-only PostgREST endpoint (publishable key only — never a service-role key).
 */
export function createSupabaseListingVerifier(config: SupabaseListingVerifierConfig) {
  const origin = assertSafeSupabaseOrigin(config.supabaseUrl.trim());
  const publishableKey = config.supabasePublishableKey.trim();
  const fetchImpl = config.fetchImpl ?? fetch;

  if (!publishableKey || publishableKey.startsWith('sb_secret_')) {
    throw new Error('SUPABASE_PUBLISHABLE_KEY must be a non-secret publishable key.');
  }

  return async function verifyListing(params: {
    listingId: string;
    sellerUid: string;
  }): Promise<VerifiedListing> {
    const cleanListingId = validateUuid(params.listingId, 'listingId');
    const url = new URL('/rest/v1/listings', origin);
    url.searchParams.set('id', `eq.${cleanListingId}`);
    url.searchParams.set('select', 'id,seller_id,title,status');
    url.searchParams.set('limit', '1');

    let response: Response;
    try {
      response = await fetchImpl(url.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          apikey: publishableKey,
          Authorization: `Bearer ${publishableKey}`,
        },
      });
    } catch {
      throw new MessagingError(503, 'listing_verification_unavailable', 'Unable to verify listing right now.');
    }

    if (!response.ok) {
      throw new MessagingError(503, 'listing_verification_failed', 'Unable to verify listing ownership.');
    }

    const rows = (await response.json()) as unknown;
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new MessagingError(404, 'listing_not_found', 'Listing was not found or is not publicly available.');
    }

    const row = rows[0] as {
      id?: unknown;
      seller_id?: unknown;
      title?: unknown;
      status?: unknown;
    };

    if (row.status !== 'published') {
      throw new MessagingError(400, 'listing_unavailable', 'This listing is no longer open for new conversations.');
    }

    if (typeof row.seller_id !== 'string' || row.seller_id !== params.sellerUid) {
      throw new MessagingError(400, 'seller_mismatch', 'Listing does not belong to the specified seller.');
    }

    const title = typeof row.title === 'string' && row.title.trim() ? row.title.trim().slice(0, 160) : 'Listing';

    return {
      id: cleanListingId,
      sellerUid: row.seller_id,
      title,
    };
  };
}
