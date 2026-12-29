import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  LayoutGrid,
  List,
  MapPin,
  MessageSquare,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CATEGORIES,
  GENDERS,
  GHANA_LOCATIONS,
  SIZES,
} from '../data/mockData';
import { useAccessibility } from '../context/AccessibilityContext';
import { useConsent } from '../context/ConsentContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useMarketplace } from '../context/MarketplaceContext';
import { useMessaging } from '../context/MessagingContext';
import {
  CLOTH_CONDITION_GRADES,
  CONDITION_GRADE_META,
  parseConditionGrade,
  resolveProductConditionGrade,
} from '../lib/conditionSystem';
import { formatCedi } from '../lib/format';
import {
  clearRecentSearches,
  FilterIntentSuggestion,
  getSearchSuggestions,
  loadRecentSearches,
  saveRecentSearch,
  scoreSearchMatch,
} from '../lib/recommendations';
import { Link, useRouter } from '../lib/router';
import { findClosestSwatch, GARMENT_SWATCHES, isLightSwatch } from '../lib/swatches';
import { ClothConditionGrade, GhanaLocation, Product } from '../types/marketplace';
import {
  CategoryShortcutGrid,
  ShowcaseFilterPatch,
} from './CategoryShowcase';
import { ConditionBadge } from './ConditionBadge';
import { ConditionDialBar } from './ConditionDialBar';
import {
  V0FeaturedCollectionBand,
  V0HeroSection,
  V0HowItWorksBand,
  V0SellBand,
} from './HomeStorefrontBands';
import { ProductCard } from './ProductCard';
import { ProductMedia } from './ProductMedia';
import { RecentlyViewedShelf } from './RecentlyViewedShelf';
import {
  CATEGORY_THEMES,
  CategoryIllustration,
  EmptyClosetIllustration,
  SearchEmptyIllustration,
} from './ThriftedIllustrations';

type SortOption = 'newest' | 'lowest' | 'highest' | 'popular';

const PAGE_SIZE = 16;

const QUICK_SEARCH_CHIPS: { label: string; patch: ShowcaseFilterPatch }[] = [
  { label: 'Vintage denim', patch: { resetFirst: true, category: 'Vintage' } },
  { label: 'Retro sneakers', patch: { resetFirst: true, searchTerm: 'sneakers' } },
  { label: 'Midi dresses', patch: { resetFirst: true, searchTerm: 'dress' } },
  { label: 'Oversized hoodies', patch: { resetFirst: true, searchTerm: 'hoodie' } },
  { label: 'Under GH₵ 150', patch: { resetFirst: true, maxPrice: '150', sortBy: 'lowest' } },
  { label: 'Open to offers', patch: { resetFirst: true, negotiableOnly: true } },
];

function parseConditionsFromQuery(raw: string | null): ClothConditionGrade[] {
  if (!raw) return [];
  const parsed = raw
    .split(',')
    .map((c) => parseConditionGrade(c))
    .filter((c): c is ClothConditionGrade => c !== null);
  return Array.from(new Set(parsed));
}

