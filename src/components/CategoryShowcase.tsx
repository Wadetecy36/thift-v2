import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { CATEGORIES, PHOTO_ASSETS } from '../data/mockData';
import { Category, Gender } from '../types/marketplace';

export interface ShowcaseFilterPatch {
  category?: string;
  gender?: Gender | 'All';
  searchTerm?: string;
  negotiableOnly?: boolean;
  maxPrice?: string;
  sortBy?: 'newest' | 'lowest' | 'highest' | 'popular';
  resetFirst?: boolean;
}

interface ShowcaseTile {
  id: string;
  label: string;
  imageUrl: string;
  imageClassName?: string;
  patch: ShowcaseFilterPatch;
  isActive: (state: ShowcaseCurrentState) => boolean;
}

export interface ShowcaseCurrentState {
  category: string;
  gender: string;
  searchTerm: string;
  negotiableOnly: boolean;
  maxPrice: string;
  sortBy: string;
}

const SHOWCASE_TILES: ShowcaseTile[] = [
  {
    id: 'women',
    label: 'Women',
    imageUrl: PHOTO_ASSETS.floralMidi,
    patch: { resetFirst: true, gender: 'Women' },
    isActive: (s) => s.gender === 'Women' && s.category === 'All' && !s.searchTerm,
  },
  {
    id: 'men',
    label: 'Men',
    imageUrl: PHOTO_ASSETS.linenShirt,
    patch: { resetFirst: true, gender: 'Men' },
    isActive: (s) => s.gender === 'Men' && s.category === 'All' && !s.searchTerm,
  },
  {
    id: 'new-in',
    label: 'New In',
    imageUrl: PHOTO_ASSETS.streetwearHoodie,
    patch: { resetFirst: true, sortBy: 'newest' },
    isActive: (s) =>
      s.category === 'All' &&
      s.gender === 'All' &&
      !s.searchTerm &&
      !s.negotiableOnly &&
      !s.maxPrice &&
      s.sortBy === 'newest',
  },
  {
    id: 'dresses',
    label: 'Dresses',
    imageUrl: PHOTO_ASSETS.floralMidi,
    imageClassName: 'object-center scale-105',
    patch: { resetFirst: true, category: "Women's Clothing", searchTerm: 'dress' },
    isActive: (s) => s.searchTerm.toLowerCase() === 'dress',
  },
  {
    id: 'shoes',
    label: 'Shoes',
    imageUrl: PHOTO_ASSETS.sneakersRetro,
    patch: { resetFirst: true, category: 'Shoes' },
    isActive: (s) => s.category === 'Shoes' && !s.searchTerm,
  },
  {
    id: 'bags',
    label: 'Bags',
    imageUrl: PHOTO_ASSETS.leatherBag,
    patch: { resetFirst: true, category: 'Bags' },
    isActive: (s) => s.category === 'Bags' && !s.searchTerm,
  },
  {
    id: 'jackets',
    label: 'Denim & Jackets',
    imageUrl: PHOTO_ASSETS.denimJacket,
    patch: { resetFirst: true, searchTerm: 'jacket' },
    isActive: (s) => s.searchTerm.toLowerCase() === 'jacket',
  },
  {
    id: 'vintage',
    label: 'Vintage',
    imageUrl: PHOTO_ASSETS.windbreakerVintage,
    patch: { resetFirst: true, category: 'Vintage' },
    isActive: (s) => s.category === 'Vintage' && !s.searchTerm,
  },
  {
    id: 'streetwear',
    label: 'Streetwear',
    imageUrl: PHOTO_ASSETS.streetwearHoodie,
    imageClassName: 'object-left scale-110',
    patch: { resetFirst: true, category: 'Streetwear' },
    isActive: (s) => s.category === 'Streetwear' && !s.searchTerm,
  },
  {
    id: 'sportswear',
    label: 'Sportswear',
    imageUrl: PHOTO_ASSETS.retroJersey,
    patch: { resetFirst: true, category: 'Sportswear' },
    isActive: (s) => s.category === 'Sportswear' && !s.searchTerm,
  },
  {
    id: 'accessories',
    label: 'Accessories',
    imageUrl: PHOTO_ASSETS.accessoriesSet,
    patch: { resetFirst: true, category: 'Accessories' },
    isActive: (s) => s.category === 'Accessories' && !s.searchTerm,
  },
  {
    id: 'tops',
    label: 'Tops & Shirts',
    imageUrl: PHOTO_ASSETS.linenShirt,
    imageClassName: 'object-top scale-105',
    patch: { resetFirst: true, searchTerm: 'shirt' },
    isActive: (s) => s.searchTerm.toLowerCase() === 'shirt',
  },
  {
    id: 'trousers',
    label: 'Trousers & Cargos',
    imageUrl: PHOTO_ASSETS.cargoTrousers,
    patch: { resetFirst: true, searchTerm: 'trousers' },
    isActive: (s) => s.searchTerm.toLowerCase() === 'trousers',
  },
  {
    id: 'skirts',
    label: 'Skirts',
    imageUrl: PHOTO_ASSETS.floralMidi,
    imageClassName: 'object-bottom scale-110',
    patch: { resetFirst: true, searchTerm: 'skirt' },
    isActive: (s) => s.searchTerm.toLowerCase() === 'skirt',
  },
  {
    id: 'loafers',
    label: 'Loafers & Flats',
    imageUrl: PHOTO_ASSETS.suedeLoafers,
    patch: { resetFirst: true, category: 'Shoes', searchTerm: 'loafer' },
    isActive: (s) => s.searchTerm.toLowerCase() === 'loafer',
  },
  {
    id: 'totes',
    label: 'Totes & Packs',
    imageUrl: PHOTO_ASSETS.leatherBag,
    imageClassName: 'object-center scale-110',
    patch: { resetFirst: true, category: 'Bags', searchTerm: 'tote' },
    isActive: (s) => s.searchTerm.toLowerCase() === 'tote',
  },
  {
    id: 'caps',
    label: 'Caps & Hats',
    imageUrl: PHOTO_ASSETS.accessoriesSet,
    imageClassName: 'object-top scale-115',
    patch: { resetFirst: true, category: 'Accessories', searchTerm: 'cap' },
    isActive: (s) => s.searchTerm.toLowerCase() === 'cap',
  },
  {
    id: 'shorts',
    label: 'Shorts',
    imageUrl: PHOTO_ASSETS.cargoTrousers,
    imageClassName: 'object-center scale-110',
    patch: { resetFirst: true, searchTerm: 'shorts' },
    isActive: (s) => s.searchTerm.toLowerCase() === 'shorts',
  },
  {
    id: 'offers',
    label: 'Make an Offer',
    imageUrl: PHOTO_ASSETS.denimJacket,
    imageClassName: 'object-center scale-105',
    patch: { resetFirst: true, negotiableOnly: true },
    isActive: (s) => s.negotiableOnly,
  },
  {
    id: 'under-150',
    label: 'Under GH₵ 150',
    imageUrl: PHOTO_ASSETS.retroJersey,
    imageClassName: 'object-center scale-105',
    patch: { resetFirst: true, maxPrice: '150', sortBy: 'lowest' },
    isActive: (s) => s.maxPrice === '150',
  },
];

