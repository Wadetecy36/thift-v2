import type { User } from 'firebase/auth';
import type { Tables } from '../../types/database.types';
import type { Offer, OfferEvent, OfferStatus } from '../../types/marketplace';
import { parseGhsToPesewas } from '../inventoryMath';
import { getFirebaseAuth } from '../firebase/client';
import { getSupabaseClient } from './client';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_OFFER_MESSAGE_LENGTH = 500;
const MAX_DB_INTEGER = 2_147_483_647;

export type DbOfferRow = Tables<'offers'>;
export type DbOfferEventRow = Tables<'offer_events'>;
export type DbOfferWithEvents = DbOfferRow & {
  offer_events?: DbOfferEventRow[];
};

const VALID_OFFER_STATUSES: ReadonlySet<OfferStatus> = new Set([
  'Pending',
  'Countered',
  'Accepted',
  'Rejected',
  'Withdrawn',
  'Expired',
]);

const VALID_EVENT_ACTIONS: ReadonlySet<OfferEvent['action']> = new Set([
  'offered',
  'countered',
  'accepted',
  'rejected',
  'withdrawn',
  'expired',
]);

export function pesewasToGhsNumber(pesewas: number): number {
  return Math.round(pesewas) / 100;
}

export function validateOfferAmountGhs(amount: number | string): number {
  if (typeof amount === 'number' && !Number.isFinite(amount)) {
    throw new Error('Enter a valid offer amount greater than GH₵ 0.');
  }
  const pesewas = parseGhsToPesewas(amount);
  if (pesewas === null || pesewas <= 0 || pesewas > MAX_DB_INTEGER) {
    throw new Error('Enter a valid offer amount greater than GH₵ 0 (up to 2 decimal places).');
  }
  return pesewas;
}

export function validateOfferMessage(message?: string): string | undefined {
  if (message === undefined) return undefined;
  const trimmed = message.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > MAX_OFFER_MESSAGE_LENGTH) {
    throw new Error(`Offer note must be ${MAX_OFFER_MESSAGE_LENGTH} characters or fewer.`);
  }
  return trimmed;
}

function normalizeOfferStatus(value: string): OfferStatus {
  if (VALID_OFFER_STATUSES.has(value as OfferStatus)) {
    return value as OfferStatus;
  }
  return 'Pending';
}

function normalizeOfferEventAction(value: string): OfferEvent['action'] {
  if (VALID_EVENT_ACTIONS.has(value as OfferEvent['action'])) {
    return value as OfferEvent['action'];
  }
  return 'offered';
}

export function mapDbOfferEvent(row: DbOfferEventRow): OfferEvent {
  return {
    id: row.id,
    actor: row.actor === 'seller' ? 'seller' : 'buyer',
    action: normalizeOfferEventAction(row.action),
    amount: pesewasToGhsNumber(row.amount_pesewas),
    message: row.message ?? undefined,
    timestamp: row.created_at,
  };
}

export function mapDbOfferToOffer(row: DbOfferRow, events: readonly DbOfferEventRow[] = []): Offer {
  const sortedEvents = [...events]
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .map(mapDbOfferEvent);

  return {
    id: row.id,
    productId: row.listing_id,
    productTitle: row.listing_title,
    buyerId: row.buyer_uid,
    buyerName: row.buyer_name,
    sellerId: row.seller_uid,
    askingPrice: pesewasToGhsNumber(row.asking_price_pesewas),
    currentProposedPrice: pesewasToGhsNumber(row.current_proposed_price_pesewas),
    agreedPrice:
      row.agreed_price_pesewas !== null ? pesewasToGhsNumber(row.agreed_price_pesewas) : undefined,
    status: normalizeOfferStatus(row.status),
    lastActionBy: row.last_action_by === 'seller' ? 'seller' : 'buyer',
    history: sortedEvents,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    consumedByOrderRef: row.consumed_by_order_ref ?? undefined,
  };
}

type FirebaseIdentity = Pick<User, 'uid'>;

export interface OffersBackend {
  listUserOffers(uid: string): Promise<DbOfferWithEvents[]>;
  fetchOfferWithEvents(offerId: string): Promise<DbOfferWithEvents | null>;
  listReservedListingIds(): Promise<string[]>;
  createOffer(input: {
    listingId: string;
    amountPesewas: number;
    message?: string;
  }): Promise<DbOfferRow>;
  counterOffer(input: {
    offerId: string;
    amountPesewas: number;
    message?: string;
  }): Promise<DbOfferRow>;
  acceptOffer(input: { offerId: string; message?: string }): Promise<DbOfferRow>;
  closeOffer(input: {
    offerId: string;
    action: 'reject' | 'withdraw';
    message?: string;
  }): Promise<DbOfferRow>;
}

export interface OffersServiceDependencies {
  getCurrentUser(): FirebaseIdentity | null;
  backend: OffersBackend;
}

