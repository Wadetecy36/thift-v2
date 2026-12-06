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
import { useConsent } from '../context/ConsentContext';
import { useMarketplace } from '../context/MarketplaceContext';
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
import vintageHeroImg from '../assets/images/vintage_clothing_hero_1796550625723.jpg';
import {
  CategoryShortcutGrid,
  ShowcaseFilterPatch,
} from './CategoryShowcase';
import { ConditionBadge } from './ConditionBadge';
import { ConditionDialBar } from './ConditionDialBar';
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

export function MarketplaceBrowser() {
  const { hasConsentFor } = useConsent();
  const functionalConsent = hasConsentFor('functional');

  const {
    products,
    sellers,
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
  const filterCloseRef = useRef<HTMLButtonElement>(null);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setFiltersDrawerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    if (!filtersDrawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => filterCloseRef.current?.focus(), 20);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      filterTriggerRef.current?.focus();
    };
  }, [filtersDrawerOpen]);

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
    gridEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  const isUnfilteredHome = pathname === '/' && activeFilterChips.length === 0;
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
                : 'On the thrift rack';

  return (
    <div className="min-h-screen transition-colors duration-200">
      {/* 1. Vintage Clothing Photo Search Hero */}
      <section className="relative bg-[#15281F] dark:bg-[#0D1611] text-[#F6F3EC] border-b border-black/15">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <img
            src={vintageHeroImg}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-[#122119]/68 dark:bg-[#0B140F]/76" />
        </div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20">
          <div className="max-w-3xl mx-auto text-center space-y-4">
            <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-[2.75rem] tracking-tight leading-[1.1] text-[#F6F3EC]">
              Pre-loved &amp; vintage clothing in{' '}
              <span className="italic font-semibold text-[#E8BC66]">
                {location === 'All Ghana' ? 'Ghana' : location}
              </span>
            </h1>

            <p className="text-sm sm:text-base text-[#D3CDC2] max-w-xl mx-auto leading-relaxed">
              Curated denim, jackets, shoes, and bags from closets nationwide — every piece graded Minted, Slight use, Worn, or Thrift.
            </p>

            {/* Unified Location + Search Input */}
            <div ref={searchBoxRef} className="relative text-left pt-2">
              <form
                onSubmit={handleSearchSubmit}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 bg-brand-surface p-1.5 rounded-xl border border-brand-border shadow-[0_8px_24px_rgba(0,0,0,0.2)]"
              >
                <div className="relative sm:w-44 shrink-0">
                  <MapPin
                    className="w-4 h-4 text-brand-green absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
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
                    className="w-full h-11 pl-9 pr-7 rounded-lg bg-brand-cream text-brand-ink text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-green cursor-pointer appearance-none"
                  >
                    <option value="All Ghana">All Ghana</option>
                    {GHANA_LOCATIONS.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="w-4 h-4 text-brand-muted absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                </div>

                <div className="relative flex-1 min-w-0">
                  <Search
                    className="w-4 h-4 text-brand-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchTerm}
                    onFocus={() => setSearchOpen(true)}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setSearchOpen(true);
                    }}
                    placeholder="Look for vintage denim, work jackets, loafers, jerseys…"
                    aria-label="Search marketplace listings"
                    aria-expanded={searchOpen}
                    aria-autocomplete="list"
                    className="w-full h-11 pl-9 pr-3 rounded-lg bg-transparent text-[#231C16] dark:text-[#F3ECE1] placeholder:text-[#62574C] dark:placeholder:text-[#ADA192] text-sm sm:text-[15px] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="h-11 px-6 rounded-lg bg-brand-yellow hover:bg-[#C68A20] text-[#1C1814] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
                >
                  <Search className="w-4 h-4 stroke-[2.25]" aria-hidden="true" />
                  <span>Search</span>
                </button>
              </form>

              {/* Live Search Suggestions Dropdown */}
              <AnimatePresence>
                {searchOpen &&
                  (searchSuggestions.intents.length > 0 || searchSuggestions.products.length > 0) && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 6 }}
                      transition={{ duration: 0.14 }}
                      className="absolute left-0 right-0 mt-2 rounded-xl bg-brand-surface border border-brand-border shadow-[0_12px_32px_rgba(28,24,20,0.16)] overflow-hidden z-50 text-brand-ink"
                    >
                      {searchSuggestions.intents.length > 0 && (
                        <div className="p-2.5 border-b border-brand-border space-y-0.5">
                          <div className="px-2.5 py-1 flex items-center justify-between text-xs font-medium text-brand-muted">
                            <span>{searchTerm.trim() ? 'Suggested filters' : 'Recent & popular'}</span>
                            {!searchTerm.trim() && recentSearches.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setRecentSearches(clearRecentSearches())}
                                className="font-bold text-brand-green hover:underline cursor-pointer"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                          {searchSuggestions.intents.map((intent) => (
                            <button
                              key={intent.id}
                              type="button"
                              onClick={() => handleApplySuggestion(intent)}
                              className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg hover:bg-brand-cream flex items-center gap-2.5 text-left cursor-pointer transition-colors"
                            >
                              {intent.type === 'swatch' ? (
                                <span
                                  className="w-4 h-4 rounded border border-black/15 shrink-0"
                                  style={{ backgroundColor: intent.swatch.hex }}
                                  aria-hidden="true"
                                />
                              ) : intent.type === 'location' ? (
                                <MapPin className="w-4 h-4 text-brand-green shrink-0" />
                              ) : intent.type === 'query' && intent.subtitle === 'Recent search' ? (
                                <Clock className="w-4 h-4 text-brand-muted shrink-0" />
                              ) : (
                                <Search className="w-4 h-4 text-brand-green shrink-0" />
                              )}
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-brand-ink truncate">
                                  {intent.label}
                                </p>
                                <p className="text-xs text-brand-muted truncate">{intent.subtitle}</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}

                      {searchSuggestions.products.length > 0 && (
                        <div className="p-2.5 space-y-1">
                          {searchSuggestions.products.slice(0, 4).map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                if (searchTerm.trim().length >= 2) {
                                  setRecentSearches(saveRecentSearch(searchTerm, functionalConsent));
                                }
                                setSearchOpen(false);
                                navigate(`/product/${item.id}`);
                              }}
                              className="w-full px-2.5 py-2 hover:bg-brand-cream flex items-center gap-3 text-left rounded-lg cursor-pointer transition-colors"
                            >
                              <div className="w-11 aspect-[4/5] rounded-md overflow-hidden bg-brand-stone shrink-0">
                                <ProductMedia
                                  imageUrl={item.images?.[0] || item.imageUrl}
                                  garmentArt={item.garmentArt}
                                  title={item.title}
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-brand-ink truncate">
                                  {item.title}
                                </p>
                                <p className="text-xs text-brand-muted truncate">
                                  {resolveProductConditionGrade(item)} · Size {item.size} · {item.location}
                                </p>
                              </div>
                              <span className="text-xs font-display font-bold text-brand-ink tabular-nums shrink-0">
                                {formatCedi(item.price)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
              </AnimatePresence>
            </div>

            {/* Popular Search Shortcuts */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <span className="text-xs text-[#A8B6AD] mr-0.5">
                Popular:
              </span>
              {QUICK_SEARCH_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => handleApplyShowcaseFilter(chip.patch)}
                  className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-medium text-[#F6F3EC] transition-colors cursor-pointer"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Main 2-Column Marketplace Workspace */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex items-start gap-7">
          {/* Sticky Desktop Left Rail: Categories + Filters */}
          <aside className="hidden lg:block w-68 shrink-0 sticky top-20 self-start space-y-5">
            {/* Categories Panel */}
            <div className="bg-brand-surface border border-brand-border rounded-xl p-3">
              <div className="px-2 pb-2.5 mb-1.5 border-b border-brand-border flex items-center justify-between">
                <h2 className="font-sans font-semibold text-sm text-brand-ink">Categories</h2>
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
                    className={`group w-full px-2 py-2 rounded-lg flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                      category === 'All' && !maxPrice && !negotiableOnly
                        ? 'bg-brand-green-soft text-brand-green-dark dark:text-[#A9D5BE] font-bold'
                        : 'text-brand-ink hover:bg-brand-cream font-medium'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${CATEGORY_THEMES.All.tileBg}`}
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
                        className={`group w-full px-2 py-2 rounded-lg flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-brand-green-soft text-brand-green-dark dark:text-[#A9D5BE] font-bold'
                            : 'text-brand-ink hover:bg-brand-cream font-medium'
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${theme.tileBg} ${theme.tileHover}`}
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

              <div className="mt-2 pt-2 border-t border-brand-border space-y-0.5">
                <button
                  type="button"
                  aria-pressed={maxPrice === '150'}
                  onClick={() =>
                    handleApplyShowcaseFilter({ resetFirst: true, maxPrice: '150', sortBy: 'lowest' })
                  }
                  className={`group w-full px-2 py-2 rounded-lg flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    maxPrice === '150'
                      ? 'bg-[#F3EBDC] dark:bg-[#2D2518] text-[#6B4212] dark:text-[#F4CB83] font-semibold'
                      : 'text-brand-ink hover:bg-brand-cream font-medium'
                  }`}
                >
                  <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-[#F3EBDC] dark:bg-[#2D2518]">
                    <CategoryIllustration category="Deals" className="w-6 h-6" />
                  </span>
                  <span className="flex-1 min-w-0 text-[13px] truncate">Under GH₵ 150</span>
                  <span className="text-[11px] font-mono text-brand-muted tabular-nums shrink-0">
                    {under150Count}
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={negotiableOnly}
                  onClick={() =>
                    handleApplyShowcaseFilter({ resetFirst: true, negotiableOnly: true })
                  }
                  className={`group w-full px-2 py-2 rounded-lg flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    negotiableOnly
                      ? 'bg-brand-green-soft text-brand-green-dark dark:text-[#A9D5BE] font-semibold'
                      : 'text-brand-ink hover:bg-brand-cream font-medium'
                  }`}
                >
                  <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-[#E6EFEA] dark:bg-[#1D2D24]">
                    <CategoryIllustration category="Offers" className="w-6 h-6" />
                  </span>
                  <span className="flex-1 min-w-0 text-[13px] truncate">Open to offers</span>
                  <span className="text-[11px] font-mono text-brand-muted tabular-nums shrink-0">
                    {negotiableCount}
                  </span>
                </button>
              </div>
            </div>

            {/* Filters Panel */}
            <div className="bg-brand-surface border border-brand-border rounded-xl p-4 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-sans font-semibold text-sm text-brand-ink">
                  Filters
                </h2>
                {activeFilterChips.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="text-xs font-medium text-brand-orange hover:underline cursor-pointer"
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
                    className="w-full h-9 rounded-lg border border-brand-border bg-brand-cream px-2.5 text-xs text-brand-ink tabular-nums focus:outline-none focus:border-brand-green"
                  />
                  <input
                    type="number"
                    min="0"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    placeholder="Max"
                    aria-label="Sidebar maximum price in GH₵"
                    className="w-full h-9 rounded-lg border border-brand-border bg-brand-cream px-2.5 text-xs text-brand-ink tabular-nums focus:outline-none focus:border-brand-green"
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
                      className={`h-8 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        gender === g
                          ? 'bg-brand-green text-white dark:text-[#0F1A14]'
                          : 'bg-brand-cream text-brand-ink hover:bg-brand-stone'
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

          {/* Right Main Marketplace Column */}
          <div className="flex-1 min-w-0 space-y-6">
            {/* Mobile / Tablet Colourful Illustrated Category Grid */}
            <CategoryShortcutGrid
              currentCategory={category}
              categoryCounts={categoryCounts}
              totalCount={activeProducts.length}
              onApplyFilter={handleApplyShowcaseFilter}
            />

            {/* Interactive Cloth Condition Dial Bar */}
            <section aria-label="Shop by cloth condition">
              <ConditionDialBar
                selectedConditions={selectedConditions}
                conditionCounts={conditionGradeCounts}
                totalCount={activeProducts.length}
                onChangeConditions={setSelectedConditions}
              />
            </section>

            {/* Single Calm Editorial Callout Strip (Flat, Zero Gradients) */}
            {isUnfilteredHome && (
              <section
                aria-label="Marketplace highlight"
                className="rounded-xl bg-brand-surface border border-brand-border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 max-w-lg">
                  <h2 className="font-display font-bold text-base sm:text-lg text-brand-ink leading-snug">
                    Shop under GH₵ 150 or clear your closet
                  </h2>
                  <p className="text-xs sm:text-sm text-brand-muted leading-relaxed">
                    {under150Count} in-stock {under150Count === 1 ? 'piece' : 'pieces'} priced under GH₵ 150, plus {negotiableCount} open to buyer offers.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleApplyShowcaseFilter({ resetFirst: true, maxPrice: '150', sortBy: 'lowest' })
                    }
                    className="min-h-[40px] px-4 py-2 rounded-lg border border-brand-border bg-brand-cream hover:border-brand-green text-brand-ink text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                  >
                    Under GH₵ 150
                  </button>
                  <Link
                    to="/seller/add"
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white dark:text-[#0F1A14] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    List a piece
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </section>
            )}

            {/* Fresh Off The Rack Strip */}
            {isUnfilteredHome && newArrivals.length >= 4 && (
              <section aria-label="Fresh off the rack" className="space-y-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display font-bold text-lg sm:text-xl text-brand-ink">
                    Fresh off the rack
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('newest');
                      scrollToResults();
                    }}
                    className="text-xs font-medium text-brand-green hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    See all
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
                  {newArrivals.map((product) => (
                    <ProductCard key={`new-${product.id}`} product={product} layout="grid" />
                  ))}
                </div>
              </section>
            )}

            {/* Main Listings Feed */}
            <section id="marketplace-results" className="space-y-4">
              <div role="status" aria-live="polite" className="sr-only">
                Showing {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'listing' : 'listings'}
                {category !== 'All' ? ` in ${category}` : ''}
                {location !== 'All Ghana' ? ` in ${location}` : ''}.
              </div>

              {/* Toolbar */}
              <div className="pb-3 border-b border-brand-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-baseline gap-2.5 min-w-0">
                  <h2 className="font-display font-bold text-xl sm:text-2xl text-brand-ink truncate">
                    {headingText}
                  </h2>
                  <span className="text-xs font-mono text-brand-muted tabular-nums shrink-0">
                    {filteredProducts.length} {filteredProducts.length === 1 ? 'piece' : 'pieces'}
                    {location !== 'All Ghana' ? ` · ${location}` : ''}
                  </span>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
                  <button
                    ref={filterTriggerRef}
                    type="button"
                    onClick={() => setFiltersDrawerOpen(true)}
                    aria-expanded={filtersDrawerOpen}
                    aria-controls="marketplace-filters-drawer"
                    className={`lg:hidden min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                      activeFilterChips.length > 0
                        ? 'border-brand-green bg-brand-green-soft text-brand-green-dark dark:text-[#A9D5BE]'
                        : 'border-brand-border bg-brand-cream text-brand-ink hover:border-brand-green'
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
                    className="min-h-[38px] rounded-lg border border-brand-border bg-brand-cream hover:border-brand-green px-3 py-1.5 text-xs sm:text-[13px] font-semibold text-brand-ink cursor-pointer shrink-0 transition-colors"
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
                      className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-brand-surface border border-brand-border hover:border-brand-orange text-xs font-medium text-brand-ink cursor-pointer transition-colors"
                    >
                      <span>{chip.label}</span>
                      <X className="w-3.5 h-3.5 text-brand-muted" aria-hidden="true" />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="min-h-[34px] text-xs font-medium text-brand-orange hover:underline px-2 cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>
              )}

              {/* Loading / Error / Empty / Live Grid */}
              {catalogLoading && products.length === 0 ? (
                <div
                  aria-label="Loading products"
                  className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4"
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
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-green text-white text-sm font-bold hover:bg-brand-green-dark transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Try again
                  </button>
                </div>
              ) : catalogSource === 'supabase' && products.length === 0 ? (
                <div className="rounded-xl bg-brand-surface border border-brand-border p-10 sm:p-14 text-center space-y-3">
                  <EmptyClosetIllustration className="w-28 h-22 mx-auto" />
                  <p className="font-display font-bold text-xl text-brand-ink">
                    No listings published yet
                  </p>
                  <p className="text-sm text-brand-muted max-w-md mx-auto leading-relaxed">
                    Graded vintage and second-hand pieces will appear here as soon as they are published.
                  </p>
                  <div className="pt-1">
                    <Link
                      to="/seller/add"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white dark:text-[#0F1A14] text-sm font-semibold transition-colors"
                    >
                      List the first piece
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="rounded-xl bg-brand-surface border border-brand-border p-10 sm:p-14 text-center space-y-3">
                  <SearchEmptyIllustration className="w-20 h-20 mx-auto" />
                  <p className="font-display font-bold text-lg text-brand-ink">
                    No matching pieces found
                  </p>
                  <p className="text-sm text-brand-muted max-w-md mx-auto">
                    Try another condition grade, widen your price range, switch location to All Ghana, or clear filters.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-green text-white text-sm font-bold hover:bg-brand-green-dark transition-colors cursor-pointer"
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
                        : 'grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4'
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
                        className="min-h-[44px] px-7 py-2.5 rounded-lg border border-brand-border bg-brand-surface hover:border-brand-green hover:text-brand-green text-sm font-medium text-brand-ink transition-colors cursor-pointer tabular-nums"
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

      {/* 3. Flat Bottom Seller Callout */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        <div className="rounded-xl bg-[#15281F] dark:bg-[#0D1611] text-[#F6F3EC] px-6 py-8 sm:px-10 sm:py-10 flex flex-col md:flex-row md:items-center justify-between gap-6 border border-white/10">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[#F6F3EC]">
              Turn unworn pieces into extra cash
            </h2>
            <p className="text-sm text-[#D3CDC2] leading-relaxed">
              Grade your garment (Minted, Slight use, Worn, or Thrift), price it in GH₵, and connect with buyers across Ghana via Mobile Money.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/seller/add"
              className="min-h-[44px] px-6 py-2.5 rounded-lg bg-brand-yellow hover:bg-[#C68A20] text-[#1C1814] font-semibold text-sm inline-flex items-center justify-center transition-colors"
            >
              Start selling
            </Link>
            <Link
              to="/sell"
              className="min-h-[44px] px-4 py-2.5 rounded-lg border border-white/25 hover:bg-white/10 text-[#F6F3EC] text-sm font-medium inline-flex items-center justify-center transition-colors"
            >
              How it works
            </Link>
          </div>
        </div>
      </section>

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
              className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
              onClick={() => setFiltersDrawerOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              key="filter-panel"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative ml-auto w-full max-w-sm bg-brand-surface h-full flex flex-col shadow-2xl border-l border-brand-border"
            >
              <div className="px-5 py-4 border-b border-brand-border flex items-center justify-between shrink-0">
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
                  className="w-10 h-10 flex items-center justify-center rounded-lg text-brand-ink hover:bg-brand-cream cursor-pointer"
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
                        className={`min-h-[40px] px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          gender === g
                            ? 'bg-brand-green text-white'
                            : 'bg-brand-cream text-brand-ink hover:bg-brand-stone'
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

              <div className="px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-brand-border flex gap-2.5 shrink-0 bg-brand-surface">
                <button
                  type="button"
                  onClick={() => {
                    handleResetAll();
                    setFiltersDrawerOpen(false);
                  }}
                  className="flex-1 min-h-[44px] rounded-lg border border-brand-border text-sm font-bold text-brand-ink hover:bg-brand-cream cursor-pointer transition-colors"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setFiltersDrawerOpen(false)}
                  className="flex-1 min-h-[44px] rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-bold cursor-pointer transition-colors tabular-nums"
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
