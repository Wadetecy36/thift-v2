import type { User } from 'firebase/auth';
import type { Json, Tables } from '../../types/database.types';
import type { GhanaLocation } from '../../types/marketplace';
import { parseGhsToPesewas } from '../inventoryMath';
import { getFirebaseAuth } from '../firebase/client';
import { getSupabaseClient } from './client';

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

  const seenListingIds = new Set<string>();
  return items.map((item) => {
    if (!UUID_PATTERN.test(item.listingId)) {
      throw new Error('One or more cart items are not linked to a live listing.');
    }
    if (seenListingIds.has(item.listingId)) {
      throw new Error('A listing can only appear once in the order.');
    }
    seenListingIds.add(item.listingId);

    if (item.offerId !== undefined && !UUID_PATTERN.test(item.offerId)) {
      throw new Error('An accepted offer in your cart is not linked to a live negotiation.');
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

    return item.offerId
      ? {
          listing_id: item.listingId,
          quantity: item.quantity,
          expected_unit_price_pesewas: unitPricePesewas,
          offer_id: item.offerId,
        }
      : {
          listing_id: item.listingId,
          quantity: item.quantity,
          expected_unit_price_pesewas: unitPricePesewas,
        };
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

export async function transitionSellerOrderItems(
  orderId: string,
  nextStatus: Extract<OrderStatus, 'confirmed' | 'processing' | 'dispatched'>
): Promise<Tables<'orders'>> {
  getSignedInUser();
  const { data, error } = await getSupabaseClient().rpc('transition_seller_order_items', {
    p_order_id: orderId,
    p_next_status: nextStatus,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function fetchCustomerOrderByReference(
  reference: string
): Promise<CustomerOrder | null> {
  const user = getSignedInUser();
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
  const { data, error } = await getSupabaseClient().rpc('transition_order_status', {
    p_order_id: orderId,
    p_next_status: nextStatus,
    p_cod_collected: codCollected,
  });

  if (error) throw new Error(error.message);
  return data;
}
