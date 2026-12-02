import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Footprints,
  Glasses,
  Handshake,
  LayoutGrid,
  List,
  MapPin,
  MessageSquare,
  RotateCcw,
  Search,
  Shirt,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  Tag,
  Watch,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CATEGORIES, CONDITION_DESCRIPTIONS, CONDITIONS, GENDERS, GHANA_LOCATIONS, HERO_BANNER_IMAGE, SIZES } from '../data/mockData';
import { useConsent } from '../context/ConsentContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatCedi } from '../lib/format';
import { normalizeCondition } from '../lib/marketplaceRules';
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
import { Category, Condition, GhanaLocation, Product } from '../types/marketplace';
import { CategoryShowcase, ShowcaseFilterPatch } from './CategoryShowcase';
import { ProductCard } from './ProductCard';
import { ProductMedia } from './ProductMedia';
import { RecentlyViewedShelf } from './RecentlyViewedShelf';

type SortOption = 'newest' | 'lowest' | 'highest' | 'popular';

const CATEGORY_ICONS: Record<Category, typeof Shirt> = {
  "Women's Clothing": Sparkles,
  "Men's Clothing": Shirt,
  Shoes: Footprints,
  Bags: ShoppingBag,
  Accessories: Glasses,
  Streetwear: Briefcase,
  Vintage: Watch,
  Sportswear: Tag,
};

const PAGE_SIZE = 16;

