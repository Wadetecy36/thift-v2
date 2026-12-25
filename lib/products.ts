export type Category = 'women' | 'men' | 'kids' | 'shoes' | 'bags'
export type Condition = 'Like new' | 'Great' | 'Good'
export type SortKey = 'newest' | 'price-asc' | 'price-desc'
export type CollectionId = 'denim'

export type Seller = {
  name: string
  rating: number
  sales: number
}

export type Product = {
  id: string
  name: string
  brand: string
  price: number
  size: string
  condition: Condition
  category: Category
  image: string
  location: string
  listed: string
  hoursAgo: number
  seller: Seller
  description: string
  tags: string[]
  collection?: CollectionId
}

export const CATEGORY_LABELS: Record<Category, string> = {
  women: 'Women',
  men: 'Men',
  kids: 'Kids',
  shoes: 'Shoes',
  bags: 'Bags',
}

export const CONDITIONS: Condition[] = ['Like new', 'Great', 'Good']

export const POPULAR_SEARCHES = ['denim', 'Nike', 'dress', 'jacket', 'kids', 'EU 42']

export const PRODUCTS: Product[] = [
  {
    id: 'levis-501',
    name: "Vintage Levi's 501 straight jeans",
    brand: "Levi's",
    price: 130,
    size: 'W32',
    condition: 'Great',
    category: 'men',
    image: '/products/levis-501.webp',
    location: 'Accra',
    listed: 'Today, 9:12am',
    hoursAgo: 2,
    seller: { name: 'Kwame A.', rating: 4.8, sales: 64 },
    description:
      "Proper 90s-era 501s with a soft fade and the breaking-in already done. Button fly, straight leg, no rips. Waist measures 32 inches, inside leg 30 inches.",
    tags: ['denim', 'jeans', 'levis', 'vintage', 'streetwear'],
    collection: 'denim',
  },
  {
    id: 'nike-windbreaker',
    name: '90s Nike colourblock windbreaker',
    brand: 'Nike',
    price: 95,
    size: 'L',
    condition: 'Like new',
    category: 'men',
    image: '/products/nike-windbreaker.webp',
    location: 'Kumasi',
    listed: 'Today, 6:45am',
    hoursAgo: 5,
    seller: { name: 'Efua M.', rating: 4.9, sales: 120 },
    description:
      'Shell jacket in red and navy with the white swoosh. The zip runs perfectly, the elastic cuffs still snap back, and there are zero stains or tears.',
    tags: ['jacket', 'windbreaker', 'nike', 'vintage', 'sporty'],
  },
  {
    id: 'floral-dress',
    name: 'Floral print midi dress',
    brand: 'H&M',
    price: 75,
    size: 'M',
    condition: 'Like new',
    category: 'women',
    image: '/products/floral-dress.webp',
    location: 'Accra',
    listed: 'Yesterday',
    hoursAgo: 8,
    seller: { name: 'Ama K.', rating: 4.9, sales: 56 },
    description:
      'Lightweight midi with a tie waist and pockets. Worn twice, freshly washed and pressed. Falls just below the knee on someone 5\u20196".',
    tags: ['dress', 'floral', 'midi', 'summer', 'wedding guest'],
  },
  {
    id: 'adidas-track-top',
    name: 'Retro Adidas trefoil track top',
    brand: 'Adidas',
    price: 85,
    size: 'M',
    condition: 'Great',
    category: 'men',
    image: '/products/adidas-track-top.webp',
    location: 'Accra',
    listed: 'Yesterday',
    hoursAgo: 14,
    seller: { name: 'Yaw B.', rating: 4.7, sales: 31 },
    description:
      'Navy track jacket with white sleeve stripes and the trefoil on the chest. Slight bobbling on the cuffs, nothing you notice when it is on.',
    tags: ['track top', 'adidas', 'retro', 'sporty', 'jacket', 'streetwear'],
  },
  {
    id: 'zara-blazer',
    name: 'Checked oversized blazer',
    brand: 'Zara',
    price: 110,
    size: 'L',
    condition: 'Like new',
    category: 'women',
    image: '/products/zara-blazer.webp',
    location: 'Tema',
    listed: 'Yesterday',
    hoursAgo: 20,
    seller: { name: 'Naa D.', rating: 4.8, sales: 22 },
    description:
      'Wool-blend check blazer in an oversized fit with soft padded shoulders and deep pockets. Still has its spare button on the inside tag.',
    tags: ['blazer', 'work', 'office', 'checked', 'jacket'],
  },
  {
    id: 'kids-puma-hoodie',
    name: "Kids' Puma pullover hoodie",
    brand: 'Puma',
    price: 40,
    size: '8\u20139 yrs',
    condition: 'Good',
    category: 'kids',
    image: '/products/kids-puma-hoodie.webp',
    location: 'Kumasi',
    listed: '2 days ago',
    hoursAgo: 26,
    seller: { name: 'Adjoa F.', rating: 4.6, sales: 18 },
    description:
      'Grey fleece hoodie, still soft inside. There is a small mark on the left sleeve you can see in the photo. Washed and ready for school.',
    tags: ['hoodie', 'kids', 'puma', 'school', 'fleece'],
  },
  {
    id: 'converse-sneakers',
    name: 'Chuck Taylor high-top sneakers',
    brand: 'Converse',
    price: 90,
    size: 'EU 42',
    condition: 'Great',
    category: 'shoes',
    image: '/products/converse-sneakers.webp',
    location: 'Accra',
    listed: '2 days ago',
    hoursAgo: 30,
    seller: { name: 'Kwesi O.', rating: 4.7, sales: 40 },
    description:
      'Off-white canvas high-tops, laces included. Cleaned inside and out. The rubber soles have plenty of life left and the toe caps are intact.',
    tags: ['shoes', 'sneakers', 'converse', 'canvas', 'high top'],
  },
  {
    id: 'leather-crossbody-bag',
    name: 'Brown leather crossbody bag',
    brand: 'Vintage',
    price: 60,
    size: 'One size',
    condition: 'Great',
    category: 'bags',
    image: '/products/leather-crossbody-bag.webp',
    location: 'Accra',
    listed: '3 days ago',
    hoursAgo: 34,
    seller: { name: 'Ama K.', rating: 4.9, sales: 56 },
    description:
      'Real leather with a brass buckle and an adjustable strap. Lovely patina on the flap, zip and lining both in great shape.',
    tags: ['bag', 'leather', 'crossbody', 'brown', 'accessories'],
  },
  {
    id: 'nike-air-force',
    name: 'Air Force 1 low sneakers',
    brand: 'Nike',
    price: 150,
    size: 'EU 41',
    condition: 'Good',
    category: 'shoes',
    image: '/products/nike-air-force.webp',
    location: 'Takoradi',
    listed: '3 days ago',
    hoursAgo: 40,
    seller: { name: 'Kofi S.', rating: 4.8, sales: 75 },
    description:
      'White leather AF1s with honest creasing across the toe box. Deep cleaned, no tears, and the insoles have been replaced.',
    tags: ['shoes', 'sneakers', 'nike', 'air force', 'white', 'streetwear'],
  },
  {
    id: 'ralph-lauren-polo',
    name: 'Navy cotton pique polo',
    brand: 'Ralph Lauren',
    price: 55,
    size: 'L',
    condition: 'Great',
    category: 'men',
    image: '/products/ralph-lauren-polo.webp',
    location: 'Accra',
    listed: '3 days ago',
    hoursAgo: 46,
    seller: { name: 'Yaw B.', rating: 4.7, sales: 31 },
    description:
      'Classic navy polo with the red pony on the chest. The colour is still deep, collar has no fraying, and all buttons are there.',
    tags: ['polo', 'shirt', 'ralph lauren', 'classic', 'golf'],
  },
  {
    id: 'carhartt-pants',
    name: 'Carhartt carpenter trousers',
    brand: 'Carhartt',
    price: 130,
    size: 'W34',
    condition: 'Good',
    category: 'men',
    image: '/products/carhartt-pants.webp',
    location: 'Accra',
    listed: '4 days ago',
    hoursAgo: 50,
    seller: { name: 'Kwesi O.', rating: 4.7, sales: 40 },
    description:
      'Double-knee work trousers, broken in exactly how they should be. Hammer loop intact, no holes, slightly faded at the thigh.',
    tags: ['trousers', 'pants', 'carhartt', 'workwear', 'khaki'],
  },
  {
    id: 'hm-denim-skirt',
    name: 'Button-front denim mini skirt',
    brand: 'H&M',
    price: 50,
    size: 'S',
    condition: 'Like new',
    category: 'women',
    image: '/products/hm-denim-skirt.webp',
    location: 'Kumasi',
    listed: '4 days ago',
    hoursAgo: 55,
    seller: { name: 'Naa D.', rating: 4.8, sales: 22 },
    description:
      'Mid-blue denim mini with a full button placket and pockets. Bought, worn once, and kept in a drawer since. Zero fading.',
    tags: ['denim', 'skirt', 'mini', 'hm', 'summer'],
    collection: 'denim',
  },
  {
    id: 'tommy-sweater',
    name: 'Cable-knit flag sweater',
    brand: 'Tommy Hilfiger',
    price: 80,
    size: 'XL',
    condition: 'Great',
    category: 'men',
    image: '/products/tommy-sweater.webp',
    location: 'Tema',
    listed: '5 days ago',
    hoursAgo: 60,
    seller: { name: 'Adjoa F.', rating: 4.6, sales: 18 },
    description:
      'Cream cable knit with the flag logo on the chest. Warm, zero pilling, and no snags. One tiny repair at the inside seam, done neatly.',
    tags: ['sweater', 'knit', 'tommy hilfiger', 'preppy', 'warm'],
  },
  {
    id: 'kids-dungarees',
    name: "Kids' denim dungarees",
    brand: 'Gap',
    price: 25,
    size: '3\u20134 yrs',
    condition: 'Great',
    category: 'kids',
    image: '/products/kids-dungarees.webp',
    location: 'Accra',
    listed: '5 days ago',
    hoursAgo: 70,
    seller: { name: 'Adjoa F.', rating: 4.6, sales: 18 },
    description:
      'Adjustable straps, a big front pocket and popper legs for quick changes. Faded just right and soft from plenty of washes.',
    tags: ['denim', 'dungarees', 'kids', 'overalls'],
    collection: 'denim',
  },
]

export const DENIM_DROP_IDS = PRODUCTS.filter((p) => p.collection === 'denim').map((p) => p.id)

export const MIN_PRICE = Math.min(...PRODUCTS.map((p) => p.price))

export function formatPrice(price: number): string {
  return `GH\u20b5 ${price.toLocaleString('en-US')}`
}

export function formatSize(size: string): string {
  return /^one/i.test(size) ? 'One size' : `Size ${size}`
}

export function categoryCount(category: Category | 'all'): number {
  return category === 'all'
    ? PRODUCTS.length
    : PRODUCTS.filter((p) => p.category === category).length
}

export function matchesQuery(product: Product, query: string): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true

  const haystack = [
    product.name,
    product.brand,
    CATEGORY_LABELS[product.category],
    product.size,
    product.condition,
    product.location,
    product.seller.name,
    ...product.tags,
  ]
    .join(' ')
    .toLowerCase()

  return tokens.every((token) => haystack.includes(token))
}

export function searchProducts(query: string): Product[] {
  return PRODUCTS.filter((p) => matchesQuery(p, query))
}

export function getProduct(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id)
}
