export type Category =
  | "Women's Clothing"
  | "Men's Clothing"
  | "Shoes"
  | "Bags"
  | "Accessories"
  | "Streetwear"
  | "Vintage"
  | "Sportswear";

export type GhanaLocation =
  | 'Accra'
  | 'Madina'
  | 'Osu'
  | 'East Legon'
  | 'Kasoa'
  | 'Tema'
  | 'Kumasi'
  | 'Takoradi'
  | 'Cape Coast';

export type Condition = 'New' | 'Slightly used' | 'Used';

export type Gender = 'Women' | 'Men' | 'Unisex';

export type DeliveryOption = 'Pickup & Rider Delivery' | 'Pickup only' | 'Rider Delivery';

export type PaymentMethod = 'MTN Mobile Money' | 'Telecel Cash' | 'AT Money';

export type GarmentSilhouette =
  | 'jacket'
  | 'tshirt'
  | 'shirt'
  | 'hoodie'
  | 'dress'
  | 'skirt'
  | 'trousers'
  | 'shorts'
  | 'sneakers'
  | 'loafers'
  | 'sandals'
  | 'bag'
  | 'tote'
  | 'backpack'
  | 'cap'
  | 'sunglasses'
  | 'belt'
  | 'jersey';

export type ClothConditionGrade = 'Minted' | 'Slight use' | 'Worn' | 'Thrift';

export interface GarmentArtSpec {
  silhouette: GarmentSilhouette;
  primaryColor: string;
  secondaryColor?: string;
  accentColor?: string;
  pattern?: 'solid' | 'striped' | 'colorblock' | 'plaid' | 'ribbed';
  fabricNote?: string;
  conditionGrade?: ClothConditionGrade;
}

export interface Seller {
  id: string;
  name: string;
  shopName: string;
  location: GhanaLocation;
  joinedYear: number;
  bio: string;
  avatarColor: string;
}

export interface Product {
  id: string;
  title: string;
  description: string;
  defects?: string;
  category: Category;
  gender: Gender;
  brand: string;
  price: number;
  previousPrice?: number;
  condition: Condition;
  size: string;
  location: GhanaLocation;
  sellerId: string;
  stock: number;
  negotiable: boolean;
  popularity: number;
  createdAt: string;
  deliveryOption: DeliveryOption;
  imageUrl?: string;
  images?: string[];
  garmentArt: GarmentArtSpec;
  isUserListing?: boolean;
  active?: boolean;
  listingType?: 'single' | 'multi_stock';
  sizeStock?: { sizeLabel: string; stockQuantity: number }[];
}

export type OfferStatus =
  | 'Pending'
  | 'Countered'
  | 'Accepted'
  | 'Rejected'
  | 'Withdrawn'
  | 'Expired';

export interface OfferEvent {
  id: string;
  actor: 'buyer' | 'seller';
  action: 'offered' | 'countered' | 'accepted' | 'rejected' | 'withdrawn' | 'expired';
  amount: number;
  message?: string;
  timestamp: string;
}

export interface Offer {
  id: string;
  productId: string;
  productTitle?: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  askingPrice: number;
  currentProposedPrice: number;
  agreedPrice?: number;
  status: OfferStatus;
  lastActionBy: 'buyer' | 'seller';
  history: OfferEvent[];
  createdAt: string;
  updatedAt: string;
  consumedByOrderRef?: string;
  /** True while an optimistic mutation awaits Supabase commit confirmation. */
  optimistic?: boolean;
}

export type MessageDeliveryState = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface SellerChatMessage {
  id: string;
  sellerId: string;
  productId?: string;
  sender: 'buyer' | 'seller';
  senderName: string;
  text: string;
  timestamp: string;
  read?: boolean;
  /** Delivery status for outgoing messages. Local-demo mode only reports local states honestly. */
  deliveryState?: MessageDeliveryState;
}

export interface CartItem {
  productId: string;
  quantity: number;
  selectedSize?: string;
  agreedPrice?: number;
  offerId?: string;
}

export interface OrderItem {
  productId: string;
  title: string;
  price: number;
  originalPrice?: number;
  offerId?: string;
  quantity: number;
  size: string;
  sellerId: string;
  location: GhanaLocation;
  imageUrl?: string;
  garmentArt: GarmentArtSpec;
}

export interface Order {
  reference: string;
  customerName: string;
  phone: string;
  deliveryLocation: GhanaLocation;
  deliveryAddress: string;
  deliveryInstructions?: string;
  paymentMethod: PaymentMethod;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  createdAt: string;
  status: 'Confirmed (Demo)' | 'Preparing Rider (Demo)' | 'Delivered (Demo)';
}

export interface SavedAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  location: GhanaLocation;
  address: string;
  instructions?: string;
  isDefault?: boolean;
}

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  location: GhanaLocation;
  shopName?: string;
  bio?: string;
}

export type FitFeedback = 'True to size' | 'Runs small' | 'Runs large';

export interface Review {
  id: string;
  orderReference: string;
  productId: string;
  productTitle: string;
  sellerId: string;
  buyerName: string;
  buyerLocation: GhanaLocation;
  rating: number;
  fitFeedback?: FitFeedback;
  comment: string;
  createdAt: string;
}

export type ReportReason =
  | 'Counterfeit or prohibited item'
  | 'Misleading condition or photos'
  | 'Off-platform payment or scam attempt'
  | 'Harassment or inappropriate behaviour'
  | 'Other safety concern';

export interface SafetyReport {
  id: string;
  targetType: 'listing' | 'seller' | 'message';
  targetId: string;
  targetLabel: string;
  reason: ReportReason;
  details: string;
  createdAt: string;
}

export interface NotificationPreferences {
  essentialTransactions: true;
  offerUpdates: boolean;
  orderUpdates: boolean;
  marketingEmails: boolean;
}

export type NotificationRecipientRole = 'buyer' | 'seller' | 'admin';

export type NotificationEntityType = 'offer' | 'order' | 'listing';

export type NotificationType =
  | 'offer_received'
  | 'offer_accepted'
  | 'offer_rejected'
  | 'offer_countered'
  | 'offer_withdrawn'
  | 'offer_expired'
  | 'order_received'
  | 'order_confirmed'
  | 'order_processing'
  | 'order_dispatched'
  | 'order_delivered'
  | 'order_cancelled'
  | 'admin_new_order'
  | 'admin_moderation'
  | 'listing_moderated';

export interface AppNotification {
  id: string;
  recipientUid: string;
  recipientRole: NotificationRecipientRole;
  type: NotificationType;
  title: string;
  message: string;
  entityType: NotificationEntityType;
  entityId: string;
  entityRef?: string;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
}

export interface ConsentCategories {
  necessary: true;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
}

export interface ConsentState {
  version: number;
  decided: boolean;
  updatedAt: string | null;
  categories: ConsentCategories;
}