export function MarketplaceBrowser() {
  const { hasConsentFor } = useConsent();
  const functionalConsent = hasConsentFor('functional');

  const {
    products,
    sellers,
    recentlyViewed,
    clearRecentlyViewed,
    getProductById,
    selectedLocation,
    setSelectedLocation,
    actionableBuyerOffersCount,
    pendingSellerOffersCount,
    unreadMessagesCount,
  } = useMarketplace();
  const { query, navigate, pathname } = useRouter();

  const [searchTerm, setSearchTerm] = useState(() => query.get('q') || '');
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    loadRecentSearches(functionalConsent)
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const [category, setCategory] = useState<string>(() => query.get('category') || 'All');
  const [selectedConditions, setSelectedConditions] = useState<Condition[]>(() => {
    const raw = query.get('condition');
    if (!raw) return [];
    return Array.from(
      new Set(
        raw
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean)
          .map((c) => normalizeCondition(c))
      )
    );
  });
  const [gender, setGender] = useState<string>(() => query.get('gender') || 'All');
  const [size, setSize] = useState<string>(() => query.get('size') || 'All');
  const [brand, setBrand] = useState<string>(() => query.get('brand') || 'All');
  const [location, setLocation] = useState<string>(() => query.get('location') || selectedLocation || 'All Ghana');
  const [minPrice, setMinPrice] = useState<string>(() => query.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState<string>(() => query.get('maxPrice') || '');
  const [deliveryFilter, setDeliveryFilter] = useState<string>(() => query.get('delivery') || 'All');
  const [negotiableOnly, setNegotiableOnly] = useState<boolean>(() => query.get('negotiable') === '1');
  const [sellerFilter, setSellerFilter] = useState<string>(() => query.get('seller') || 'All');
  const [selectedSwatchId, setSelectedSwatchId] = useState<string>(() => query.get('swatch') || 'All');
  const [sortBy, setSortBy] = useState<SortOption>(() => (query.get('sort') as SortOption) || 'newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const mobileFilterCloseRef = useRef<HTMLButtonElement>(null);
  const mobileFilterTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setMobileFiltersOpen(false);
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
    if (!mobileFiltersOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => mobileFilterCloseRef.current?.focus(), 20);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      mobileFilterTriggerRef.current?.focus();
    };
  }, [mobileFiltersOpen]);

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
    const rawCond = query.get('condition');
    setSelectedConditions(
      rawCond
        ? Array.from(
            new Set(
              rawCond
                .split(',')
                .map((c) => c.trim())
                .filter(Boolean)
                .map((c) => normalizeCondition(c))
            )
          )
        : []
    );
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

  const availableBrands = useMemo(() => {
    const set = new Set(products.map((p) => p.brand).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const cat of CATEGORIES) {
      map[cat] = products.filter((p) => p.active !== false && p.category === cat).length;
    }
    return map;
  }, [products]);

  const toggleCondition = (cond: Condition) => {
    setSelectedConditions((prev) =>
      prev.includes(cond) ? prev.filter((c) => c !== cond) : [...prev, cond]
    );
  };

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim();
    const min = minPrice ? Number(minPrice) : null;
    const max = maxPrice ? Number(maxPrice) : null;

    const scored = products
      .map((p) => {
        if (p.active === false) return null;
        if (category !== 'All' && p.category !== category) return null;
        if (selectedConditions.length > 0 && !selectedConditions.includes(p.condition)) return null;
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
    products,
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

  // Active removable filter chips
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
  selectedConditions.forEach((cond) => {
    activeFilterChips.push({
      key: `cond-${cond}`,
      label: cond,
      onRemove: () => toggleCondition(cond),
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
      label: 'Make an Offer',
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

  const advancedFiltersBlock = (
    <div className="space-y-4">
      {/* Gender */}
      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-brand-ink">Gender</span>
        <div className="grid grid-cols-4 gap-1.5">
          {(['All', ...GENDERS] as const).map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={gender === g}
              onClick={() => setGender(g)}
              className={`min-h-[44px] sm:min-h-0 py-1.5 px-1.5 rounded text-xs sm:text-[11px] font-semibold transition-colors cursor-pointer ${
                gender === g
                  ? 'bg-brand-green text-white'
                  : 'bg-brand-cream border border-brand-border text-brand-ink hover:border-brand-green'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Price Range */}
      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-brand-ink">Price (GH₵)</span>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder="Min"
            aria-label="Minimum price in GH₵"
            className="w-full min-h-[44px] sm:min-h-0 rounded-lg border border-brand-border bg-brand-cream px-2.5 py-2 sm:py-1.5 text-base sm:text-xs text-brand-ink tabular-nums"
          />
          <input
            type="number"
            min="0"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Max"
            aria-label="Maximum price in GH₵"
            className="w-full min-h-[44px] sm:min-h-0 rounded-lg border border-brand-border bg-brand-cream px-2.5 py-2 sm:py-1.5 text-base sm:text-xs text-brand-ink tabular-nums"
          />
        </div>
      </div>

      {/* Size */}
      <div className="space-y-1">
        <label htmlFor="flt-size" className="block text-xs font-semibold text-brand-ink">
          Size
        </label>
        <select
          id="flt-size"
          value={size}
          onChange={(e) => setSize(e.target.value)}
          className="w-full min-h-[44px] sm:min-h-0 rounded-lg border border-brand-border bg-brand-cream px-2.5 py-2 sm:py-1.5 text-base sm:text-xs text-brand-ink"
        >
          <option value="All">All sizes</option>
          {SIZES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Brand */}
      <div className="space-y-1">
        <label htmlFor="flt-brand" className="block text-xs font-semibold text-brand-ink">
          Brand
        </label>
        <select
          id="flt-brand"
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          className="w-full min-h-[44px] sm:min-h-0 rounded-lg border border-brand-border bg-brand-cream px-2.5 py-2 sm:py-1.5 text-base sm:text-xs text-brand-ink"
        >
          <option value="All">All brands</option>
          {availableBrands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </div>

      {/* Fulfillment Option */}
      <div className="space-y-1">
        <label htmlFor="flt-delivery" className="block text-xs font-semibold text-brand-ink">
          Fulfillment option
        </label>
        <select
          id="flt-delivery"
          value={deliveryFilter}
          onChange={(e) => setDeliveryFilter(e.target.value)}
          className="w-full min-h-[44px] sm:min-h-0 rounded-lg border border-brand-border bg-brand-cream px-2.5 py-2 sm:py-1.5 text-base sm:text-xs text-brand-ink"
        >
          <option value="All">All pickup &amp; delivery options</option>
          <option value="Pickup & Rider Delivery">Pickup &amp; Rider Delivery</option>
          <option value="Pickup only">Pickup only</option>
          <option value="Rider Delivery">Rider Delivery</option>
        </select>
      </div>

      {/* Colour Swatch */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-brand-ink">Colour swatch</span>
          {selectedSwatchId !== 'All' && (
            <button
              type="button"
              onClick={() => setSelectedSwatchId('All')}
              className="min-h-[44px] sm:min-h-0 text-[11px] font-semibold text-brand-green hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
        <div className="grid grid-cols-6 gap-1.5">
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
                className={`min-h-[44px] sm:min-h-0 sm:h-7 w-full rounded-md border flex items-center justify-center cursor-pointer transition-transform ${
                  active
                    ? 'ring-2 ring-brand-green ring-offset-1 border-brand-ink scale-105'
                    : 'border-black/15 hover:scale-105'
                }`}
                style={{ backgroundColor: swatch.hex }}
              >
                {active && (
                  <Check className={`w-3.5 h-3.5 ${light ? 'text-brand-ink' : 'text-white'}`} />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Make an Offer toggle */}
      <label className="min-h-[44px] sm:min-h-0 flex items-center gap-2.5 pt-1 cursor-pointer">
        <input
          type="checkbox"
          checked={negotiableOnly}
          onChange={(e) => setNegotiableOnly(e.target.checked)}
          className="accent-brand-green w-5 h-5 sm:w-4 sm:h-4"
        />
        <span className="text-xs font-medium text-brand-ink">Make an Offer only</span>
      </label>
    </div>
  );

  return (
    <div className="pb-12">
      {/* Compact Search Band with Clothing & Woven Textile Texture */}
      <section className="relative z-20 bg-brand-green-dark text-white border-b-2 border-brand-yellow">
        {/* Clipped background textile texture layer */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <img
            src={HERO_BANNER_IMAGE}
            alt=""
            className="absolute inset-0 w-full h-full object-cover object-center opacity-25 mix-blend-luminosity scale-105"
          />
          <span className="absolute inset-0 bg-gradient-to-r from-brand-green-dark/92 via-brand-green-dark/80 to-brand-green/70" />
          <svg className="absolute inset-0 w-full h-full opacity-[0.14]">
            <defs>
              <pattern
                id="fabric-twill-weave"
                width="24"
                height="24"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(35)"
              >
                <line x1="0" y1="6" x2="24" y2="6" stroke="#FFFFFF" strokeWidth="1" strokeDasharray="3 3" />
                <line x1="0" y1="18" x2="24" y2="18" stroke="#FACC15" strokeWidth="0.75" strokeDasharray="2 4" />
                <line x1="12" y1="0" x2="12" y2="24" stroke="#FFFFFF" strokeWidth="0.6" strokeOpacity="0.45" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#fabric-twill-weave)" />
          </svg>
          <span className="absolute inset-x-0 bottom-1.5 border-b border-dashed border-brand-yellow/35" />
        </div>

        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-11 text-center space-y-4 sm:space-y-5">
          <h1 className="font-display font-bold text-xl sm:text-2xl text-white drop-shadow-sm">
            What thrift find are you looking for?
          </h1>

          <div ref={searchBoxRef} className="relative max-w-2xl mx-auto">
            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2"
            >
              <select
                value={location}
                onChange={(e) => {
                  const next = e.target.value as GhanaLocation | 'All Ghana';
                  setLocation(next);
                  setSelectedLocation(next);
                }}
                aria-label="Filter by Ghana location"
                className="sm:w-40 min-h-[44px] rounded-lg bg-brand-surface text-brand-ink px-3 py-3 text-base sm:text-sm font-medium shadow-md shadow-black/20 focus:outline-none cursor-pointer"
              >
                <option value="All Ghana">All Ghana</option>
                {GHANA_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>

              <div className="flex-1 flex items-center bg-brand-surface rounded-lg overflow-hidden shadow-md shadow-black/20">
                <input
                  type="search"
                  value={searchTerm}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="I am looking for... (e.g. sneakers, Levi’s, wrap dress)"
                  aria-label="Search marketplace"
                  aria-expanded={searchOpen}
                  aria-autocomplete="list"
                  className="w-full min-h-[44px] px-4 py-3 text-base sm:text-sm text-brand-ink placeholder:text-brand-muted focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Search listings"
                  className="min-w-[44px] min-h-[44px] px-4 py-3 text-brand-green hover:text-brand-green-dark cursor-pointer shrink-0 flex items-center justify-center"
                >
                  <Search className="w-5 h-5" />
                </button>
              </div>
            </form>

            {/* Live Search Suggestions Dropdown */}
            <AnimatePresence>
              {searchOpen && (searchSuggestions.intents.length > 0 || searchSuggestions.products.length > 0) && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  className="sm:ml-[10.5rem] mt-2 rounded-xl bg-brand-surface text-brand-ink border border-brand-border shadow-xl text-left overflow-hidden z-40"
                >
                  {searchSuggestions.intents.length > 0 && (
                    <div className="p-2.5 border-b border-brand-border space-y-1">
                      <div className="px-2 py-0.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                        <span>{searchTerm.trim() ? 'Suggested filters' : 'Recent & popular'}</span>
                        {!searchTerm.trim() && recentSearches.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setRecentSearches(clearRecentSearches())}
                            className="normal-case tracking-normal font-semibold text-brand-green hover:underline cursor-pointer"
                          >
                            Clear history
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {searchSuggestions.intents.map((intent) => (
                          <button
                            key={intent.id}
                            type="button"
                            onClick={() => handleApplySuggestion(intent)}
                            className="px-2.5 py-2 rounded-lg hover:bg-brand-cream flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                          >
                            {intent.type === 'swatch' ? (
                              <span
                                className="w-4 h-4 rounded-[3px] border border-black/15 shrink-0"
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
                              <p className="text-xs font-semibold text-brand-ink truncate">
                                {intent.label}
                              </p>
                              <p className="text-[11px] text-brand-muted truncate">
                                {intent.subtitle}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchSuggestions.products.length > 0 && (
                    <div className="p-2.5 space-y-1">
                      <p className="px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                        {searchTerm.trim() ? 'Matching finds' : 'Trending now'}
                      </p>
                      <div className="divide-y divide-brand-border/60">
                        {searchSuggestions.products.map((item) => (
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
                            className="w-full px-2 py-2 hover:bg-brand-cream flex items-center gap-3 text-left rounded-lg transition-colors cursor-pointer"
                          >
                            <div className="w-12 aspect-[4/3] rounded-md overflow-hidden bg-brand-stone border border-brand-border shrink-0">
                              <ProductMedia
                                imageUrl={item.images?.[0] || item.imageUrl}
                                garmentArt={item.garmentArt}
                                title={item.title}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-brand-ink truncate">
                                {item.title}
                              </p>
                              <p className="text-[11px] text-brand-muted truncate">
                                {item.condition} · Size {item.size} · {item.location}
                              </p>
                            </div>
                            <span className="text-xs font-bold text-brand-green tabular-nums shrink-0">
                              {formatCedi(item.price)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* Replicated Category Quick-Bar & 2-Row Circular Visual Showcase */}
      <CategoryShowcase
        currentState={{
          category,
          gender,
          searchTerm,
          negotiableOnly,
          maxPrice,
          sortBy,
        }}
        categoryCounts={categoryCounts}
        onApplyFilter={handleApplyShowcaseFilter}
      />

      {/* Mobile Quick Filters + Condition Strip */}
      <div className="lg:hidden bg-brand-surface border-b border-brand-border px-3 py-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            ref={mobileFilterTriggerRef}
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            aria-expanded={mobileFiltersOpen}
            aria-controls="mobile-filters-drawer"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-cream border border-brand-border text-xs font-semibold text-brand-ink shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
            Filters
            {activeFilterChips.length > 0 && (
              <span className="ml-0.5 px-1.5 py-0.5 rounded bg-brand-green text-white text-[10px] font-bold tabular-nums">
                {activeFilterChips.length}
              </span>
            )}
          </button>
          {CONDITIONS.map((cond) => {
            const active = selectedConditions.includes(cond);
            return (
              <button
                key={cond}
                type="button"
                aria-pressed={active}
                onClick={() => toggleCondition(cond)}
                className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 border cursor-pointer ${
                  active
                    ? 'bg-brand-green text-white border-brand-green'
                    : 'bg-brand-surface text-brand-ink border-brand-border'
                }`}
              >
                {cond}
              </button>
            );
          })}
        </div>
      </div>

      {/* Recently Viewed Shelf (top, compact strip) */}
      {recentlyViewedProducts.length > 0 && (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-4">
          <RecentlyViewedShelf
            items={recentlyViewedProducts}
            onClear={clearRecentlyViewed}
          />
        </div>
      )}

      {/* Main Jiji-Style 2-Column Marketplace Layout */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-4">
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Left Rail: Vertical Categories + Condition Filter (Desktop) */}
          <aside className="hidden lg:block w-72 shrink-0 space-y-4">
            {/* Category List Card */}
            <div className="bg-brand-surface border border-brand-border rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setCategory('All')}
                className={`w-full px-4 py-3 flex items-center justify-between text-left border-b border-brand-border transition-colors cursor-pointer ${
                  category === 'All' ? 'bg-brand-green-soft/60 text-brand-green-dark' : 'hover:bg-brand-cream/60 text-brand-ink'
                }`}
              >
                <div className="flex items-center gap-3">
                  <LayoutGrid className="w-4 h-4 text-brand-green shrink-0" />
                  <div>
                    <p className="text-sm font-semibold leading-tight">All Categories</p>
                    <p className="text-[11px] text-brand-muted tabular-nums">
                      {products.filter((p) => p.active !== false).length} listings
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-brand-muted" />
              </button>

              <div className="divide-y divide-brand-border">
                {CATEGORIES.map((cat) => {
                  const Icon = CATEGORY_ICONS[cat];
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`w-full px-4 py-2.5 flex items-center justify-between text-left transition-colors cursor-pointer ${
                        active ? 'bg-brand-green-soft/70 text-brand-green-dark' : 'hover:bg-brand-cream/60 text-brand-ink'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-7 h-7 rounded-md bg-brand-cream flex items-center justify-center shrink-0 text-brand-green">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold leading-tight truncate">{cat}</p>
                          <p className="text-[11px] text-brand-muted tabular-nums">
                            {categoryCounts[cat] || 0} listings
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-brand-muted shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Condition & Collapsible Advanced Filters */}
            <div className="bg-brand-surface border border-brand-border rounded-xl p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-sm text-brand-ink">Item Condition</h2>
                {activeFilterChips.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="text-xs font-semibold text-brand-green hover:underline cursor-pointer"
                  >
                    Clear all
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {CONDITIONS.map((cond) => {
                  const checked = selectedConditions.includes(cond);
                  return (
                    <label
                      key={cond}
                      className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'border-brand-green bg-brand-green-soft/70'
                          : 'border-brand-border bg-brand-cream/50 hover:border-brand-ink/25'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCondition(cond)}
                        className="mt-0.5 accent-brand-green w-4 h-4 shrink-0"
                      />
                      <div className="leading-tight">
                        <span className="block text-xs font-bold text-brand-ink">{cond}</span>
                        <span className="block text-[11px] text-brand-muted">
                          {CONDITION_DESCRIPTIONS[cond]}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-brand-border">
                <button
                  type="button"
                  onClick={() => setMoreFiltersOpen((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-bold text-brand-ink py-1 cursor-pointer"
                >
                  <span>Size, price, brand &amp; gender</span>
                  <ChevronDown
                    className={`w-4 h-4 text-brand-muted transition-transform ${
                      moreFiltersOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {moreFiltersOpen && (
                    <motion.div
                      key="advanced-filters"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="pt-3"
                    >
                      {advancedFiltersBlock}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </aside>

          {/* Right Feed: 4 Action Tiles + Trending Listings Grid */}
          <div id="marketplace-results" className="flex-1 min-w-0 space-y-5">
            {/* 4 Compact Quick-Action Cards (Jiji-style) */}
            <div className="hidden sm:grid grid-cols-2 md:grid-cols-4 gap-3">
              <Link
                to="/offers"
                className="bg-brand-surface border border-brand-border hover:border-brand-green rounded-xl px-4 py-3 flex items-center gap-3 transition-all duration-150 hover:-translate-y-0.5"
              >
                <div className="w-9 h-9 rounded-lg bg-brand-green-soft text-brand-green flex items-center justify-center shrink-0">
                  <Handshake className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-brand-ink truncate">My Offers</p>
                  <p className="text-[11px] text-brand-muted tabular-nums">
                    {actionableBuyerOffersCount > 0 ? `${actionableBuyerOffersCount} updates` : 'Negotiate prices'}
                  </p>
                </div>
              </Link>

              <Link
                to="/sell"
                className="bg-brand-surface border border-brand-border hover:border-brand-orange rounded-xl px-4 py-3 flex items-center gap-3 transition-all duration-150 hover:-translate-y-0.5"
              >
                <div className="w-9 h-9 rounded-lg bg-brand-orange/15 text-brand-orange flex items-center justify-center shrink-0">
                  <Tag className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-brand-ink truncate">How to Sell</p>
                  <p className="text-[11px] text-brand-muted truncate">List in 2 minutes</p>
                </div>
              </Link>

              <Link
                to="/messages"
                className="bg-brand-surface border border-brand-border hover:border-brand-green rounded-xl px-4 py-3 flex items-center gap-3 transition-all duration-150 hover:-translate-y-0.5"
              >
                <div className="relative w-9 h-9 rounded-lg bg-brand-green-soft text-brand-green flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4" />
                  {unreadMessagesCount > 0 && (
                    <span
                      className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-brand-orange ring-2 ring-brand-surface"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-brand-ink truncate">Messages</p>
                  <p
                    className={`text-[11px] tabular-nums truncate ${
                      unreadMessagesCount > 0
                        ? 'font-semibold text-brand-orange'
                        : 'text-brand-muted'
                    }`}
                  >
                    {unreadMessagesCount > 0
                      ? `${unreadMessagesCount} unread ${unreadMessagesCount === 1 ? 'alert' : 'alerts'}`
                      : 'Chat with sellers'}
                  </p>
                </div>
              </Link>

              <Link
                to="/seller/dashboard"
                className="bg-brand-surface border border-brand-border hover:border-brand-green rounded-xl px-4 py-3 flex items-center gap-3 transition-all duration-150 hover:-translate-y-0.5"
              >
                <div className="w-9 h-9 rounded-lg bg-brand-green-soft text-brand-green flex items-center justify-center shrink-0">
                  <Store className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-brand-ink truncate">Seller Hub</p>
                  <p className="text-[11px] text-brand-muted tabular-nums">
                    {pendingSellerOffersCount > 0 ? `${pendingSellerOffersCount} pending offers` : 'Manage listings'}
                  </p>
                </div>
              </Link>
            </div>

            {/* Screen-reader live result announcement */}
            <div role="status" aria-live="polite" className="sr-only">
              Showing {filteredProducts.length}{' '}
              {filteredProducts.length === 1 ? 'listing' : 'listings'}
              {category !== 'All' ? ` in ${category}` : ''}
              {location !== 'All Ghana' ? ` in ${location}` : ''}.
            </div>

            {/* Section Title + Sort + Grid/List Toggle */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-baseline gap-2.5">
                <h2 className="font-display font-bold text-lg sm:text-xl text-brand-ink">
                  {category === 'All' ? 'Trending finds' : category}
                </h2>
                <span className="text-xs text-brand-muted tabular-nums">
                  {filteredProducts.length} {filteredProducts.length === 1 ? 'listing' : 'listings'}
                  {location !== 'All Ghana' ? ` in ${location}` : ''}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  id="sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Sort listings"
                  className="min-h-[44px] sm:min-h-0 rounded-lg border border-brand-border bg-brand-surface px-3 py-2 sm:py-1.5 text-base sm:text-xs font-semibold text-brand-ink cursor-pointer"
                >
                  <option value="newest">Recently listed</option>
                  <option value="lowest">Lowest price</option>
                  <option value="highest">Highest price</option>
                  <option value="popular">Most popular</option>
                </select>

                <div className="inline-flex rounded-lg border border-brand-border bg-brand-surface overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid view"
                    aria-pressed={viewMode === 'grid'}
                    className={`min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 flex items-center justify-center cursor-pointer ${
                      viewMode === 'grid' ? 'bg-brand-green text-white' : 'text-brand-muted hover:text-brand-ink'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="List view"
                    aria-pressed={viewMode === 'list'}
                    className={`min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 flex items-center justify-center cursor-pointer ${
                      viewMode === 'list' ? 'bg-brand-green text-white' : 'text-brand-muted hover:text-brand-ink'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Active Removable Filter Chips */}
            {activeFilterChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {activeFilterChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onRemove}
                    aria-label={`Remove ${chip.label} filter`}
                    className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 sm:px-2.5 py-2 sm:py-1 rounded-md bg-brand-surface border border-brand-border hover:border-brand-orange text-xs font-medium text-brand-ink cursor-pointer"
                  >
                    <span>{chip.label}</span>
                    <X className="w-3.5 h-3.5 text-brand-muted" aria-hidden="true" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="min-h-[44px] sm:min-h-0 text-xs font-semibold text-brand-green hover:underline px-2 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
            )}

            {/* Listings Grid / List */}
            {filteredProducts.length === 0 ? (
              <div className="bg-brand-surface border border-brand-border rounded-xl p-10 text-center space-y-3">
                <p className="font-display font-bold text-lg text-brand-ink">No products found</p>
                <p className="text-sm text-brand-muted max-w-md mx-auto">
                  Try changing your search or filters to view more items.
                </p>
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-green text-white text-sm font-semibold hover:bg-brand-green-dark transition-colors cursor-pointer"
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
                      : 'grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4'
                  }
                >
                  {visibleProducts.map((product) => (
                    <ProductCard key={product.id} product={product} layout={viewMode} />
                  ))}
                </div>

                {remainingCount > 0 && (
                  <div className="pt-3 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                      className="px-6 py-2.5 rounded-lg border border-brand-border bg-brand-surface hover:border-brand-green text-sm font-semibold text-brand-ink transition-colors cursor-pointer"
                    >
                      Load more ({remainingCount} remaining)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <div
            id="mobile-filters-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-filters-title"
            className="fixed inset-0 z-50 lg:hidden flex"
          >
            <motion.div
              key="mobile-filter-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-black/45"
              onClick={() => setMobileFiltersOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              key="mobile-filter-panel"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative ml-auto w-full max-w-xs bg-brand-surface h-full overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl flex flex-col justify-between"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-brand-border">
                  <h2 id="mobile-filters-title" className="font-display font-bold text-base text-brand-ink">
                    Filters
                  </h2>
                  <button
                    ref={mobileFilterCloseRef}
                    type="button"
                    onClick={() => setMobileFiltersOpen(false)}
                    aria-label="Close filters"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-brand-ink hover:bg-brand-cream cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-bold text-brand-ink">Item Condition</span>
                  {CONDITIONS.map((cond) => {
                    const checked = selectedConditions.includes(cond);
                    return (
                      <label
                        key={cond}
                        className={`min-h-[44px] flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer ${
                          checked ? 'border-brand-green bg-brand-green-soft/70' : 'border-brand-border bg-brand-cream/50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCondition(cond)}
                          className="mt-0.5 accent-brand-green w-5 h-5 shrink-0"
                        />
                        <div className="leading-tight">
                          <span className="block text-xs font-bold text-brand-ink">{cond}</span>
                          <span className="block text-[11px] text-brand-muted">
                            {CONDITION_DESCRIPTIONS[cond]}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>

                {advancedFiltersBlock}
              </div>

              <div className="pt-5 mt-6 border-t border-brand-border flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleResetAll();
                    setMobileFiltersOpen(false);
                  }}
                  className="flex-1 min-h-[44px] py-2.5 rounded-lg border border-brand-border text-sm font-semibold text-brand-ink cursor-pointer"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-lg bg-brand-green text-white text-sm font-semibold cursor-pointer"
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