export function MarketplaceBrowser({ mode = 'home' }: { mode?: 'home' | 'shop' }) {
  const { preferences } = useAccessibility();
  const { hasConsentFor } = useConsent();
  const functionalConsent = hasConsentFor('functional');

  const {
    products,
    sellers,
    actionableBuyerOffersCount,
    pendingSellerOffersCount,
    catalogLoading,
    catalogError,
    catalogSource,
    refreshStorefrontCatalog,
    recentlyViewed,
    clearRecentlyViewed,
    getProductById,
    selectedLocation,
    setSelectedLocation,
  } = useMarketplace();
  const { unreadMessagesCount } = useMessaging();
  const totalOfferAlerts = actionableBuyerOffersCount + pendingSellerOffersCount;
  const { query, navigate, pathname } = useRouter();

  const [searchTerm, setSearchTerm] = useState(() => query.get('q') || '');
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    loadRecentSearches(functionalConsent)
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const [category, setCategory] = useState<string>(() => query.get('category') || 'All');
  const [selectedConditions, setSelectedConditions] = useState<ClothConditionGrade[]>(() =>
    parseConditionsFromQuery(query.get('condition'))
  );
  const [gender, setGender] = useState<string>(() => query.get('gender') || 'All');
  const [size, setSize] = useState<string>(() => query.get('size') || 'All');
  const [brand, setBrand] = useState<string>(() => query.get('brand') || 'All');
  const [location, setLocation] = useState<string>(
    () => query.get('location') || selectedLocation || 'All Ghana'
  );
  const [minPrice, setMinPrice] = useState<string>(() => query.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState<string>(() => query.get('maxPrice') || '');
  const [deliveryFilter, setDeliveryFilter] = useState<string>(() => query.get('delivery') || 'All');
  const [negotiableOnly, setNegotiableOnly] = useState<boolean>(
    () => query.get('negotiable') === '1'
  );
  const [sellerFilter, setSellerFilter] = useState<string>(() => query.get('seller') || 'All');
  const [selectedSwatchId, setSelectedSwatchId] = useState<string>(
    () => query.get('swatch') || 'All'
  );
  const [sortBy, setSortBy] = useState<SortOption>(
    () => (query.get('sort') as SortOption) || 'newest'
  );
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [filtersDrawerOpen, setFiltersDrawerOpen] = useState(false);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const filterPanelRef = useRef<HTMLDivElement>(null);
  const filterCloseRef = useRef<HTMLButtonElement>(null);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);

  useFocusTrap({
    isOpen: filtersDrawerOpen,
    containerRef: filterPanelRef,
    initialFocusRef: filterCloseRef,
    onClose: () => setFiltersDrawerOpen(false),
  });

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [searchOpen]);

  useEffect(() => {
    if (!functionalConsent) {
      setRecentSearches(clearRecentSearches());
    } else {
      setRecentSearches(loadRecentSearches(true));
    }
  }, [functionalConsent]);

  // Sync URL query params into state
  useEffect(() => {
    setSearchTerm(query.get('q') || '');
    setCategory(query.get('category') || 'All');
    setSelectedConditions(parseConditionsFromQuery(query.get('condition')));
    setGender(query.get('gender') || 'All');
    setSize(query.get('size') || 'All');
    setBrand(query.get('brand') || 'All');
    setLocation(query.get('location') || selectedLocation || 'All Ghana');
    setMinPrice(query.get('minPrice') || '');
    setMaxPrice(query.get('maxPrice') || '');
    setDeliveryFilter(query.get('delivery') || 'All');
    setNegotiableOnly(query.get('negotiable') === '1');
    setSellerFilter(query.get('seller') || 'All');
    setSelectedSwatchId(query.get('swatch') || 'All');
    setSortBy((query.get('sort') as SortOption) || 'newest');
  }, [query, selectedLocation]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [
    searchTerm,
    category,
    selectedConditions,
    gender,
    size,
    brand,
    location,
    minPrice,
    maxPrice,
    deliveryFilter,
    negotiableOnly,
    sellerFilter,
    selectedSwatchId,
    sortBy,
  ]);

  const activeProducts = useMemo(
    () => products.filter((p) => p.active !== false),
    [products]
  );

  const availableBrands = useMemo(() => {
    const set = new Set(activeProducts.map((p) => p.brand).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeProducts]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const cat of CATEGORIES) {
      map[cat] = activeProducts.filter((p) => p.category === cat).length;
    }
    return map;
  }, [activeProducts]);

  const conditionGradeCounts = useMemo(() => {
    const map: Record<ClothConditionGrade, number> = {
      Minted: 0,
      'Slight use': 0,
      Worn: 0,
      Thrift: 0,
    };
    for (const p of activeProducts) {
      const g = resolveProductConditionGrade(p);
      map[g] += 1;
    }
    return map;
  }, [activeProducts]);

  const under150Count = useMemo(
    () => activeProducts.filter((p) => p.price <= 150 && p.stock > 0).length,
    [activeProducts]
  );

  const negotiableCount = useMemo(
    () => activeProducts.filter((p) => p.negotiable && p.stock > 0).length,
    [activeProducts]
  );

  const newArrivals = useMemo(
    () =>
      [...activeProducts]
        .filter((p) => p.stock > 0)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 4),
    [activeProducts]
  );

  const inStockCount = useMemo(
    () => activeProducts.filter((p) => p.stock > 0).length,
    [activeProducts]
  );

  const toggleCondition = (grade: ClothConditionGrade) => {
    setSelectedConditions((prev) =>
      prev.includes(grade) ? prev.filter((c) => c !== grade) : [...prev, grade]
    );
  };

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim();
    const min = minPrice ? Number(minPrice) : null;
    const max = maxPrice ? Number(maxPrice) : null;

    const scored = activeProducts
      .map((p) => {
        if (category !== 'All' && p.category !== category) return null;
        if (
          selectedConditions.length > 0 &&
          !selectedConditions.includes(resolveProductConditionGrade(p))
        ) {
          return null;
        }
        if (gender !== 'All' && p.gender !== gender) return null;
        if (size !== 'All' && p.size !== size) return null;
        if (brand !== 'All' && p.brand !== brand) return null;
        if (location !== 'All Ghana' && p.location !== location) return null;
        if (sellerFilter !== 'All' && p.sellerId !== sellerFilter) return null;
        if (deliveryFilter !== 'All' && p.deliveryOption !== deliveryFilter) return null;
        if (
          selectedSwatchId !== 'All' &&
          findClosestSwatch(p.garmentArt.primaryColor).id !== selectedSwatchId
        ) {
          return null;
        }
        if (negotiableOnly && !p.negotiable) return null;
        if (min !== null && !Number.isNaN(min) && p.price < min) return null;
        if (max !== null && !Number.isNaN(max) && p.price > max) return null;

        const seller = sellers.find((s) => s.id === p.sellerId);
        const matchScore = q ? scoreSearchMatch(p, q, seller) : 0;
        if (q && matchScore <= 0) return null;

        return { product: p, matchScore };
      })
      .filter((entry): entry is { product: Product; matchScore: number } => entry !== null);

    return scored
      .sort((a, b) => {
        if (sortBy === 'lowest') return a.product.price - b.product.price;
        if (sortBy === 'highest') return b.product.price - a.product.price;
        if (sortBy === 'popular') return b.product.popularity - a.product.popularity;
        if (q && b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
        return new Date(b.product.createdAt).getTime() - new Date(a.product.createdAt).getTime();
      })
      .map((entry) => entry.product);
  }, [
    activeProducts,
    sellers,
    searchTerm,
    category,
    selectedConditions,
    gender,
    size,
    brand,
    location,
    sellerFilter,
    deliveryFilter,
    selectedSwatchId,
    negotiableOnly,
    minPrice,
    maxPrice,
    sortBy,
  ]);

  const searchSuggestions = useMemo(
    () => getSearchSuggestions(searchTerm, products, sellers, recentSearches),
    [searchTerm, products, sellers, recentSearches]
  );

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewed
        .map((id) => getProductById(id))
        .filter((p): p is Product => Boolean(p && p.active !== false))
        .slice(0, 6),
    [recentlyViewed, getProductById]
  );

  const visibleProducts = filteredProducts.slice(0, visibleCount);
  const remainingCount = Math.max(0, filteredProducts.length - visibleProducts.length);

  const scrollToResults = () => {
    const gridEl = document.getElementById('marketplace-results');
    const prefersReduced =
      preferences.reduceMotion ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    gridEl?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
  };

  const scrollToHowItWorks = () => {
    const el = document.getElementById('how-it-works');
    const prefersReduced =
      preferences.reduceMotion ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    el?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim().length >= 2) {
      setRecentSearches(saveRecentSearch(searchTerm, functionalConsent));
    }
    setSearchOpen(false);
    scrollToResults();
  };

  const handleApplySuggestion = (intent: FilterIntentSuggestion) => {
    if (intent.type === 'query') {
      setSearchTerm(intent.query);
      setRecentSearches(saveRecentSearch(intent.query, functionalConsent));
    } else if (intent.type === 'category') {
      setCategory(intent.category);
      setSearchTerm('');
    } else if (intent.type === 'brand') {
      setBrand(intent.brand);
      setSearchTerm('');
    } else if (intent.type === 'location') {
      setLocation(intent.location);
      setSelectedLocation(intent.location);
      setSearchTerm('');
    } else if (intent.type === 'swatch') {
      setSelectedSwatchId(intent.swatch.id);
      setSearchTerm('');
    }
    setSearchOpen(false);
    scrollToResults();
  };

  const handleResetAll = () => {
    setSearchTerm('');
    setCategory('All');
    setSelectedConditions([]);
    setGender('All');
    setSize('All');
    setBrand('All');
    setLocation('All Ghana');
    setSelectedLocation('All Ghana');
    setMinPrice('');
    setMaxPrice('');
    setDeliveryFilter('All');
    setNegotiableOnly(false);
    setSellerFilter('All');
    setSelectedSwatchId('All');
    setSortBy('newest');
    navigate(pathname === '/shop' ? '/shop' : '/');
  };

  const handleApplyShowcaseFilter = (patch: ShowcaseFilterPatch) => {
    if (patch.resetFirst) {
      setSearchTerm('');
      setCategory('All');
      setSelectedConditions([]);
      setGender('All');
      setSize('All');
      setBrand('All');
      setMinPrice('');
      setMaxPrice('');
      setDeliveryFilter('All');
      setNegotiableOnly(false);
      setSellerFilter('All');
      setSelectedSwatchId('All');
      setSortBy('newest');
    }
    if (patch.category !== undefined) setCategory(patch.category);
    if (patch.gender !== undefined) setGender(patch.gender);
    if (patch.searchTerm !== undefined) setSearchTerm(patch.searchTerm);
    if (patch.negotiableOnly !== undefined) setNegotiableOnly(patch.negotiableOnly);
    if (patch.maxPrice !== undefined) setMaxPrice(patch.maxPrice);
    if (patch.sortBy !== undefined) setSortBy(patch.sortBy);
    scrollToResults();
  };

  // Active removable filter items
  const activeFilterChips: { key: string; label: string; onRemove: () => void }[] = [];
  if (searchTerm.trim()) {
    activeFilterChips.push({
      key: 'q',
      label: `"${searchTerm.trim()}"`,
      onRemove: () => setSearchTerm(''),
    });
  }
  if (category !== 'All') {
    activeFilterChips.push({
      key: 'category',
      label: category,
      onRemove: () => setCategory('All'),
    });
  }
  selectedConditions.forEach((grade) => {
    activeFilterChips.push({
      key: `cond-${grade}`,
      label: `Grade: ${grade}`,
      onRemove: () => toggleCondition(grade),
    });
  });
  if (gender !== 'All') {
    activeFilterChips.push({
      key: 'gender',
      label: gender,
      onRemove: () => setGender('All'),
    });
  }
  if (size !== 'All') {
    activeFilterChips.push({
      key: 'size',
      label: `Size ${size}`,
      onRemove: () => setSize('All'),
    });
  }
  if (brand !== 'All') {
    activeFilterChips.push({
      key: 'brand',
      label: brand,
      onRemove: () => setBrand('All'),
    });
  }
  if (location !== 'All Ghana') {
    activeFilterChips.push({
      key: 'loc',
      label: location,
      onRemove: () => {
        setLocation('All Ghana');
        setSelectedLocation('All Ghana');
      },
    });
  }
  if (minPrice || maxPrice) {
    activeFilterChips.push({
      key: 'price',
      label: `GH₵ ${minPrice || '0'}–${maxPrice || 'Any'}`,
      onRemove: () => {
        setMinPrice('');
        setMaxPrice('');
      },
    });
  }
  if (deliveryFilter !== 'All') {
    activeFilterChips.push({
      key: 'delivery',
      label: deliveryFilter,
      onRemove: () => setDeliveryFilter('All'),
    });
  }
  if (negotiableOnly) {
    activeFilterChips.push({
      key: 'neg',
      label: 'Open to offers',
      onRemove: () => setNegotiableOnly(false),
    });
  }
  if (sellerFilter !== 'All') {
    const s = sellers.find((x) => x.id === sellerFilter);
    activeFilterChips.push({
      key: 'seller',
      label: s?.shopName || sellerFilter,
      onRemove: () => setSellerFilter('All'),
    });
  }
  if (selectedSwatchId !== 'All') {
    const sw = GARMENT_SWATCHES.find((x) => x.id === selectedSwatchId);
    activeFilterChips.push({
      key: 'swatch',
      label: sw ? `Colour: ${sw.name}` : selectedSwatchId,
      onRemove: () => setSelectedSwatchId('All'),
    });
  }

  const isUnfilteredHome = mode === 'home' && activeFilterChips.length === 0;
  const headingText =
    selectedConditions.length === 1 && category === 'All' && !searchTerm.trim()
      ? `${selectedConditions[0]} rack`
      : category !== 'All'
        ? category
        : gender !== 'All'
          ? `${gender}'s pre-loved finds`
          : searchTerm.trim()
            ? `Results for "${searchTerm.trim()}"`
            : maxPrice === '150'
              ? 'Thrift rack under GH₵ 150'
              : negotiableOnly
                ? 'Open to offers'
                : mode === 'shop'
                  ? 'All listings'
                  : 'Curated finds';

  return (
    <div className="min-h-screen overflow-x-clip">
      {mode === 'home' ? (
        <>
          <V0HeroSection
            products={activeProducts}
            inStockCount={inStockCount}
            location={location}
            onShopArrivals={scrollToResults}
            onJumpHowItWorks={scrollToHowItWorks}
          />

          <CategoryShortcutGrid
            currentCategory={category}
            categoryCounts={categoryCounts}
            totalCount={activeProducts.length}
            onApplyFilter={handleApplyShowcaseFilter}
          />

          {/* Contextual Live Alerts (only when user has unread messages or pending offers) */}
          {(unreadMessagesCount > 0 || totalOfferAlerts > 0) && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
              <div className="rounded-lg bg-brand-surface border-2 border-brand-border-strong px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs sm:text-sm shadow-[var(--th-shadow-sm)]">
                <div className="flex items-center gap-4 flex-wrap">
                  {unreadMessagesCount > 0 && (
                    <Link
                      to="/messages"
                      className="inline-flex items-center gap-1.5 font-bold text-brand-green hover:underline"
                    >
                      <MessageSquare className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {unreadMessagesCount} unread {unreadMessagesCount === 1 ? 'message' : 'messages'}
                      </span>
                    </Link>
                  )}
                  {totalOfferAlerts > 0 && (
                    <Link
                      to="/offers"
                      className="inline-flex items-center gap-1.5 font-bold text-brand-ink hover:text-brand-green hover:underline"
                    >
                      <span>
                        {totalOfferAlerts} {totalOfferAlerts === 1 ? 'offer' : 'offers'} awaiting response
                      </span>
                    </Link>
                  )}
                </div>
                <Link
                  to={unreadMessagesCount > 0 ? '/messages' : '/offers'}
                  className="font-extrabold text-brand-green hover:underline"
                >
                  Review →
                </Link>
              </div>
            </div>
          )}

          {/* New Arrivals / Filterable Editorial Grid (v0 layout) */}
          <section
            id="marketplace-results"
            aria-labelledby="home-arrivals-heading"
            className="mx-auto max-w-7xl scroll-mt-[7.5rem] px-4 pt-10 sm:px-6 sm:pt-12"
          >
            <div role="status" aria-live="polite" className="sr-only">
              Showing {filteredProducts.length}{' '}
              {filteredProducts.length === 1 ? 'listing' : 'listings'}
              {category !== 'All' ? ` in ${category}` : ''}
              {location !== 'All Ghana' ? ` in ${location}` : ''}.
            </div>

            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <div>
                <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-brand-green">
                  <span
                    className="inline-block w-2 h-2 rounded-full bg-brand-green"
                    aria-hidden="true"
                  />
                  Just landed
                </p>
                <h2
                  id="home-arrivals-heading"
                  className="mt-1.5 font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.025em] text-brand-ink"
                >
                  {activeFilterChips.length > 0 ? headingText : 'New arrivals'}
                </h2>
                <p className="mt-1.5 max-w-md text-[15px] font-medium text-brand-muted">
                  Graded Minted, Slight use, Worn, and Thrift with real stock counts and GH₵ pricing.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  ref={filterTriggerRef}
                  type="button"
                  onClick={() => setFiltersDrawerOpen(true)}
                  aria-expanded={filtersDrawerOpen}
                  aria-controls="marketplace-filters-drawer"
                  className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-lg border-2 text-sm font-bold cursor-pointer transition-colors ${
                    activeFilterChips.length > 0
                      ? 'border-brand-border-strong bg-brand-mustard text-brand-mustard-fg'
                      : 'border-brand-border-strong bg-brand-surface text-brand-ink hover:bg-brand-mustard/65'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                  <span>Filters</span>
                  {activeFilterChips.length > 0 && (
                    <span className="tabular-nums font-mono text-xs">({activeFilterChips.length})</span>
                  )}
                </button>

                <div className="relative">
                  <label htmlFor="home-sort-select" className="sr-only">
                    Sort listings
                  </label>
                  <select
                    id="home-sort-select"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="h-11 min-w-[10.75rem] appearance-none rounded-lg border-2 border-brand-border-strong bg-brand-surface pl-3.5 pr-9 text-sm font-bold text-brand-ink cursor-pointer"
                  >
                    <option value="newest">Newest first</option>
                    <option value="lowest">Price: low to high</option>
                    <option value="highest">Price: high to low</option>
                    <option value="popular">Most saved</option>
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-3 top-1/2 w-4 h-4 -translate-y-1/2 text-brand-ink"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>

            {/* Condition Pill Row + Live Count */}
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Filter by condition"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-muted">
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                  Condition
                </span>
                <button
                  type="button"
                  aria-pressed={selectedConditions.length === 0}
                  onClick={() => setSelectedConditions([])}
                  className={`inline-flex h-9 items-center rounded-full border-2 border-brand-border-strong px-3.5 text-sm font-bold transition-colors cursor-pointer ${
                    selectedConditions.length === 0
                      ? 'bg-brand-inverse text-brand-inverse-fg'
                      : 'bg-brand-surface text-brand-ink hover:bg-brand-mustard/65'
                  }`}
                >
                  Any condition
                </button>
                {CLOTH_CONDITION_GRADES.map((grade) => {
                  const active =
                    selectedConditions.length === 1 && selectedConditions[0] === grade;
                  return (
                    <button
                      key={`home-cond-${grade}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setSelectedConditions(active ? [] : [grade])
                      }
                      className={`inline-flex h-9 items-center rounded-full border-2 border-brand-border-strong px-3.5 text-sm font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-brand-inverse text-brand-inverse-fg'
                          : 'bg-brand-surface text-brand-ink hover:bg-brand-mustard/65'
                      }`}
                    >
                      {grade}
                    </button>
                  );
                })}
              </div>

              <p
                aria-live="polite"
                className="ml-auto text-sm font-bold text-brand-muted tabular-nums"
              >
                Showing {visibleProducts.length} of {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'item' : 'items'}
              </p>
            </div>

            {/* Active Mustard Filter Chips */}
            {activeFilterChips.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-[0.1em] text-brand-muted">
                  Filters
                </span>
                {activeFilterChips.map((chip) => (
                  <span
                    key={`home-chip-${chip.key}`}
                    className="inline-flex items-center gap-1 rounded-full border-2 border-brand-border-strong bg-brand-mustard py-0.5 pl-3 pr-1 text-sm font-bold text-brand-mustard-fg"
                  >
                    {chip.label}
                    <button
                      type="button"
                      onClick={chip.onRemove}
                      aria-label={`Remove filter: ${chip.label}`}
                      className="grid w-6 h-6 place-items-center rounded-full transition-colors hover:bg-brand-inverse hover:text-brand-inverse-fg cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="ml-1 text-sm font-extrabold text-brand-ink underline decoration-2 underline-offset-4 hover:decoration-brand-mustard hover:decoration-[3px] cursor-pointer"
                >
                  Clear all
                </button>
              </div>
            )}

            {/* Grid / States */}
            <div className="mt-6">
              {catalogLoading && products.length === 0 ? (
                <div
                  aria-label="Loading products"
                  className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4"
                >
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div key={`hskel-${idx}`} className="space-y-2.5 animate-pulse">
                      <div className="aspect-[4/5] rounded-lg border-2 border-brand-border bg-brand-stone" />
                      <div className="h-3 w-24 rounded bg-brand-stone" />
                      <div className="h-4 w-4/5 rounded bg-brand-stone" />
                      <div className="h-5 w-20 rounded bg-brand-stone" />
                    </div>
                  ))}
                </div>
              ) : catalogError && products.length === 0 ? (
                <div
                  role="alert"
                  className="rounded-xl border-2 border-brand-border-strong bg-brand-surface p-10 text-center space-y-3 shadow-[var(--th-shadow-sm)]"
                >
                  <p className="font-display font-extrabold text-xl text-brand-ink">
                    We couldn’t load the rack right now
                  </p>
                  <p className="text-sm text-brand-muted max-w-md mx-auto">{catalogError}</p>
                  <button
                    type="button"
                    onClick={() => void refreshStorefrontCatalog()}
                    className="ui-btn-primary"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Try again
                  </button>
                </div>
              ) : catalogSource === 'supabase' && products.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-brand-border-strong/40 bg-brand-surface-alt p-10 text-center space-y-3">
                  <EmptyClosetIllustration className="w-28 h-24 mx-auto" />
                  <p className="font-display font-extrabold text-xl text-brand-ink">
                    No listings published yet
                  </p>
                  <p className="text-sm text-brand-muted max-w-md mx-auto leading-relaxed">
                    Graded vintage and second-hand pieces will appear here as soon as our store publishes new drops.
                  </p>
                  <div className="pt-1">
                    <Link to="/messages" className="ui-btn-accent">
                      Message our store
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-brand-border-strong/40 bg-brand-surface-alt px-6 py-12 text-center space-y-3">
                  <SearchEmptyIllustration className="w-22 h-22 mx-auto" />
                  <h3 className="font-display text-xl sm:text-2xl font-extrabold text-brand-ink">
                    No pieces match that yet
                  </h3>
                  <p className="mx-auto max-w-md text-[15px] font-medium leading-relaxed text-brand-muted">
                    Try another condition grade, widen your price range, switch location to All Ghana, or clear filters.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="ui-btn-accent mt-2"
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4">
                    {visibleProducts.map((product, index) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        layout="grid"
                        priority={index < 2}
                      />
                    ))}
                  </div>

                  {remainingCount > 0 && (
                    <div className="mt-9 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                        className="ui-btn-secondary !h-12 !px-6 !text-[15px] hover:!bg-brand-mustard/65 tabular-nums"
                      >
                        Show {Math.min(remainingCount, PAGE_SIZE)} more ({remainingCount} remaining)
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          <V0FeaturedCollectionBand
            products={activeProducts}
            onShopDrop={(dropCat) => {
              if (dropCat === 'All') {
                handleApplyShowcaseFilter({ resetFirst: true });
              } else {
                handleApplyShowcaseFilter({ resetFirst: true, category: dropCat });
              }
            }}
          />

          <V0HowItWorksBand />

          <V0SellBand />

          {recentlyViewedProducts.length > 0 && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
              <RecentlyViewedShelf
                items={recentlyViewedProducts}
                onClear={clearRecentlyViewed}
              />
            </div>
          )}
        </>
      ) : (
        <>
      {/* 1. Focused Shop Catalog Search Bar */}
      <section className="bg-brand-surface border-b-2 border-brand-border-strong">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-brand-ink tracking-[-0.025em]">
                  Browse Marketplace
                </h1>
                <p className="text-xs sm:text-sm text-brand-muted mt-0.5">
                  Explore {inStockCount} available pre-loved and vintage pieces across{' '}
                  <strong className="text-brand-ink">
                    {location === 'All Ghana' ? 'Ghana' : location}
                  </strong>
                  .
                </p>
              </div>
              <div className="hidden sm:flex items-center gap-1.5 flex-wrap">
                {QUICK_SEARCH_CHIPS.slice(0, 4).map((chip) => (
                  <button
                    key={`shop-${chip.label}`}
                    type="button"
                    onClick={() => handleApplyShowcaseFilter(chip.patch)}
                    className="px-2.5 py-1 rounded-full bg-brand-surface hover:bg-brand-mustard hover:text-brand-mustard-fg border-2 border-brand-border-strong text-xs font-bold text-brand-ink transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div ref={searchBoxRef} className="relative max-w-3xl">
              <form
                onSubmit={handleSearchSubmit}
                className="flex flex-row items-center h-11 rounded-lg bg-brand-cream border-2 border-brand-border-strong shadow-[var(--th-shadow-gold)] p-1"
              >
                <div className="relative w-32 sm:w-44 shrink-0">
                  <MapPin
                    className="w-3.5 h-3.5 text-brand-green absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <select
                    value={location}
                    onChange={(e) => {
                      const next = e.target.value as GhanaLocation | 'All Ghana';
                      setLocation(next);
                      setSelectedLocation(next);
                    }}
                    aria-label="Filter by location"
                    className="w-full h-9 pl-7 pr-6 rounded-md bg-brand-surface text-brand-ink text-xs sm:text-sm font-bold border border-brand-border cursor-pointer appearance-none truncate"
                  >
                    <option value="All Ghana">All Ghana</option>
                    {GHANA_LOCATIONS.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="w-3.5 h-3.5 text-brand-muted absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                </div>
                <div className="relative flex-1 min-w-0 ml-1.5">
                  <Search
                    className="w-4 h-4 text-brand-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="shop-search-input"
                    type="search"
                    value={searchTerm}
                    onFocus={() => setSearchOpen(true)}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setSearchOpen(true);
                    }}
                    placeholder="Search garments, labels, sizes..."
                    aria-label="Search marketplace listings"
                    className="w-full h-9 pl-8 pr-2 bg-transparent text-brand-ink placeholder:text-brand-muted text-sm font-medium"
                  />
                </div>
                <button
                  type="submit"
                  className="ui-btn-primary !min-h-[36px] !px-4 !py-0 !text-xs sm:!text-sm shrink-0"
                >
                  Search
                </button>
              </form>
            </div>
          </div>
        </section>


      {/* 2. Main 2-Column Marketplace Workspace */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-6 lg:py-8">
        <div className="flex items-start gap-7">
          {/* Sticky Desktop Left Rail: Categories + Filters */}
          <aside className="hidden lg:block w-68 shrink-0 sticky top-20 self-start space-y-5">
            {/* Categories Panel */}
            <div className="bg-brand-surface border-[1.5px] border-brand-border rounded-xl p-3">
              <div className="px-2 pb-2.5 mb-1.5 border-b border-brand-border flex items-center justify-between">
                <h2 className="font-sans font-bold text-sm text-brand-ink">Categories</h2>
                <span className="text-xs font-mono text-brand-muted tabular-nums">
                  {activeProducts.length}
                </span>
              </div>

              <ul className="space-y-0.5">
                <li>
                  <button
                    type="button"
                    aria-pressed={category === 'All' && !maxPrice && !negotiableOnly}
                    onClick={() => handleApplyShowcaseFilter({ resetFirst: true })}
                    className={`group w-full px-2 py-2 rounded-lg border-[1.5px] flex items-center gap-2.5 text-left transition-[border-color,background-color,color] duration-150 cursor-pointer ${
                      category === 'All' && !maxPrice && !negotiableOnly
                        ? `${CATEGORY_THEMES.All.tileBg} ${CATEGORY_THEMES.All.accentText} border-brand-border-strong font-bold`
                        : 'border-transparent text-brand-ink hover:bg-brand-surface-alt font-medium'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${CATEGORY_THEMES.All.tileBg}`}
                    >
                      <CategoryIllustration category="All" className="w-7 h-7" />
                    </span>
                    <span className="flex-1 min-w-0 text-[13px] truncate">All pieces</span>
                    <span className="text-[11px] font-mono text-brand-muted tabular-nums shrink-0">
                      {activeProducts.length}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-brand-muted/70 shrink-0" aria-hidden="true" />
                  </button>
                </li>

                {CATEGORIES.map((cat) => {
                  const active = category === cat;
                  const count = categoryCounts[cat] ?? 0;
                  const theme = CATEGORY_THEMES[cat];
                  return (
                    <li key={cat}>
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleApplyShowcaseFilter({ resetFirst: true, category: cat })}
                        className={`group w-full px-2 py-2 rounded-lg border-[1.5px] flex items-center gap-2.5 text-left transition-[border-color,background-color,color] duration-150 cursor-pointer ${
                          active
                            ? `${theme.tileBg} ${theme.accentText} border-brand-border-strong font-bold`
                            : 'border-transparent text-brand-ink hover:bg-brand-surface-alt font-medium'
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${theme.tileBg} ${theme.tileHover}`}
                        >
                          <CategoryIllustration category={cat} className="w-7 h-7" />
                        </span>
                        <span className="flex-1 min-w-0 text-[13px] truncate">{cat}</span>
                        <span className="text-[11px] font-mono text-brand-muted tabular-nums shrink-0">
                          {count}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-brand-muted/70 shrink-0" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-2 pt-2 border-t border-brand-border space-y-1">
                <button
                  type="button"
                  aria-pressed={maxPrice === '150'}
                  onClick={() =>
                    handleApplyShowcaseFilter({ resetFirst: true, maxPrice: '150', sortBy: 'lowest' })
                  }
                  className={`group w-full px-2 py-2 rounded-lg border-[1.5px] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    maxPrice === '150'
                      ? 'bg-brand-mustard text-brand-mustard-fg border-brand-border-strong font-bold'
                      : 'border-transparent text-brand-ink hover:bg-[var(--th-status-warning-bg)] font-medium'
                  }`}
                >
                  <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-[var(--th-status-warning-bg)]">
                    <CategoryIllustration category="Deals" className="w-6 h-6" />
                  </span>
                  <span className="flex-1 min-w-0 text-[13px] truncate">Under GH₵ 150</span>
                  <span className="text-[11px] font-mono tabular-nums shrink-0 opacity-80">
                    {under150Count}
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={negotiableOnly}
                  onClick={() =>
                    handleApplyShowcaseFilter({ resetFirst: true, negotiableOnly: true })
                  }
                  className={`group w-full px-2 py-2 rounded-lg border-[1.5px] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    negotiableOnly
                      ? 'bg-brand-green-soft text-brand-primary-soft-ink border-brand-border-strong font-bold'
                      : 'border-transparent text-brand-ink hover:bg-brand-surface-alt font-medium'
                  }`}
                >
                  <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-brand-surface-alt">
                    <CategoryIllustration category="Offers" className="w-6 h-6" />
                  </span>
                  <span className="flex-1 min-w-0 text-[13px] truncate">Open to offers</span>
                  <span className="text-[11px] font-mono tabular-nums shrink-0 opacity-80">
                    {negotiableCount}
                  </span>
                </button>
              </div>
            </div>

            {/* Filters Panel */}
            <div className="bg-brand-surface border-[1.5px] border-brand-border rounded-xl p-4 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-sans font-semibold text-sm text-brand-ink">
                  Filters
                </h2>
                {activeFilterChips.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="text-xs font-semibold text-brand-terracotta hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>

              {/* 4-tier Cloth Condition checkboxes */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-brand-muted">
                  Cloth condition
                </span>
                <div className="space-y-1">
                  {CLOTH_CONDITION_GRADES.map((grade) => {
                    const meta = CONDITION_GRADE_META[grade];
                    const checked = selectedConditions.includes(grade);
                    const count = conditionGradeCounts[grade];
                    return (
                      <label
                        key={`rail-cond-${grade}`}
                        className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                          checked
                            ? `${meta.borderActiveClass} ${meta.surfaceTintClass}`
                            : 'border-transparent hover:bg-brand-cream'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCondition(grade)}
                            className="accent-brand-green w-3.5 h-3.5 rounded shrink-0"
                          />
                          <ConditionBadge grade={grade} size="xs" />
                        </span>
                        <span className="text-[11px] font-mono text-brand-muted tabular-nums shrink-0">
                          {count}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Price range */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-brand-muted">
                  Price (GH₵)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="0"
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    placeholder="Min"
                    aria-label="Sidebar minimum price in GH₵"
                    className="w-full h-9 rounded-lg border-[1.5px] border-brand-border bg-brand-cream px-2.5 text-xs text-brand-ink tabular-nums focus:border-brand-focus-ring"
                  />
                  <input
                    type="number"
                    min="0"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    placeholder="Max"
                    aria-label="Sidebar maximum price in GH₵"
                    className="w-full h-9 rounded-lg border-[1.5px] border-brand-border bg-brand-cream px-2.5 text-xs text-brand-ink tabular-nums focus:border-brand-focus-ring"
                  />
                </div>
              </div>

              {/* Department */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-brand-muted">
                  Department
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['All', ...GENDERS] as const).map((g) => (
                    <button
                      key={`rail-gender-${g}`}
                      type="button"
                      aria-pressed={gender === g}
                      onClick={() => setGender(g)}
                      className={`h-8 px-2 rounded-lg border-[1.5px] text-xs font-semibold transition-colors cursor-pointer ${
                        gender === g
                          ? 'bg-brand-green text-brand-primary-fg border-brand-border-strong'
                          : 'bg-brand-cream border-brand-border text-brand-ink hover:bg-brand-surface-alt'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {/* Collapsible More Filters */}
              <div className="pt-2 border-t border-brand-border">
                <button
                  type="button"
                  onClick={() => setMoreFiltersOpen((o) => !o)}
                  aria-expanded={moreFiltersOpen}
                  className="w-full py-1.5 flex items-center justify-between text-xs font-bold text-brand-green hover:underline cursor-pointer"
                >
                  <span>{moreFiltersOpen ? 'Fewer filters' : 'Size, label, colour & delivery'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${moreFiltersOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {moreFiltersOpen && (
                  <div className="pt-3 space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={size}
                        onChange={(e) => setSize(e.target.value)}
                        aria-label="Filter by size"
                        className="h-9 rounded-lg border border-brand-border bg-brand-cream px-2 text-xs text-brand-ink"
                      >
                        <option value="All">All sizes</option>
                        {SIZES.map((s) => (
                          <option key={s} value={s}>
                            Size {s}
                          </option>
                        ))}
                      </select>

                      <select
                        value={brand}
                        onChange={(e) => setBrand(e.target.value)}
                        aria-label="Filter by brand"
                        className="h-9 rounded-lg border border-brand-border bg-brand-cream px-2 text-xs text-brand-ink"
                      >
                        <option value="All">All labels</option>
                        {availableBrands.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>

                    <select
                      value={deliveryFilter}
                      onChange={(e) => setDeliveryFilter(e.target.value)}
                      aria-label="Filter by delivery option"
                      className="w-full h-9 rounded-lg border border-brand-border bg-brand-cream px-2.5 text-xs text-brand-ink"
                    >
                      <option value="All">Any delivery option</option>
                      <option value="Pickup & Rider Delivery">Pickup &amp; Rider Delivery</option>
                      <option value="Pickup only">Pickup only</option>
                      <option value="Rider Delivery">Rider Delivery</option>
                    </select>

                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-mono text-brand-muted">Colour</span>
                      <div className="grid grid-cols-6 gap-1.5">
                        {GARMENT_SWATCHES.map((swatch) => {
                          const active = selectedSwatchId === swatch.id;
                          const light = isLightSwatch(swatch.hex);
                          return (
                            <button
                              key={`rail-sw-${swatch.id}`}
                              type="button"
                              onClick={() => setSelectedSwatchId(active ? 'All' : swatch.id)}
                              title={swatch.name}
                              aria-label={`Filter by colour ${swatch.name}`}
                              aria-pressed={active}
                              className={`h-7 w-full rounded border flex items-center justify-center cursor-pointer transition-transform ${
                                active
                                  ? 'ring-2 ring-brand-green ring-offset-1 ring-offset-brand-surface scale-105'
                                  : 'border-black/15 hover:scale-105'
                              }`}
                              style={{ backgroundColor: swatch.hex }}
                            >
                              {active && (
                                <Check
                                  className={`w-3.5 h-3.5 ${light ? 'text-[#231C16]' : 'text-white'}`}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-semibold text-brand-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={negotiableOnly}
                        onChange={(e) => setNegotiableOnly(e.target.checked)}
                        className="accent-brand-green w-3.5 h-3.5"
                      />
                      <span>Open to offers only</span>
                    </label>
                  </div>
                )}
              </div>
            </div>
          </aside>

          {/* Right Main Marketplace Workspace */}
          <div className="flex-1 min-w-0 flex flex-col gap-4 sm:gap-5">
            {/* Mobile Horizontal Category Strip */}
            <div className="lg:hidden">
              <CategoryShortcutGrid
                currentCategory={category}
                categoryCounts={categoryCounts}
                totalCount={activeProducts.length}
                onApplyFilter={handleApplyShowcaseFilter}
              />
            </div>

            {/* Mobile Quick Filter Row (replaces loud promo cards) */}
            <div className="flex lg:hidden items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                aria-pressed={maxPrice === '150'}
                onClick={() =>
                  handleApplyShowcaseFilter(
                    maxPrice === '150'
                      ? { resetFirst: true }
                      : { resetFirst: true, maxPrice: '150', sortBy: 'lowest' }
                  )
                }
                className={`min-h-[40px] px-3 py-1.5 rounded-lg border-[1.5px] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  maxPrice === '150'
                    ? 'border-brand-border-strong bg-brand-mustard text-brand-mustard-fg'
                    : 'border-brand-border bg-brand-surface text-brand-ink'
                }`}
              >
                Under GH₵ 150
              </button>
              <button
                type="button"
                aria-pressed={negotiableOnly}
                onClick={() =>
                  handleApplyShowcaseFilter(
                    negotiableOnly
                      ? { resetFirst: true }
                      : { resetFirst: true, negotiableOnly: true }
                  )
                }
                className={`min-h-[40px] px-3 py-1.5 rounded-lg border-[1.5px] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  negotiableOnly
                    ? 'border-brand-border-strong bg-brand-green-soft text-brand-primary-soft-ink'
                    : 'border-brand-border bg-brand-surface text-brand-ink'
                }`}
              >
                Open to offers
              </button>
            </div>

            {/* Contextual Unread Messages / Active Offers Bar (only shown when user has live alerts) */}
            {(unreadMessagesCount > 0 || totalOfferAlerts > 0) && (
              <div className="rounded-xl bg-brand-surface border border-brand-border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <div className="flex items-center gap-3 flex-wrap">
                  {unreadMessagesCount > 0 && (
                    <Link
                      to="/messages"
                      className="inline-flex items-center gap-1.5 font-semibold text-brand-green hover:underline"
                    >
                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {unreadMessagesCount} unread {unreadMessagesCount === 1 ? 'message' : 'messages'}
                      </span>
                    </Link>
                  )}
                  {totalOfferAlerts > 0 && (
                    <Link
                      to="/offers"
                      className="inline-flex items-center gap-1.5 font-semibold text-brand-ink hover:text-brand-green hover:underline"
                    >
                      <span>
                        {totalOfferAlerts} {totalOfferAlerts === 1 ? 'offer' : 'offers'} awaiting response
                      </span>
                    </Link>
                  )}
                </div>
                <Link
                  to={unreadMessagesCount > 0 ? '/messages' : '/offers'}
                  className="font-semibold text-brand-green hover:underline"
                >
                  Review →
                </Link>
              </div>
            )}

            {/* Fresh Arrivals (shown only when catalog is large enough to avoid duplicating main grid) */}
            {isUnfilteredHome && activeProducts.length > 8 && newArrivals.length >= 2 && (
              <section aria-label="Fresh arrivals" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-lg sm:text-xl text-brand-ink tracking-tight">
                    Fresh arrivals
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('newest');
                      scrollToResults();
                    }}
                    className="text-xs sm:text-[13px] font-semibold text-brand-green hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    See all
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
                  {newArrivals.slice(0, 4).map((product) => (
                    <ProductCard key={`fresh-${product.id}`} product={product} layout="grid" />
                  ))}
                </div>
              </section>
            )}

            {/* Interactive Cloth Condition Dial Selector */}
            <section aria-label="Shop by cloth condition">
              <ConditionDialBar
                selectedConditions={selectedConditions}
                conditionCounts={conditionGradeCounts}
                totalCount={activeProducts.length}
                onChangeConditions={setSelectedConditions}
              />
            </section>

            {/* Main Product Catalog Grid */}
            <section id="marketplace-results" className="space-y-3 sm:space-y-4">
              <div role="status" aria-live="polite" className="sr-only">
                Showing {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'listing' : 'listings'}
                {category !== 'All' ? ` in ${category}` : ''}
                {location !== 'All Ghana' ? ` in ${location}` : ''}.
              </div>

              {/* Toolbar */}
              <div className="pt-1 pb-3 border-b border-brand-border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center justify-between gap-2.5 min-w-0">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <h2 className="font-display font-bold text-lg sm:text-xl text-brand-ink truncate">
                      {headingText}
                    </h2>
                    <span className="text-xs font-mono text-brand-muted tabular-nums shrink-0">
                      {filteredProducts.length} {filteredProducts.length === 1 ? 'piece' : 'pieces'}
                      {location !== 'All Ghana' ? ` · ${location}` : ''}
                    </span>
                  </div>

                  {/* Mobile single-tap Grid/List toggle */}
                  <button
                    type="button"
                    onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
                    aria-label={viewMode === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
                    className="sm:hidden w-9 h-9 rounded-lg border border-brand-border bg-brand-surface text-brand-ink inline-flex items-center justify-center shrink-0 cursor-pointer hover:border-brand-green transition-colors"
                  >
                    {viewMode === 'grid' ? (
                      <List className="w-4 h-4" />
                    ) : (
                      <LayoutGrid className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
                  <button
                    ref={filterTriggerRef}
                    type="button"
                    onClick={() => setFiltersDrawerOpen(true)}
                    aria-expanded={filtersDrawerOpen}
                    aria-controls="marketplace-filters-drawer"
                    className={`lg:hidden min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-[1.5px] text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                      activeFilterChips.length > 0
                        ? 'border-brand-border-strong bg-brand-green-soft text-brand-primary-soft-ink'
                        : 'border-brand-border bg-brand-cream text-brand-ink hover:border-brand-border-strong'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Filters</span>
                    {activeFilterChips.length > 0 && (
                      <span className="tabular-nums font-mono">({activeFilterChips.length})</span>
                    )}
                  </button>

                  <select
                    id="sort-select"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    aria-label="Sort listings"
                    className="min-h-[36px] rounded-lg border border-brand-border bg-brand-cream hover:border-brand-green px-3 py-1.5 text-xs sm:text-[13px] font-semibold text-brand-ink cursor-pointer shrink-0 transition-colors"
                  >
                    <option value="newest">Newest drops</option>
                    <option value="lowest">Price: low to high</option>
                    <option value="highest">Price: high to low</option>
                    <option value="popular">Most saved</option>
                  </select>

                  <div className="hidden sm:inline-flex rounded-lg border border-brand-border bg-brand-cream p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      aria-label="Grid view"
                      aria-pressed={viewMode === 'grid'}
                      className={`p-1.5 rounded cursor-pointer transition-colors ${
                        viewMode === 'grid'
                          ? 'bg-brand-surface text-brand-green shadow-xs'
                          : 'text-brand-muted hover:text-brand-ink'
                      }`}
                    >
                      <LayoutGrid className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      aria-label="List view"
                      aria-pressed={viewMode === 'list'}
                      className={`p-1.5 rounded cursor-pointer transition-colors ${
                        viewMode === 'list'
                          ? 'bg-brand-surface text-brand-green shadow-xs'
                          : 'text-brand-muted hover:text-brand-ink'
                      }`}
                    >
                      <List className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Removable Active Filter Chips */}
              {activeFilterChips.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {activeFilterChips.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={chip.onRemove}
                      aria-label={`Remove ${chip.label} filter`}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-brand-surface border-[1.5px] border-brand-border hover:border-brand-terracotta text-xs font-semibold text-brand-ink cursor-pointer transition-colors"
                    >
                      <span>{chip.label}</span>
                      <X className="w-3.5 h-3.5 text-brand-muted" aria-hidden="true" />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="min-h-[36px] text-xs font-semibold text-brand-terracotta hover:underline px-2 cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>
              )}

              {/* Loading / Error / Empty / Live Grid */}
              {catalogLoading && products.length === 0 ? (
                <div
                  aria-label="Loading products"
                  className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4"
                >
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div
                      key={`skel-${idx}`}
                      className="rounded-xl bg-brand-surface border border-brand-border overflow-hidden animate-pulse"
                    >
                      <div className="aspect-[4/4.6] bg-brand-stone" />
                      <div className="p-3 space-y-2">
                        <div className="h-4 w-20 rounded bg-brand-stone" />
                        <div className="h-3.5 w-4/5 rounded bg-brand-stone" />
                        <div className="h-3 w-3/5 rounded bg-brand-stone" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : catalogError && products.length === 0 ? (
                <div
                  role="alert"
                  className="rounded-xl bg-brand-surface border border-brand-border p-10 sm:p-14 text-center space-y-3"
                >
                  <p className="font-display font-bold text-lg text-brand-ink">
                    We couldn’t load the rack right now
                  </p>
                  <p className="text-sm text-brand-muted max-w-md mx-auto">{catalogError}</p>
                  <button
                    type="button"
                    onClick={() => void refreshStorefrontCatalog()}
                    className="ui-btn-primary"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Try again
                  </button>
                </div>
              ) : catalogSource === 'supabase' && products.length === 0 ? (
                <div className="rounded-xl bg-brand-surface border-[1.5px] border-brand-border p-8 sm:p-12 text-center space-y-3">
                  <EmptyClosetIllustration className="w-28 h-24 mx-auto" />
                  <p className="font-display font-bold text-xl text-brand-ink">
                    No listings published yet
                  </p>
                  <p className="text-sm text-brand-muted max-w-md mx-auto leading-relaxed">
                    Graded vintage and second-hand pieces will appear here as soon as our store publishes new drops.
                  </p>
                  <div className="pt-1">
                    <Link
                      to="/messages"
                      className="ui-btn-primary"
                    >
                      Message our store
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="rounded-xl bg-brand-surface border-[1.5px] border-brand-border p-8 sm:p-12 text-center space-y-3">
                  <SearchEmptyIllustration className="w-22 h-22 mx-auto" />
                  <p className="font-display font-bold text-lg text-brand-ink">
                    No matching pieces found
                  </p>
                  <p className="text-sm text-brand-muted max-w-md mx-auto">
                    Try another condition grade, widen your price range, switch location to All Ghana, or clear filters.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="ui-btn-primary"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Clear all filters
                  </button>
                </div>
              ) : (
                <>
                  <div
                    className={
                      viewMode === 'list'
                        ? 'space-y-3'
                        : 'grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4'
                    }
                  >
                    {visibleProducts.map((product) => (
                      <ProductCard key={product.id} product={product} layout={viewMode} />
                    ))}
                  </div>

                  {remainingCount > 0 && (
                    <div className="pt-5 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                        className="ui-btn-secondary !px-7 tabular-nums"
                      >
                        Load more ({remainingCount} remaining)
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* Recently Viewed Shelf */}
            {recentlyViewedProducts.length > 0 && (
              <RecentlyViewedShelf
                items={recentlyViewedProducts}
                onClear={clearRecentlyViewed}
              />
            )}
          </div>
        </div>
      </div>

      {/* Bottom Seller Callout closed */}
        </>
      )}

      {/* Slide-Over Mobile/Tablet Filter Drawer */}
      <AnimatePresence>
        {filtersDrawerOpen && (
          <div
            id="marketplace-filters-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="filters-drawer-title"
            className="fixed inset-0 z-50 flex"
          >
            <motion.div
              key="filter-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-black/60"
              onClick={() => setFiltersDrawerOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              ref={filterPanelRef}
              key="filter-panel"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative ml-auto w-full max-w-sm bg-brand-surface h-full flex flex-col border-l-[1.5px] border-brand-border-strong"
            >
              <div className="px-5 py-4 border-b-[1.5px] border-brand-border bg-brand-surface-alt flex items-center justify-between shrink-0">
                <h2
                  id="filters-drawer-title"
                  className="font-display font-bold text-base text-brand-ink"
                >
                  Filters
                </h2>
                <button
                  ref={filterCloseRef}
                  type="button"
                  onClick={() => setFiltersDrawerOpen(false)}
                  aria-label="Close filters"
                  className="w-11 h-11 flex items-center justify-center rounded-[0.625rem] text-brand-ink hover:bg-brand-cream cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
                {/* Category */}
                <div className="space-y-2">
                  <label htmlFor="flt-category" className="block text-xs font-medium text-brand-muted">
                    Category
                  </label>
                  <select
                    id="flt-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-sm text-brand-ink"
                  >
                    <option value="All">All categories</option>
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat} ({categoryCounts[cat] || 0})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 4-tier Cloth Condition */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-brand-muted">
                    Cloth condition
                  </span>
                  <div className="space-y-2">
                    {CLOTH_CONDITION_GRADES.map((grade) => {
                      const meta = CONDITION_GRADE_META[grade];
                      const checked = selectedConditions.includes(grade);
                      return (
                        <label
                          key={grade}
                          className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                            checked
                              ? `${meta.borderActiveClass} ${meta.surfaceTintClass}`
                              : 'border-brand-border bg-brand-surface hover:bg-brand-cream'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCondition(grade)}
                            className="mt-0.5 accent-brand-green w-4 h-4 shrink-0"
                          />
                          <div className="leading-snug space-y-1 flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <ConditionBadge grade={grade} showMeter size="xs" />
                              <span className="text-[11px] font-mono text-brand-muted tabular-nums">
                                {conditionGradeCounts[grade]}
                              </span>
                            </div>
                            <span className="block text-xs text-brand-muted">
                              {meta.tagline}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Gender */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-brand-muted">
                    Department
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['All', ...GENDERS] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        aria-pressed={gender === g}
                        onClick={() => setGender(g)}
                        className={`min-h-[44px] sm:min-h-[40px] px-2 rounded-lg border-[1.5px] text-xs font-bold transition-colors cursor-pointer ${
                          gender === g
                            ? 'bg-brand-green text-brand-primary-fg border-brand-border-strong'
                            : 'bg-brand-cream border-brand-border text-brand-ink hover:bg-brand-surface-alt'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Price Range */}
                <div className="space-y-2">
                  <span className="block text-xs font-mono font-bold uppercase tracking-wider text-brand-muted">
                    Price (GH₵)
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="number"
                      min="0"
                      value={minPrice}
                      onChange={(e) => setMinPrice(e.target.value)}
                      placeholder="Min"
                      aria-label="Minimum price in GH₵"
                      className="w-full min-h-[42px] rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-sm text-brand-ink tabular-nums"
                    />
                    <input
                      type="number"
                      min="0"
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                      placeholder="Max"
                      aria-label="Maximum price in GH₵"
                      className="w-full min-h-[42px] rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-sm text-brand-ink tabular-nums"
                    />
                  </div>
                </div>

                {/* Size & Brand */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1.5">
                    <label htmlFor="flt-size" className="block text-xs font-mono font-bold uppercase tracking-wider text-brand-muted">
                      Size
                    </label>
                    <select
                      id="flt-size"
                      value={size}
                      onChange={(e) => setSize(e.target.value)}
                      className="w-full min-h-[42px] rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-sm text-brand-ink"
                    >
                      <option value="All">All sizes</option>
                      {SIZES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="flt-brand" className="block text-xs font-mono font-bold uppercase tracking-wider text-brand-muted">
                      Label
                    </label>
                    <select
                      id="flt-brand"
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      className="w-full min-h-[42px] rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-sm text-brand-ink"
                    >
                      <option value="All">All labels</option>
                      {availableBrands.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Delivery / Pickup */}
                <div className="space-y-1.5">
                  <label htmlFor="flt-delivery" className="block text-xs font-mono font-bold uppercase tracking-wider text-brand-muted">
                    Pickup &amp; delivery
                  </label>
                  <select
                    id="flt-delivery"
                    value={deliveryFilter}
                    onChange={(e) => setDeliveryFilter(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-sm text-brand-ink"
                  >
                    <option value="All">Any option</option>
                    <option value="Pickup & Rider Delivery">Pickup &amp; Rider Delivery</option>
                    <option value="Pickup only">Pickup only</option>
                    <option value="Rider Delivery">Rider Delivery</option>
                  </select>
                </div>

                {/* Colour Swatch */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-brand-muted">
                      Colour
                    </span>
                    {selectedSwatchId !== 'All' && (
                      <button
                        type="button"
                        onClick={() => setSelectedSwatchId('All')}
                        className="text-xs font-bold text-brand-green hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-6 gap-2">
                    {GARMENT_SWATCHES.map((swatch) => {
                      const active = selectedSwatchId === swatch.id;
                      const light = isLightSwatch(swatch.hex);
                      return (
                        <button
                          key={swatch.id}
                          type="button"
                          onClick={() => setSelectedSwatchId(active ? 'All' : swatch.id)}
                          title={swatch.name}
                          aria-label={`Filter by colour ${swatch.name}`}
                          aria-pressed={active}
                          className={`h-9 w-full rounded border flex items-center justify-center cursor-pointer transition-transform ${
                            active
                              ? 'ring-2 ring-brand-green ring-offset-2 ring-offset-brand-surface border-brand-ink scale-105'
                              : 'border-black/15 hover:scale-105'
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                        >
                          {active && (
                            <Check
                              className={`w-4 h-4 ${light ? 'text-[#231C16]' : 'text-white'}`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Open to Offers toggle */}
                <label className="min-h-[44px] flex items-center gap-3 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={negotiableOnly}
                    onChange={(e) => setNegotiableOnly(e.target.checked)}
                    className="accent-brand-green w-4 h-4"
                  />
                  <span className="text-sm font-semibold text-brand-ink">
                    Open to offers only
                  </span>
                </label>
              </div>

              <div className="px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t-[1.5px] border-brand-border bg-brand-surface-alt flex gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    handleResetAll();
                    setFiltersDrawerOpen(false);
                  }}
                  className="ui-btn-secondary flex-1"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setFiltersDrawerOpen(false)}
                  className="ui-btn-primary flex-1 tabular-nums"
                >
                  Show {filteredProducts.length}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