export function createOffersService(dependencies: OffersServiceDependencies) {
  function requireSignedInUser(): FirebaseIdentity {
    const user = dependencies.getCurrentUser();
    if (!user?.uid) {
      throw new Error('Sign in with your THRIFTED account to send or manage offers.');
    }
    return user;
  }

  async function hydrateOffer(row: DbOfferRow): Promise<Offer> {
    const hydrated = await dependencies.backend.fetchOfferWithEvents(row.id);
    if (!hydrated) {
      return mapDbOfferToOffer(row, []);
    }
    return mapDbOfferToOffer(hydrated, hydrated.offer_events ?? []);
  }

  return {
    async fetchUserOffers(): Promise<Offer[]> {
      const user = requireSignedInUser();
      const rows = await dependencies.backend.listUserOffers(user.uid);
      return rows.map((row) => mapDbOfferToOffer(row, row.offer_events ?? []));
    },

    async fetchReservedListingIds(): Promise<string[]> {
      const ids = await dependencies.backend.listReservedListingIds();
      return ids.filter((id) => UUID_PATTERN.test(id));
    },

    async createListingOffer(
      listingId: string,
      amountGhs: number | string,
      message?: string
    ): Promise<Offer> {
      requireSignedInUser();
      if (!UUID_PATTERN.test(listingId)) {
        throw new Error('This listing is not linked to a live marketplace record.');
      }
      const amountPesewas = validateOfferAmountGhs(amountGhs);
      const cleanMessage = validateOfferMessage(message);
      const row = await dependencies.backend.createOffer({
        listingId,
        amountPesewas,
        message: cleanMessage,
      });
      return hydrateOffer(row);
    },

    async counterListingOffer(
      offerId: string,
      amountGhs: number | string,
      message?: string
    ): Promise<Offer> {
      requireSignedInUser();
      if (!UUID_PATTERN.test(offerId)) {
        throw new Error('Invalid offer identifier.');
      }
      const amountPesewas = validateOfferAmountGhs(amountGhs);
      const cleanMessage = validateOfferMessage(message);
      const row = await dependencies.backend.counterOffer({
        offerId,
        amountPesewas,
        message: cleanMessage,
      });
      return hydrateOffer(row);
    },

    async acceptListingOffer(offerId: string, message?: string): Promise<Offer> {
      requireSignedInUser();
      if (!UUID_PATTERN.test(offerId)) {
        throw new Error('Invalid offer identifier.');
      }
      const cleanMessage = validateOfferMessage(message);
      const row = await dependencies.backend.acceptOffer({
        offerId,
        message: cleanMessage,
      });
      return hydrateOffer(row);
    },

    async closeListingOffer(
      offerId: string,
      action: 'reject' | 'withdraw',
      message?: string
    ): Promise<Offer> {
      requireSignedInUser();
      if (!UUID_PATTERN.test(offerId)) {
        throw new Error('Invalid offer identifier.');
      }
      const cleanMessage = validateOfferMessage(message);
      const row = await dependencies.backend.closeOffer({
        offerId,
        action,
        message: cleanMessage,
      });
      return hydrateOffer(row);
    },
  };
}

const defaultOffersService = createOffersService({
  getCurrentUser: () => getFirebaseAuth().currentUser,
  backend: {
    async listUserOffers(uid) {
      const { data, error } = await getSupabaseClient()
        .from('offers')
        .select('*, offer_events(*)')
        .or(`buyer_uid.eq.${uid},seller_uid.eq.${uid}`)
        .order('updated_at', { ascending: false });

      if (error) throw new Error(error.message);
      return (data ?? []) as DbOfferWithEvents[];
    },

    async fetchOfferWithEvents(offerId) {
      const { data, error } = await getSupabaseClient()
        .from('offers')
        .select('*, offer_events(*)')
        .eq('id', offerId)
        .maybeSingle();

      if (error) throw new Error(error.message);
      return (data as DbOfferWithEvents | null) ?? null;
    },

    async listReservedListingIds() {
      const { data, error } = await getSupabaseClient().rpc('get_reserved_listing_ids');
      if (error) throw new Error(error.message);
      return Array.isArray(data) ? data : [];
    },

    async createOffer({ listingId, amountPesewas, message }) {
      const { data, error } = await getSupabaseClient().rpc('create_listing_offer', {
        p_listing_id: listingId,
        p_amount_pesewas: amountPesewas,
        p_message: message ?? null,
      });
      if (error) throw new Error(error.message);
      return data;
    },

    async counterOffer({ offerId, amountPesewas, message }) {
      const { data, error } = await getSupabaseClient().rpc('counter_listing_offer', {
        p_offer_id: offerId,
        p_amount_pesewas: amountPesewas,
        p_message: message ?? null,
      });
      if (error) throw new Error(error.message);
      return data;
    },

    async acceptOffer({ offerId, message }) {
      const { data, error } = await getSupabaseClient().rpc('accept_listing_offer', {
        p_offer_id: offerId,
        p_message: message ?? null,
      });
      if (error) throw new Error(error.message);
      return data;
    },

    async closeOffer({ offerId, action, message }) {
      const { data, error } = await getSupabaseClient().rpc('close_listing_offer', {
        p_offer_id: offerId,
        p_action: action,
        p_message: message ?? null,
      });
      if (error) throw new Error(error.message);
      return data;
    },
  },
});

export const fetchUserOffers = () => defaultOffersService.fetchUserOffers();
export const fetchReservedListingIds = () => defaultOffersService.fetchReservedListingIds();
export const createListingOffer = (
  listingId: string,
  amountGhs: number | string,
  message?: string
) => defaultOffersService.createListingOffer(listingId, amountGhs, message);
export const counterListingOffer = (
  offerId: string,
  amountGhs: number | string,
  message?: string
) => defaultOffersService.counterListingOffer(offerId, amountGhs, message);
export const acceptListingOffer = (offerId: string, message?: string) =>
  defaultOffersService.acceptListingOffer(offerId, message);
export const closeListingOffer = (
  offerId: string,
  action: 'reject' | 'withdraw',
  message?: string
) => defaultOffersService.closeListingOffer(offerId, action, message);