interface TopNavItem {
  id: string;
  label: string;
  patch: ShowcaseFilterPatch;
  isActive: (s: ShowcaseCurrentState) => boolean;
}

const TOP_NAV_ITEMS: TopNavItem[] = [
  {
    id: 'new-in',
    label: 'New In',
    patch: { resetFirst: true, sortBy: 'newest' },
    isActive: (s) =>
      s.category === 'All' &&
      s.gender === 'All' &&
      !s.searchTerm &&
      !s.negotiableOnly &&
      !s.maxPrice &&
      s.sortBy === 'newest',
  },
  {
    id: 'under-150',
    label: 'Deals Under GH₵ 150',
    patch: { resetFirst: true, maxPrice: '150', sortBy: 'lowest' },
    isActive: (s) => s.maxPrice === '150',
  },
  ...CATEGORIES.map((cat: Category) => ({
    id: `nav-${cat}`,
    label: cat,
    patch: { resetFirst: true, category: cat },
    isActive: (s: ShowcaseCurrentState) => s.category === cat && !s.searchTerm,
  })),
  {
    id: 'nav-offer',
    label: 'Make an Offer',
    patch: { resetFirst: true, negotiableOnly: true },
    isActive: (s) => s.negotiableOnly,
  },
];

interface CategoryShowcaseProps {
  currentState: ShowcaseCurrentState;
  categoryCounts: Record<string, number>;
  onApplyFilter: (patch: ShowcaseFilterPatch) => void;
}

