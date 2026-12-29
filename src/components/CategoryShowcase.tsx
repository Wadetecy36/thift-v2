import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CATEGORIES } from '../data/mockData';
import { Category, Gender } from '../types/marketplace';
import { CategoryIllustration } from './ThriftedIllustrations';

export interface ShowcaseFilterPatch {
  category?: string;
  gender?: Gender | 'All';
  searchTerm?: string;
  negotiableOnly?: boolean;
  maxPrice?: string;
  sortBy?: 'newest' | 'lowest' | 'highest' | 'popular';
  resetFirst?: boolean;
}

export interface ShowcaseCurrentState {
  category: string;
  gender: string;
  searchTerm: string;
  negotiableOnly: boolean;
  maxPrice: string;
  sortBy: string;
}

interface TopNavItem {
  id: string;
  label: string;
  patch: ShowcaseFilterPatch;
  isActive: (s: ShowcaseCurrentState) => boolean;
}

const TOP_NAV_ITEMS: TopNavItem[] = [
  {
    id: 'all',
    label: 'All finds',
    patch: { resetFirst: true, sortBy: 'newest' },
    isActive: (s) =>
      s.category === 'All' &&
      s.gender === 'All' &&
      !s.searchTerm &&
      !s.negotiableOnly &&
      !s.maxPrice,
  },
  {
    id: 'women',
    label: 'Women',
    patch: { resetFirst: true, gender: 'Women' },
    isActive: (s) => s.gender === 'Women' && s.category === 'All' && !s.searchTerm,
  },
  {
    id: 'men',
    label: 'Men',
    patch: { resetFirst: true, gender: 'Men' },
    isActive: (s) => s.gender === 'Men' && s.category === 'All' && !s.searchTerm,
  },
  ...CATEGORIES.filter((c) => c !== "Women's Clothing" && c !== "Men's Clothing").map(
    (cat: Category) => ({
      id: `nav-${cat}`,
      label: cat,
      patch: { resetFirst: true, category: cat },
      isActive: (s: ShowcaseCurrentState) => s.category === cat && !s.searchTerm,
    })
  ),
  {
    id: 'under-150',
    label: 'Under GH₵ 150',
    patch: { resetFirst: true, maxPrice: '150', sortBy: 'lowest' },
    isActive: (s) => s.maxPrice === '150',
  },
  {
    id: 'negotiable',
    label: 'Open to offers',
    patch: { resetFirst: true, negotiableOnly: true },
    isActive: (s) => s.negotiableOnly,
  },
];

// Alternating v0 poster-style tile colours: paper, mustard, green, terracotta
const POSTER_TILE_STYLES: {
  tile: string;
  iconBox: string;
  meta: string;
}[] = [
  {
    tile: 'bg-brand-surface text-brand-ink',
    iconBox: 'bg-brand-mustard text-brand-mustard-fg',
    meta: 'text-brand-muted',
  },
  {
    tile: 'bg-brand-mustard text-brand-mustard-fg',
    iconBox: 'bg-brand-inverse text-brand-mustard',
    meta: 'text-brand-mustard-fg/80',
  },
  {
    tile: 'bg-brand-primary-surface text-brand-primary-surface-fg',
    iconBox: 'bg-brand-surface text-brand-green',
    meta: 'text-brand-primary-surface-fg/90',
  },
  {
    tile: 'bg-brand-terracotta-surface text-brand-terracotta-surface-fg',
    iconBox: 'bg-brand-surface text-brand-terracotta',
    meta: 'text-brand-terracotta-surface-fg/90',
  },
];

function shortLabel(cat: string): string {
  return cat.replace("'s Clothing", '').replace('Clothing', '').trim();
}

