import type { User } from 'firebase/auth';
import type { Json, Tables } from '../../types/database.types';
import type { GhanaLocation } from '../../types/marketplace';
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

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'dispatched'
  | 'delivered'
  | 'cancelled';

export interface CodCheckoutItem {
  listingId: string;
  quantity: number;
  unitPriceGhs: number;
  selectedSize?: string;
  offerId?: string;
  agreedPrice?: number;
}

export interface PlaceCodOrderInput {
  idempotencyKey: string;
  customerName: string;
  phone: string;
  deliveryLocation: GhanaLocation;
  deliveryAddress: string;
  deliveryInstructions?: string;
  items: readonly CodCheckoutItem[];
}

export type CustomerOrder = Tables<'orders'> & {
  order_items: Tables<'order_items'>[];
};

export type FulfillmentOrder = CustomerOrder;

function getSignedInUser(): User {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error('Sign in with your THRIFTED account to place or view an order.');
  return user;
}

export function buildCodOrderItems(items: readonly CodCheckoutItem[]): Json {
  if (items.length < 1 || items.length > 50) {
    throw new Error('An order must contain between one and fifty items.');
  }

  const seenLineKeys = new Set<string>();
  const seenOfferIds = new Set<string>();
  return items.map((item) => {
    if (!UUID_PATTERN.test(item.listingId)) {
      throw new Error('One or more cart items are not linked to a live listing.');
    }
    const normalizedSize = item.selectedSize?.trim() || '';
    const lineKey = `${item.listingId.toLowerCase()}::${normalizedSize.toLowerCase()}`;
    if (seenLineKeys.has(lineKey)) {
      throw new Error(
        normalizedSize
          ? 'Each listing and size combination can only appear once in the order.'
          : 'A listing can only appear once in the order.'
      );
    }
    seenLineKeys.add(lineKey);

    if (item.offerId !== undefined && !UUID_PATTERN.test(item.offerId)) {
      throw new Error('An accepted offer in your cart is not linked to a live negotiation.');
    }
    if (item.offerId) {
      const normalizedOfferId = item.offerId.toLowerCase();
      if (seenOfferIds.has(normalizedOfferId)) {
        throw new Error('Each accepted offer can only appear once in the order.');
      }
      seenOfferIds.add(normalizedOfferId);
    }
    if (item.agreedPrice !== undefined && !item.offerId) {
      throw new Error('An offer-priced cart item is missing its accepted offer reference.');
    }
    if (item.offerId && item.quantity !== 1) {
      throw new Error('Agreed offer pricing applies to 1 unit.');
    }

    const effectiveUnitPriceGhs = item.offerId ? (item.agreedPrice ?? item.unitPriceGhs) : item.unitPriceGhs;
    const unitPricePesewas = parseGhsToPesewas(effectiveUnitPriceGhs);
    if (
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 20 ||
      unitPricePesewas === null ||
      unitPricePesewas <= 0
    ) {
      throw new Error('One or more cart items have an invalid quantity or price.');
    }

    const base: Record<string, string | number> = {
      listing_id: item.listingId,
      quantity: item.quantity,
      expected_unit_price_pesewas: unitPricePesewas,
    };
    if (item.offerId) {
      base.offer_id = item.offerId;
    }
    if (normalizedSize) {
      base.selected_size = normalizedSize;
    }
    return base;
  });
}

export async function placeCodOrder(input: PlaceCodOrderInput): Promise<Tables<'orders'>> {
  const user = getSignedInUser();
  if (!UUID_PATTERN.test(input.idempotencyKey)) {
    throw new Error('A valid checkout request key is required. Please reload checkout and try again.');
  }

  const { data, error } = await getSupabaseClient()
    .rpc('place_cod_order', {
      p_idempotency_key: input.idempotencyKey,
      p_customer_name: input.customerName.trim(),
      p_customer_phone: input.phone.trim(),
      p_delivery_location: input.deliveryLocation,
      p_delivery_address: input.deliveryAddress.trim(),
      p_delivery_instructions: input.deliveryInstructions?.trim() || '',
      p_items: buildCodOrderItems(input.items),
    });

  if (error) throw new Error(error.message);
  if (data.customer_uid !== user.uid) {
    throw new Error('The saved order does not belong to the signed-in account.');
  }
  return data;
}