export function CategoryShowcase({
  currentState,
  categoryCounts,
  onApplyFilter,
}: CategoryShowcaseProps) {
  const navScrollRef = useRef<HTMLDivElement>(null);
  const gridScrollRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  const scrollContainer = (el: HTMLDivElement | null, direction: -1 | 1, factor = 0.75) => {
    if (!el) return;
    const distance = Math.max(220, el.clientWidth * factor);
    el.scrollBy({ left: direction * distance, behavior: 'smooth' });
  };

  return (
    <section
      aria-label="Browse categories"
      className="bg-brand-surface text-brand-ink border-b border-brand-border"
    >
      {/* Top Horizontal Category Link Bar */}
      <div className="bg-brand-cream border-b border-brand-border">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-[44px] flex items-center gap-2">
          {/* Categories Dropdown Trigger */}
          <div ref={dropdownRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setDropdownOpen((o) => !o)}
              aria-expanded={dropdownOpen}
              aria-haspopup="menu"
              className="min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-brand-ink hover:text-brand-green hover:bg-brand-surface transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Categories</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-brand-muted transition-transform duration-150 ${
                  dropdownOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {dropdownOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full mt-1 w-64 rounded-xl bg-brand-surface border border-brand-border shadow-xl py-1.5 z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onApplyFilter({ resetFirst: true });
                    setDropdownOpen(false);
                  }}
                  className="w-full min-h-[44px] sm:min-h-0 px-3.5 py-2 text-left text-xs font-semibold text-brand-ink hover:bg-brand-cream flex items-center justify-between cursor-pointer"
                >
                  <span>All Thrift Finds</span>
                  <span className="text-brand-muted text-[11px] font-medium">Reset</span>
                </button>
                <div className="my-1 border-t border-brand-border" />
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onApplyFilter({ resetFirst: true, category: cat });
                      setDropdownOpen(false);
                    }}
                    className={`w-full min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                      currentState.category === cat
                        ? 'bg-brand-green-soft/60 text-brand-green font-semibold'
                        : 'text-brand-ink hover:bg-brand-cream'
                    }`}
                  >
                    <span>{cat}</span>
                    <span className="text-[11px] text-brand-muted tabular-nums">
                      {categoryCounts[cat] || 0}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <span className="h-3.5 w-px bg-brand-border shrink-0" aria-hidden="true" />

          {/* Scrollable Horizontal Category Links */}
          <div
            ref={navScrollRef}
            className="flex-1 flex items-center gap-3 sm:gap-5 overflow-x-auto no-scrollbar scroll-smooth"
          >
            {TOP_NAV_ITEMS.map((item) => {
              const active = item.isActive(currentState);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onApplyFilter(item.patch)}
                  className={`min-h-[44px] sm:min-h-0 py-2.5 text-xs whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-brand-green text-brand-green font-semibold'
                      : 'border-transparent text-brand-muted hover:text-brand-ink font-medium'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Right Bar Scroll Arrows */}
          <div className="hidden sm:flex items-center gap-0.5 shrink-0 pl-1">
            <button
              type="button"
              onClick={() => scrollContainer(navScrollRef.current, -1, 0.55)}
              aria-label="Scroll category bar left"
              className="p-1.5 rounded hover:bg-brand-stone text-brand-muted hover:text-brand-ink transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollContainer(navScrollRef.current, 1, 0.55)}
              aria-label="Scroll category bar right"
              className="p-1.5 rounded hover:bg-brand-stone text-brand-muted hover:text-brand-ink transition-colors cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 2-Row Circular Visual Category Showcase Carousel */}
      <div className="relative bg-brand-surface">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-6 relative">
          {/* Left Carousel Arrow */}
          <button
            type="button"
            onClick={() => scrollContainer(gridScrollRef.current, -1, 0.72)}
            aria-label="Previous categories"
            className="hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-brand-surface hover:border-brand-green text-brand-ink border border-brand-border shadow-sm absolute left-2 top-1/2 -translate-y-1/2 z-10 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {/* Right Carousel Arrow */}
          <button
            type="button"
            onClick={() => scrollContainer(gridScrollRef.current, 1, 0.72)}
            aria-label="Next categories"
            className="hidden sm:flex items-center justify-center w-10 h-10 rounded-full bg-brand-surface hover:border-brand-green text-brand-ink border border-brand-border shadow-sm absolute right-2 top-1/2 -translate-y-1/2 z-10 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {/* 2-Row Scrollable Circular Grid */}
          <div
            ref={gridScrollRef}
            className="grid grid-rows-2 grid-flow-col auto-cols-[calc((100%-2.25rem)/4)] sm:auto-cols-[calc((100%-5rem)/6)] lg:auto-cols-[calc((100%-7rem)/8)] gap-x-3 sm:gap-x-4 gap-y-4 sm:gap-y-5 overflow-x-auto no-scrollbar scroll-smooth sm:px-8"
          >
            {SHOWCASE_TILES.map((tile) => {
              const active = tile.isActive(currentState);
              const imgFailed = Boolean(failedImages[tile.id]);
              return (
                <button
                  key={tile.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onApplyFilter(tile.patch)}
                  className="group flex flex-col items-center text-center cursor-pointer rounded-xl p-1"
                >
                  <div
                    className={`w-16 h-16 sm:w-[76px] sm:h-[76px] rounded-full overflow-hidden bg-brand-stone transition-all duration-200 flex items-center justify-center ${
                      active
                        ? 'ring-2 ring-brand-green ring-offset-2 ring-offset-brand-surface scale-105'
                        : 'ring-1 ring-brand-border group-hover:ring-2 group-hover:ring-brand-green/60 group-hover:scale-105'
                    }`}
                  >
                    {!imgFailed ? (
                      <img
                        src={tile.imageUrl}
                        alt=""
                        loading="eager"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [tile.id]: true }))
                        }
                        className={`w-full h-full object-cover transition-transform duration-200 group-hover:scale-105 ${
                          tile.imageClassName || ''
                        }`}
                      />
                    ) : (
                      <span className="font-display font-bold text-sm text-brand-green">
                        {tile.label.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <span
                    className={`mt-2 text-[11px] sm:text-xs leading-tight line-clamp-2 max-w-[88px] transition-colors ${
                      active
                        ? 'text-brand-green font-semibold'
                        : 'text-brand-ink/90 group-hover:text-brand-green font-medium'
                    }`}
                  >
                    {tile.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
