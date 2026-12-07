import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CATEGORIES } from '../data/mockData';
import { Category, Gender } from '../types/marketplace';
import { CATEGORY_THEMES, CategoryIllustration } from './ThriftedIllustrations';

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

interface CategoryShowcaseProps {
  currentState: ShowcaseCurrentState;
  categoryCounts: Record<string, number>;
  onApplyFilter: (patch: ShowcaseFilterPatch) => void;
}

/**
 * Compact single-row horizontal category strip for quick filtering.
 */
export function CategoryShowcase({
  currentState,
  onApplyFilter,
}: CategoryShowcaseProps) {
  const navScrollRef = useRef<HTMLDivElement>(null);

  const scrollNav = (direction: -1 | 1) => {
    const el = navScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(220, el.clientWidth * 0.6), behavior: 'smooth' });
  };

  return (
    <nav
      aria-label="Shop by category"
      className="bg-brand-surface border-b border-brand-border"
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
                className={`min-h-[42px] py-2.5 text-[13px] whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-brand-green text-brand-green font-bold'
                    : 'border-transparent text-brand-muted hover:text-brand-ink font-medium'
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
            className="p-1.5 rounded-md text-brand-muted hover:text-brand-ink hover:bg-brand-cream transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollNav(1)}
            aria-label="Scroll categories right"
            className="p-1.5 rounded-md text-brand-muted hover:text-brand-ink hover:bg-brand-cream transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </nav>
  );
}

/**
 * Single primary mobile & tablet horizontally scrollable category strip with colourful SVG illustrations.
 */
export function CategoryShortcutGrid({
  currentCategory,
  totalCount,
  onApplyFilter,
}: {
  currentCategory: string;
  categoryCounts?: Record<string, number>;
  totalCount: number;
  onApplyFilter: (patch: ShowcaseFilterPatch) => void;
  onJumpToTrending?: () => void;
}) {
  return (
    <section aria-label="Shop by category" className="lg:hidden">
      {currentCategory !== 'All' && (
        <div className="flex items-center justify-between mb-2 px-0.5">
          <span className="text-xs font-semibold text-brand-muted">
            Category: <strong className="text-brand-ink">{currentCategory}</strong>
          </span>
          <button
            type="button"
            onClick={() => onApplyFilter({ resetFirst: true })}
            className="text-xs font-bold text-brand-green hover:underline cursor-pointer"
          >
            Show all ({totalCount})
          </button>
        </div>
      )}

      <div className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory py-0.5 scroll-smooth">
        {/* All */}
        <button
          type="button"
          aria-pressed={currentCategory === 'All'}
          onClick={() => onApplyFilter({ resetFirst: true })}
          className={`group snap-start shrink-0 w-[64px] sm:w-[72px] rounded-2xl pb-1.5 flex flex-col items-center gap-1.5 text-center cursor-pointer transition-all duration-150 focus:outline-none ${
            currentCategory === 'All'
              ? 'border-[1.5px] border-[#0B9E68] dark:border-[#34D399] bg-brand-surface dark:bg-[#131824] shadow-xs'
              : 'border-[1.5px] border-transparent'
          }`}
        >
          <span
            className={`w-full aspect-square rounded-[14px] flex items-center justify-center transition-transform duration-150 group-hover:scale-[1.03] group-active:scale-95 ${CATEGORY_THEMES.All.tileBg}`}
          >
            <CategoryIllustration category="All" className="w-9 h-9 sm:w-10 sm:h-10" />
          </span>
          <span
            className={`text-[11.5px] leading-tight line-clamp-1 px-0.5 ${
              currentCategory === 'All'
                ? 'text-[#0B7D52] dark:text-white font-bold'
                : 'text-brand-ink font-semibold'
            }`}
          >
            All
          </span>
        </button>

        {/* Core 8 Categories */}
        {CATEGORIES.map((cat) => {
          const active = currentCategory === cat;
          const theme = CATEGORY_THEMES[cat];
          const shortLabel = cat
            .replace("'s Clothing", '')
            .replace('Clothing', '')
            .trim();

          return (
            <button
              key={cat}
              type="button"
              aria-pressed={active}
              onClick={() => onApplyFilter({ resetFirst: true, category: cat })}
              className={`group snap-start shrink-0 w-[64px] sm:w-[72px] rounded-2xl pb-1.5 flex flex-col items-center gap-1.5 text-center cursor-pointer transition-all duration-150 focus:outline-none ${
                active
                  ? 'border-[1.5px] border-[#0B9E68] dark:border-[#34D399] bg-brand-surface dark:bg-[#131824] shadow-xs'
                  : 'border-[1.5px] border-transparent'
              }`}
            >
              <span
                className={`w-full aspect-square rounded-[14px] flex items-center justify-center transition-transform duration-150 group-hover:scale-[1.03] group-active:scale-95 ${theme.tileBg} ${theme.tileHover}`}
              >
                <CategoryIllustration category={cat} className="w-9 h-9 sm:w-10 sm:h-10" />
              </span>
              <span
                className={`text-[11.5px] leading-tight line-clamp-1 px-0.5 ${
                  active
                    ? 'text-[#0B7D52] dark:text-white font-bold'
                    : 'text-brand-ink font-semibold'
                }`}
              >
                {shortLabel}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Illustrated category strip exported for reuse across browse/shop views.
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
      className="bg-brand-surface border-y border-brand-border py-10 sm:py-12"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display font-bold text-lg sm:text-xl text-brand-ink">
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
          {CATEGORIES.map((cat) => {
            const active = currentCategory === cat;
            const count = categoryCounts[cat] ?? 0;
            const theme = CATEGORY_THEMES[cat];
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => onApplyFilter({ resetFirst: true, category: cat })}
                className={`group text-center flex flex-col items-center p-3 rounded-2xl border bg-brand-cream/60 transition-all cursor-pointer ${
                  active
                    ? `border-transparent ${theme.activeRing}`
                    : 'border-brand-border hover:border-brand-green hover:-translate-y-0.5'
                }`}
              >
                <span
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-colors ${theme.tileBg} ${theme.tileHover}`}
                >
                  <CategoryIllustration category={cat} className="w-10 h-10" />
                </span>
                <span
                  className={`mt-2.5 text-xs font-bold leading-tight line-clamp-1 ${
                    active ? theme.accentText : 'text-brand-ink group-hover:text-brand-green'
                  }`}
                >
                  {cat}
                </span>
                <span className="text-[11px] text-brand-muted tabular-nums mt-0.5">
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