export async function fetchCustomerOrders(): Promise<CustomerOrder[]> {
  const user = getSignedInUser();
  const { data, error } = await getSupabaseClient()
    .from('orders')
    .select('*, order_items(*)')
    .eq('customer_uid', user.uid)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

export async function fetchSellerOrders(): Promise<FulfillmentOrder[]> {
  getSignedInUser();
  const { data, error } = await getSupabaseClient()
    .from('orders')
    .select('*, order_items(*)')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data.filter((order) => order.order_items.length > 0);
}

export async function fetchAdminOrders(): Promise<FulfillmentOrder[]> {
  getSignedInUser();
  const { data, error } = await getSupabaseClient()
    .from('orders')
    .select('*, order_items(*)')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

export async function fetchCustomerOrderById(orderId: string): Promise<CustomerOrder | null> {
  const user = getSignedInUser();
  if (!UUID_PATTERN.test(orderId)) return null;
  realtimeDiagnostics.recordTargetedFetch('order.customerById');
  const { data, error } = await getSupabaseClient()
    .from('orders')
    .select('*, order_items(*)')
    .eq('customer_uid', user.uid)
    .eq('id', orderId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

export async function fetchSellerOrderById(orderId: string): Promise<FulfillmentOrder | null> {
  getSignedInUser();
  if (!UUID_PATTERN.test(orderId)) return null;
  realtimeDiagnostics.recordTargetedFetch('order.sellerById');
  const { data, error } = await getSupabaseClient()
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', orderId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data || data.order_items.length === 0) return null;
  return data;
}

export async function fetchAdminOrderById(orderId: string): Promise<FulfillmentOrder | null> {
  getSignedInUser();
  if (!UUID_PATTERN.test(orderId)) return null;
  realtimeDiagnostics.recordTargetedFetch('order.adminById');
  const { data, error } = await getSupabaseClient()
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', orderId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

export function upsertOrderItem(
  list: readonly CustomerOrder[],
  incoming: CustomerOrder
): CustomerOrder[] {
  const withoutDuplicate = list.filter((item) => item.id !== incoming.id);
  return [incoming, ...withoutDuplicate].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export function applyOptimisticOrderStatus(
  list: readonly CustomerOrder[],
  orderId: string,
  nextStatus: OrderStatus,
  options?: {
    sellerUidOnly?: string;
    markCodPaid?: boolean;
  }
): { nextOrders: CustomerOrder[]; previousOrder: CustomerOrder | null } {
  const previousOrder = list.find((item) => item.id === orderId) ?? null;
  if (!previousOrder) {
    return { nextOrders: [...list], previousOrder: null };
  }

  const nowIso = new Date().toISOString();
  const nextItems = previousOrder.order_items.map((item) => {
    if (options?.sellerUidOnly && item.seller_uid !== options.sellerUidOnly) {
      return item;
    }
    return {
      ...item,
      fulfillment_status: nextStatus,
    };
  });

  const allItemsSame = nextItems.every((item) => item.fulfillment_status === nextStatus);
  const nextOrderStatus = options?.sellerUidOnly
    ? allItemsSame
      ? nextStatus
      : previousOrder.status
    : nextStatus;

  const updated: CustomerOrder = {
    ...previousOrder,
    status: nextOrderStatus,
    payment_status: options?.markCodPaid ? 'paid' : previousOrder.payment_status,
    updated_at: nowIso,
    order_items: nextItems,
  };

  return {
    nextOrders: upsertOrderItem(list, updated),
    previousOrder,
  };
}

export function rollbackOptimisticOrder(
  list: readonly CustomerOrder[],
  orderId: string,
  previousOrder: CustomerOrder | null
): CustomerOrder[] {
  if (!previousOrder) {
    return list.filter((item) => item.id !== orderId);
  }
  return upsertOrderItem(list, previousOrder);
}

export async function transitionSellerOrderItems(
  orderId: string,
  nextStatus: Extract<OrderStatus, 'confirmed' | 'processing' | 'dispatched'>
): Promise<Tables<'orders'>> {
  getSignedInUser();
  return measureRealtimeMutation('order.sellerTransition', async () => {
    const { data, error } = await getSupabaseClient().rpc('transition_seller_order_items', {
      p_order_id: orderId,
      p_next_status: nextStatus,
    });

    if (error) throw new Error(error.message);
    return data;
  });
}

export async function fetchCustomerOrderByReference(
  reference: string
): Promise<CustomerOrder | null> {
  const user = getSignedInUser();
  realtimeDiagnostics.recordTargetedFetch('order.byReference');
  const { data, error } = await getSupabaseClient()
    .from('orders')
    .select('*, order_items(*)')
    .eq('customer_uid', user.uid)
    .eq('order_reference', reference)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

export async function transitionOrderStatus(
  orderId: string,
  nextStatus: OrderStatus,
  codCollected = false
): Promise<Tables<'orders'>> {
  getSignedInUser();
  return measureRealtimeMutation(`order.${nextStatus}`, async () => {
    const { data, error } = await getSupabaseClient().rpc('transition_order_status', {
      p_order_id: orderId,
      p_next_status: nextStatus,
      p_cod_collected: codCollected,
    });

    if (error) throw new Error(error.message);
    return data;
  });
}

export type RealtimeOrderScope = 'customer' | 'seller' | 'admin';

export interface RealtimeOrdersEventHandlers {
  uid: string;
  scope: RealtimeOrderScope;
  getIdToken: () => Promise<string | null>;
  onOrderChange: (orderId: string, eventType: 'INSERT' | 'UPDATE' | 'DELETE') => void;
  onStatusChange?: (status: RealtimeSubscriptionStatus) => void;
}

export function createRealtimeOrdersSubscriber(client: RealtimeClientLike) {
  return function subscribeToUserOrders(
    handlers: RealtimeOrdersEventHandlers
  ): () => Promise<void> {
    const cleanUid = handlers.uid.trim();
    if (!cleanUid) {
      return async () => {};
    }

    let disposed = false;
    let activeChannel: RealtimeChannelLike | null = null;

    const handleOrderPayload = (payload: {
      eventType: string;
      new?: Record<string, unknown>;
      old?: Record<string, unknown>;
    }) => {
      if (disposed) return;

      const record = payload.eventType === 'DELETE' ? payload.old : payload.new;
      if (!record) return;

      if (handlers.scope === 'customer') {
        const customerUid = record.customer_uid;
        if (typeof customerUid === 'string' && customerUid !== cleanUid) return;
      }

      const orderId = record.id;
      if (typeof orderId !== 'string' || !UUID_PATTERN.test(orderId)) return;

      const timestamp =
        typeof record.updated_at === 'string'
          ? record.updated_at
          : typeof record.created_at === 'string'
            ? record.created_at
            : null;
      realtimeDiagnostics.recordEventReceived('orders', timestamp);

      if (
        payload.eventType === 'INSERT' ||
        payload.eventType === 'UPDATE' ||
        payload.eventType === 'DELETE'
      ) {
        handlers.onOrderChange(orderId, payload.eventType);
      }
    };

    const handleOrderItemPayload = (payload: {
      eventType: string;
      new?: Record<string, unknown>;
      old?: Record<string, unknown>;
    }) => {
      if (disposed) return;
      const record = payload.eventType === 'DELETE' ? payload.old : payload.new;
      if (!record) return;

      if (handlers.scope === 'seller') {
        const sellerUid = record.seller_uid;
        if (typeof sellerUid === 'string' && sellerUid !== cleanUid) return;
      }

      const orderId = record.order_id;
      if (typeof orderId !== 'string' || !UUID_PATTERN.test(orderId)) return;
      const timestamp =
        typeof record.updated_at === 'string'
          ? record.updated_at
          : typeof record.created_at === 'string'
            ? record.created_at
            : null;
      realtimeDiagnostics.recordEventReceived('orders', timestamp);
      handlers.onOrderChange(orderId, 'UPDATE');
    };

    void (async () => {
      try {
        const token = await handlers.getIdToken();
        if (disposed) return;
        await client.realtime.setAuth(token);
        if (disposed) return;

        let channel = client.channel(`orders:${handlers.scope}:${cleanUid}`);

        if (handlers.scope === 'customer') {
          channel = channel.on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'orders',
              filter: `customer_uid=eq.${cleanUid}`,
            },
            handleOrderPayload
          );
        } else if (handlers.scope === 'seller') {
          channel = channel
            .on(
              'postgres_changes',
              {
                event: '*',
                schema: 'public',
                table: 'order_items',
                filter: `seller_uid=eq.${cleanUid}`,
              },
              handleOrderItemPayload
            )
            .on(
              'postgres_changes',
              {
                event: 'UPDATE',
                schema: 'public',
                table: 'orders',
              },
              handleOrderPayload
            );
        } else {
          channel = channel.on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'orders',
            },
            handleOrderPayload
          );
        }

        channel = channel.subscribe((status) => {
          if (disposed) return;
          if (
            status === 'SUBSCRIBED' ||
            status === 'CHANNEL_ERROR' ||
            status === 'TIMED_OUT' ||
            status === 'CLOSED'
          ) {
            realtimeDiagnostics.recordSubscriptionStatus('orders', status);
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
          realtimeDiagnostics.recordSubscriptionStatus('orders', 'CHANNEL_ERROR');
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

export function subscribeToUserOrders(
  handlers: RealtimeOrdersEventHandlers
): () => Promise<void> {
  const client = getSupabaseClient();
  const subscribe = createRealtimeOrdersSubscriber(client as unknown as RealtimeClientLike);
  return subscribe(handlers);
}
