import type { User } from 'firebase/auth';
import type { Tables } from '../../types/database.types';
import type { Offer, OfferEvent, OfferStatus } from '../../types/marketplace';
import { parseGhsToPesewas } from '../inventoryMath';
import { getFirebaseAuth } from '../firebase/client';
import { measureRealtimeMutation, realtimeDiagnostics } from '../realtime/diagnostics';
import { getSupabaseClient } from './client';
import type {
  RealtimeChannelLike,
  RealtimeClientLike,
  RealtimeSubscriptionStatus,
} from './notifications';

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

export function upsertOfferItem(list: readonly Offer[], incoming: Offer): Offer[] {
  const withoutDuplicate = list.filter((item) => item.id !== incoming.id);
  return [incoming, ...withoutDuplicate].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function removeOfferItem(list: readonly Offer[], offerId: string): Offer[] {
  return list.filter((item) => item.id !== offerId);
}

export function buildOptimisticOffer(input: {
  tempId: string;
  productId: string;
  productTitle?: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  askingPrice: number;
  amount: number;
  message?: string;
  now?: string;
}): Offer {
  const timestamp = input.now ?? new Date().toISOString();
  const cleanMessage = input.message?.trim() || undefined;
  return {
    id: input.tempId,
    productId: input.productId,
    productTitle: input.productTitle,
    buyerId: input.buyerId,
    buyerName: input.buyerName,
    sellerId: input.sellerId,
    askingPrice: input.askingPrice,
    currentProposedPrice: input.amount,
    status: 'Pending',
    lastActionBy: 'buyer',
    history: [
      {
        id: `${input.tempId}-event-0`,
        actor: 'buyer',
        action: 'offered',
        amount: input.amount,
        message: cleanMessage,
        timestamp,
      },
    ],
    createdAt: timestamp,
    updatedAt: timestamp,
    optimistic: true,
  };
}

export function replaceOptimisticOffer(
  list: readonly Offer[],
  tempId: string,
  committed: Offer
): Offer[] {
  const withoutTempAndDup = list.filter((item) => item.id !== tempId && item.id !== committed.id);
  return [{ ...committed, optimistic: false }, ...withoutTempAndDup].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function applyOptimisticOfferTransition(
  list: readonly Offer[],
  offerId: string,
  transition:
    | { kind: 'accept'; actor: 'buyer' | 'seller'; message?: string }
    | { kind: 'counter'; actor: 'buyer' | 'seller'; amount: number; message?: string }
    | { kind: 'reject'; actor: 'buyer' | 'seller'; message?: string }
    | { kind: 'withdraw'; actor: 'buyer'; message?: string },
  now: string = new Date().toISOString()
): { nextOffers: Offer[]; previousOffer: Offer | null } {
  const previousOffer = list.find((item) => item.id === offerId) ?? null;
  if (!previousOffer) {
    return { nextOffers: [...list], previousOffer: null };
  }

  const nextStatus: OfferStatus =
    transition.kind === 'accept'
      ? 'Accepted'
      : transition.kind === 'reject'
        ? 'Rejected'
        : transition.kind === 'withdraw'
          ? 'Withdrawn'
          : transition.actor === 'seller'
            ? 'Countered'
            : 'Pending';

  const eventAction: OfferEvent['action'] =
    transition.kind === 'accept'
      ? 'accepted'
      : transition.kind === 'reject'
        ? 'rejected'
        : transition.kind === 'withdraw'
          ? 'withdrawn'
          : 'countered';

  const nextAmount =
    transition.kind === 'counter' ? transition.amount : previousOffer.currentProposedPrice;

  const optimisticEvent: OfferEvent = {
    id: `optimistic-ev-${offerId}-${Date.now()}`,
    actor: transition.actor,
    action: eventAction,
    amount: nextAmount,
    message: transition.message?.trim() || undefined,
    timestamp: now,
  };

  const nextOffer: Offer = {
    ...previousOffer,
    status: nextStatus,
    currentProposedPrice: nextAmount,
    agreedPrice: transition.kind === 'accept' ? previousOffer.currentProposedPrice : previousOffer.agreedPrice,
    lastActionBy: transition.actor,
    updatedAt: now,
    history: [...previousOffer.history, optimisticEvent],
    optimistic: true,
  };

  return {
    nextOffers: upsertOfferItem(list, nextOffer),
    previousOffer,
  };
}

export function rollbackOptimisticOffer(
  list: readonly Offer[],
  offerId: string,
  previousOffer: Offer | null
): Offer[] {
  if (!previousOffer) {
    return list.filter((item) => item.id !== offerId);
  }
  return upsertOfferItem(list, { ...previousOffer, optimistic: false });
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

    async fetchOfferById(offerId: string): Promise<Offer | null> {
      const user = requireSignedInUser();
      if (!UUID_PATTERN.test(offerId)) {
        return null;
      }
      const hydrated = await dependencies.backend.fetchOfferWithEvents(offerId);
      if (!hydrated) {
        return null;
      }
      if (hydrated.buyer_uid !== user.uid && hydrated.seller_uid !== user.uid) {
        return null;
      }
      return mapDbOfferToOffer(hydrated, hydrated.offer_events ?? []);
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

export interface RealtimeOffersEventHandlers {
  uid: string;
  getIdToken: () => Promise<string | null>;
  onOfferChange: (offerId: string, eventType: 'INSERT' | 'UPDATE' | 'DELETE') => void;
  onOfferEventInsert?: (offerId: string, event: OfferEvent) => void;
  onStatusChange?: (status: RealtimeSubscriptionStatus) => void;
}

export function createRealtimeOffersSubscriber(client: RealtimeClientLike) {
  return function subscribeToUserOffers(
    handlers: RealtimeOffersEventHandlers
  ): () => Promise<void> {
    const cleanUid = handlers.uid.trim();
    if (!cleanUid) {
      return async () => {};
    }

    let disposed = false;
    let activeChannel: RealtimeChannelLike | null = null;

    const handleOfferPayload = (payload: {
      eventType: string;
      new?: Record<string, unknown>;
      old?: Record<string, unknown>;
    }) => {
      if (disposed) return;

      if (
        (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') &&
        payload.new
      ) {
        const row = payload.new as Partial<DbOfferRow>;
        if (row.buyer_uid !== cleanUid && row.seller_uid !== cleanUid) return;
        if (typeof row.id === 'string' && UUID_PATTERN.test(row.id)) {
          realtimeDiagnostics.recordEventReceived('offers', row.updated_at ?? row.created_at);
          handlers.onOfferChange(row.id, payload.eventType);
        }
        return;
      }

      if (payload.eventType === 'DELETE' && payload.old) {
        const row = payload.old as Partial<DbOfferRow>;
        if (
          (typeof row.buyer_uid === 'string' || typeof row.seller_uid === 'string') &&
          row.buyer_uid !== cleanUid &&
          row.seller_uid !== cleanUid
        ) {
          return;
        }
        if (typeof row.id === 'string' && UUID_PATTERN.test(row.id)) {
          realtimeDiagnostics.recordEventReceived('offers');
          handlers.onOfferChange(row.id, 'DELETE');
        }
      }
    };

    const handleOfferEventPayload = (payload: {
      eventType: string;
      new?: Record<string, unknown>;
    }) => {
      if (disposed || payload.eventType !== 'INSERT' || !payload.new) return;
      const row = payload.new as Partial<DbOfferEventRow>;
      if (
        typeof row.offer_id === 'string' &&
        UUID_PATTERN.test(row.offer_id) &&
        typeof row.id === 'string' &&
        typeof row.action === 'string' &&
        typeof row.amount_pesewas === 'number' &&
        typeof row.created_at === 'string'
      ) {
        realtimeDiagnostics.recordEventReceived('offers', row.created_at);
        handlers.onOfferEventInsert?.(
          row.offer_id,
          mapDbOfferEvent(row as DbOfferEventRow)
        );
      }
    };

    void (async () => {
      try {
        const token = await handlers.getIdToken();
        if (disposed) return;
        await client.realtime.setAuth(token);
        if (disposed) return;

        const channel = client
          .channel(`offers:${cleanUid}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'offers',
              filter: `buyer_uid=eq.${cleanUid}`,
            },
            handleOfferPayload
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'offers',
              filter: `seller_uid=eq.${cleanUid}`,
            },
            handleOfferPayload
          )
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'offer_events',
            },
            handleOfferEventPayload
          )
          .subscribe((status) => {
            if (disposed) return;
            if (
              status === 'SUBSCRIBED' ||
              status === 'CHANNEL_ERROR' ||
              status === 'TIMED_OUT' ||
              status === 'CLOSED'
            ) {
              realtimeDiagnostics.recordSubscriptionStatus('offers', status);
              handlers.onStatusChange?.(status);
            }
          });

        if (disposed) {
          await client.removeChannel(channel);
          return;
        }
        activeChannel = channel;
      } catch {
        if (!disposed) {
          realtimeDiagnostics.recordSubscriptionStatus('offers', 'CHANNEL_ERROR');
          handlers.onStatusChange?.('CHANNEL_ERROR');
        }
      }
    })();

    return async () => {
      disposed = true;
      const channelToRemove = activeChannel;
      activeChannel = null;
      if (channelToRemove) {
        await client.removeChannel(channelToRemove);
      }
    };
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
      realtimeDiagnostics.recordTargetedFetch('offer.byId');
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
      return measureRealtimeMutation('offer.create', async () => {
        const { data, error } = await getSupabaseClient().rpc('create_listing_offer', {
          p_listing_id: listingId,
          p_amount_pesewas: amountPesewas,
          p_message: message ?? null,
        });
        if (error) throw new Error(error.message);
        return data;
      });
    },

    async counterOffer({ offerId, amountPesewas, message }) {
      return measureRealtimeMutation('offer.counter', async () => {
        const { data, error } = await getSupabaseClient().rpc('counter_listing_offer', {
          p_offer_id: offerId,
          p_amount_pesewas: amountPesewas,
          p_message: message ?? null,
        });
        if (error) throw new Error(error.message);
        return data;
      });
    },

    async acceptOffer({ offerId, message }) {
      return measureRealtimeMutation('offer.accept', async () => {
        const { data, error } = await getSupabaseClient().rpc('accept_listing_offer', {
          p_offer_id: offerId,
          p_message: message ?? null,
        });
        if (error) throw new Error(error.message);
        return data;
      });
    },

    async closeOffer({ offerId, action, message }) {
      return measureRealtimeMutation(`offer.${action}`, async () => {
        const { data, error } = await getSupabaseClient().rpc('close_listing_offer', {
          p_offer_id: offerId,
          p_action: action,
          p_message: message ?? null,
        });
        if (error) throw new Error(error.message);
        return data;
      });
    },
  },
});

export const fetchUserOffers = () => defaultOffersService.fetchUserOffers();
export const fetchOfferById = (offerId: string) => defaultOffersService.fetchOfferById(offerId);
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

export function subscribeToUserOffers(
  handlers: RealtimeOffersEventHandlers
): () => Promise<void> {
  const client = getSupabaseClient();
  const subscribe = createRealtimeOffersSubscriber(client as unknown as RealtimeClientLike);
  return subscribe(handlers);
}