export function CategoryShowcase({
  currentState,
  onApplyFilter,
}: {
  currentState: ShowcaseCurrentState;
  categoryCounts: Record<string, number>;
  onApplyFilter: (patch: ShowcaseFilterPatch) => void;
}) {
  const navScrollRef = useRef<HTMLDivElement>(null);

  const scrollNav = (direction: -1 | 1) => {
    const el = navScrollRef.current;
    if (!el) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({
      left: direction * Math.max(220, el.clientWidth * 0.6),
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  };

  return (
    <nav
      aria-label="Shop by category"
      className="bg-brand-surface border-b-2 border-brand-border-strong"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 flex items-center gap-2">
        <div
          ref={navScrollRef}
          className="flex-1 flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar scroll-smooth"
        >
          {TOP_NAV_ITEMS.map((item) => {
            const active = item.isActive(currentState);
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onApplyFilter(item.patch)}
                className={`min-h-[44px] py-2.5 text-[13px] whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-brand-green text-brand-green font-extrabold'
                    : 'border-transparent text-brand-muted hover:text-brand-ink font-semibold'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="hidden md:flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => scrollNav(-1)}
            aria-label="Scroll categories left"
            className="p-1.5 rounded-md text-brand-muted hover:text-brand-ink hover:bg-brand-surface-alt transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollNav(1)}
            aria-label="Scroll categories right"
            className="p-1.5 rounded-md text-brand-muted hover:text-brand-ink hover:bg-brand-surface-alt transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </nav>
  );
}

/**
 * Bold v0 market-poster category tiles — horizontal snap scroller on mobile,
 * structured poster grid on tablet/desktop.
 */
export function CategoryShortcutGrid({
  currentCategory,
  categoryCounts = {},
  totalCount,
  onApplyFilter,
}: {
  currentCategory: string;
  categoryCounts?: Record<string, number>;
  totalCount: number;
  onApplyFilter: (patch: ShowcaseFilterPatch) => void;
  onJumpToTrending?: () => void;
}) {
  const tiles: { id: string; label: string; category: Category | 'All'; count: number }[] = [
    { id: 'all', label: 'All items', category: 'All', count: totalCount },
    ...CATEGORIES.map((cat) => ({
      id: cat,
      label: shortLabel(cat),
      category: cat,
      count: categoryCounts[cat] ?? 0,
    })),
  ];

  return (
    <section aria-labelledby="home-categories-heading" className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2
            id="home-categories-heading"
            className="font-display text-2xl sm:text-[1.85rem] font-extrabold tracking-[-0.025em] text-brand-ink"
          >
            Shop by category
          </h2>
          <p className="mt-1 text-sm sm:text-[15px] font-medium text-brand-muted">
            {totalCount} {totalCount === 1 ? 'piece' : 'pieces'} on the rack. Tap a category to see what&apos;s inside.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onApplyFilter({ resetFirst: true })}
          className="hidden sm:inline text-sm font-bold text-brand-ink underline decoration-2 underline-offset-4 hover:decoration-brand-mustard hover:decoration-[3px] cursor-pointer"
        >
          View all items
        </button>
      </div>

      <div className="no-scrollbar -mx-4 mt-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-5">
        {tiles.slice(0, 9).map((tile, idx) => {
          const active = currentCategory === tile.category;
          const style = POSTER_TILE_STYLES[idx % POSTER_TILE_STYLES.length];
          return (
            <button
              key={tile.id}
              type="button"
              aria-pressed={active}
              onClick={() =>
                tile.category === 'All'
                  ? onApplyFilter({ resetFirst: true })
                  : onApplyFilter({ resetFirst: true, category: tile.category })
              }
              className={`group flex min-w-[8.75rem] sm:min-w-0 snap-start flex-col items-start gap-3 rounded-lg border-2 border-brand-border-strong p-3.5 sm:p-4 text-left cursor-pointer transition-[transform,box-shadow,background-color,color] duration-150 hover:-translate-y-0.5 hover:shadow-[var(--th-shadow-md)] active:translate-y-0 active:shadow-[var(--th-shadow-sm)] ${
                active
                  ? 'bg-brand-inverse text-brand-inverse-fg shadow-[var(--th-shadow-md)]'
                  : style.tile
              }`}
            >
              <span
                className={`grid w-11 h-11 place-items-center rounded-[8px] border-2 shrink-0 ${
                  active
                    ? 'border-brand-mustard bg-brand-mustard text-brand-mustard-fg'
                    : `border-brand-border-strong bg-brand-surface`
                }`}
              >
                <CategoryIllustration category={tile.category} className="w-8 h-8" />
              </span>
              <span className="block min-w-0 w-full">
                <span className="block font-display text-lg font-extrabold leading-tight tracking-[-0.015em] truncate">
                  {tile.label}
                </span>
                <span
                  className={`mt-0.5 block text-xs font-semibold sm:text-[13px] tabular-nums ${
                    active ? 'text-brand-inverse-fg/80' : style.meta
                  }`}
                >
                  {tile.count} {tile.count === 1 ? 'piece' : 'pieces'}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Illustrated category band kept for reuse across browse views.
 */
export function CategoryVisualBand({
  currentCategory,
  categoryCounts,
  onApplyFilter,
}: {
  currentCategory: string;
  categoryCounts: Record<string, number>;
  onApplyFilter: (patch: ShowcaseFilterPatch) => void;
}) {
  return (
    <section
      aria-label="Explore by category"
      className="bg-brand-surface border-y-2 border-brand-border-strong py-10 sm:py-12"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display font-extrabold text-xl sm:text-2xl text-brand-ink">
            Explore by category
          </h2>
          {currentCategory !== 'All' && (
            <button
              type="button"
              onClick={() => onApplyFilter({ resetFirst: true })}
              className="text-xs font-bold text-brand-green hover:underline cursor-pointer"
            >
              View all categories
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {CATEGORIES.map((cat, idx) => {
            const active = currentCategory === cat;
            const count = categoryCounts[cat] ?? 0;
            const style = POSTER_TILE_STYLES[idx % POSTER_TILE_STYLES.length];
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => onApplyFilter({ resetFirst: true, category: cat })}
                className={`group text-left flex flex-col items-start gap-2.5 p-3 rounded-lg border-2 border-brand-border-strong transition-[transform,box-shadow,background-color,color] duration-150 active:translate-y-0 active:shadow-none cursor-pointer ${
                  active
                    ? 'bg-brand-inverse text-brand-inverse-fg shadow-[var(--th-shadow-md)]'
                    : `${style.tile} hover:-translate-y-0.5 hover:shadow-[var(--th-shadow-sm)]`
                }`}
              >
                <span className="w-10 h-10 rounded-lg border-2 border-brand-border-strong bg-brand-surface flex items-center justify-center">
                  <CategoryIllustration category={cat} className="w-7 h-7" />
                </span>
                <span className="font-display text-sm font-extrabold leading-tight truncate w-full">
                  {shortLabel(cat)}
                </span>
                <span className="text-[11px] opacity-80 tabular-nums -mt-1.5">
                  {count} {count === 1 ? 'item' : 'items'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
