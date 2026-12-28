import type {
  Category,
  Condition,
  OfferStatus,
  OrderStatus,
  PaymentStatus,
} from './types'

export const CATEGORY_LABELS: Record<Category, string> = {
  women: 'Women',
  men: 'Men',
  kids: 'Kids',
  shoes: 'Shoes',
  bags: 'Bags',
}

export const CATEGORIES: Category[] = ['women', 'men', 'kids', 'shoes', 'bags']
export const CONDITIONS: Condition[] = ['Like new', 'Great', 'Good']
export const POPULAR_SEARCHES = ['denim', 'Nike', 'dress', 'jacket', 'kids', 'EU 42']

export const SIZE_OPTIONS = [
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  'W30',
  'W32',
  'W34',
  'W36',
  'EU 39',
  'EU 40',
  'EU 41',
  'EU 42',
  'EU 43',
  'EU 44',
  '3–4 yrs',
  '5–6 yrs',
  '7–8 yrs',
  '8–9 yrs',
  '10–11 yrs',
  'One size',
]

export const GH_REGIONS = [
  'Greater Accra',
  'Ashanti',
  'Western',
  'Central',
  'Eastern',
  'Volta',
  'Northern',
  'Bono',
  'Ahafo',
  'Oti',
  'Upper East',
  'Upper West',
  'Savannah',
  'North East',
  'Western North',
]

export const PRODUCT_IMAGE_LIBRARY = [
  '/products/levis-501.webp',
  '/products/nike-windbreaker.webp',
  '/products/floral-dress.webp',
  '/products/adidas-track-top.webp',
  '/products/zara-blazer.webp',
  '/products/kids-puma-hoodie.webp',
  '/products/converse-sneakers.webp',
  '/products/leather-crossbody-bag.webp',
  '/products/nike-air-force.webp',
  '/products/ralph-lauren-polo.webp',
  '/products/carhartt-pants.webp',
  '/products/hm-denim-skirt.webp',
  '/products/tommy-sweater.webp',
  '/products/kids-dungarees.webp',
  '/products/levis-trucker-jacket.png',
  '/products/knit-cardigan.png',
  '/products/nike-air-max.png',
  '/products/canvas-tote.png',
  '/products/ankara-wrap-dress.png',
  '/products/kids-tracksuit.png',
  '/products/levis-501-detail.png',
]

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Unpaid · cash on delivery',
  paid_on_delivery: 'Paid on delivery',
}

export const OFFER_STATUS_LABELS: Record<OfferStatus, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  rejected: 'Rejected',
  expired: 'Expired',
}

export function formatPrice(price: number): string {
  return `GH₵ ${Math.round(price).toLocaleString('en-US')}`
}

export function formatSize(size: string): string {
  return /^one/i.test(size) ? 'One size' : `Size ${size}`
}

const DATE_LOCALE = 'en-GB'
const GH_TIME_ZONE = 'Africa/Accra'

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(DATE_LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: GH_TIME_ZONE,
  }).format(new Date(iso))
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat(DATE_LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: GH_TIME_ZONE,
  }).format(new Date(iso))
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat(DATE_LOCALE, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: GH_TIME_ZONE,
  }).format(new Date(iso))
}

export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat(DATE_LOCALE, {
    day: 'numeric',
    month: 'short',
    timeZone: GH_TIME_ZONE,
  }).format(new Date(iso))
}

export function initials(name: string): string {
  return name
    .replace(/\./g, '')
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function matchesProductQuery(
  product: {
    name: string
    brand: string
    category: Category
    size: string
    condition: Condition
    location: string
    tags: string[]
  },
  query: string,
): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true

  const haystack = [
    product.name,
    product.brand,
    CATEGORY_LABELS[product.category],
    product.size,
    product.condition,
    product.location,
    ...product.tags,
  ]
    .join(' ')
    .toLowerCase()

  return tokens.every((token) => haystack.includes(token))
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural
}
