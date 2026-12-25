import { Baby, Flower2, Handbag, LayoutGrid, Shirt, SportShoe, type LucideIcon } from 'lucide-react'
import type { Category } from '@/lib/products'

export type CategoryTile = {
  id: Category | 'all'
  label: string
  icon: LucideIcon
  tileClass: string
  iconClass: string
  metaClass: string
}

export const CATEGORY_TILES: CategoryTile[] = [
  {
    id: 'all',
    label: 'All items',
    icon: LayoutGrid,
    tileClass: 'bg-paper text-ink',
    iconClass: 'bg-gold text-ink',
    metaClass: 'text-ink/70',
  },
  {
    id: 'women',
    label: 'Women',
    icon: Flower2,
    tileClass: 'bg-gold text-ink',
    iconClass: 'bg-ink text-gold',
    metaClass: 'text-ink/75',
  },
  {
    id: 'men',
    label: 'Men',
    icon: Shirt,
    tileClass: 'bg-green text-paper',
    iconClass: 'bg-paper text-green',
    metaClass: 'text-paper',
  },
  {
    id: 'kids',
    label: 'Kids',
    icon: Baby,
    tileClass: 'bg-red text-paper',
    iconClass: 'bg-paper text-red',
    metaClass: 'text-paper',
  },
  {
    id: 'shoes',
    label: 'Shoes',
    icon: SportShoe,
    tileClass: 'bg-gold text-ink',
    iconClass: 'bg-ink text-gold',
    metaClass: 'text-ink/75',
  },
  {
    id: 'bags',
    label: 'Bags',
    icon: Handbag,
    tileClass: 'bg-green text-paper',
    iconClass: 'bg-paper text-green',
    metaClass: 'text-paper',
  },
]
