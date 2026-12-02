import { CATEGORIES, GHANA_LOCATIONS } from '../data/mockData';
import { Category, GhanaLocation, Product, Seller } from '../types/marketplace';
import { findClosestSwatch, GARMENT_SWATCHES, GarmentSwatch } from './swatches';

const RECENT_SEARCHES_KEY = 'thrifted_v2_recent_searches';
const MAX_RECENT_SEARCHES = 5;

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value: string): string[] {
  const norm = normalizeText(value);
  return norm ? norm.split(' ') : [];
}

/**
 * Bounded Levenshtein distance for typo-tolerant search matching on short/medium tokens.
 */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const alen = a.length;
  const blen = b.length;
  if (Math.abs(alen - blen) > 2) return 3;

  const prev = new Array<number>(blen + 1);
  const curr = new Array<number>(blen + 1);
  for (let j = 0; j <= blen; j++) prev[j] = j;

  for (let i = 1; i <= alen; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= blen; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > 2) return 3;
    for (let j = 0; j <= blen; j++) prev[j] = curr[j];
  }
  return prev[blen];
}

function tokenMatches(queryToken: string, targetTokens: string[], fullTarget: string): 'exact' | 'prefix' | 'fuzzy' | null {
  if (targetTokens.some((t) => t === queryToken)) return 'exact';
  if (fullTarget.includes(queryToken)) return 'prefix';
  if (queryToken.length >= 4) {
    const maxDist = queryToken.length >= 6 ? 2 : 1;
    if (targetTokens.some((t) => t.length >= 3 && editDistance(queryToken, t) <= maxDist)) {
      return 'fuzzy';
    }
  }
  return null;
}

export function scoreSearchMatch(
  product: Product,
  rawQuery: string,
  seller?: Seller
): number {
  const normQuery = normalizeText(rawQuery);
  if (!normQuery) return 0;
  const queryTokens = tokenize(normQuery);
  if (queryTokens.length === 0) return 0;

  const titleNorm = normalizeText(product.title);
  const brandNorm = normalizeText(product.brand);
  const catNorm = normalizeText(product.category);
  const locNorm = normalizeText(product.location);
  const sizeNorm = normalizeText(product.size);
  const descNorm = normalizeText(product.description);
  const fabricNorm = normalizeText(product.garmentArt.fabricNote || '');
  const swatch = findClosestSwatch(product.garmentArt.primaryColor);
  const swatchNorm = normalizeText(swatch.name);
  const silhouetteNorm = normalizeText(product.garmentArt.silhouette);
  const sellerNorm = normalizeText(`${seller?.shopName || ''} ${seller?.name || ''}`);

  const titleTokens = tokenize(titleNorm);
  const brandTokens = tokenize(brandNorm);
  const allTokens = [
    ...titleTokens,
    ...brandTokens,
    ...tokenize(catNorm),
    ...tokenize(locNorm),
    ...tokenize(swatchNorm),
    ...tokenize(silhouetteNorm),
    ...tokenize(sizeNorm),
    ...tokenize(fabricNorm),
    ...tokenize(descNorm),
    ...tokenize(sellerNorm),
  ];
  const fullHaystack = `${titleNorm} ${brandNorm} ${catNorm} ${locNorm} ${swatchNorm} ${silhouetteNorm} ${sizeNorm} ${fabricNorm} ${descNorm} ${sellerNorm}`;

  let score = 0;
  let matchedCount = 0;

  if (titleNorm.includes(normQuery)) {
    score += titleNorm.startsWith(normQuery) ? 55 : 40;
  }

  for (const qt of queryTokens) {
    let tokenScore = 0;

    const titleHit = tokenMatches(qt, titleTokens, titleNorm);
    if (titleHit === 'exact') tokenScore = Math.max(tokenScore, 34);
    else if (titleHit === 'prefix') tokenScore = Math.max(tokenScore, 24);
    else if (titleHit === 'fuzzy') tokenScore = Math.max(tokenScore, 14);

    const brandHit = tokenMatches(qt, brandTokens, brandNorm);
    if (brandHit) tokenScore = Math.max(tokenScore, brandHit === 'fuzzy' ? 14 : 28);

    if (catNorm.includes(qt) || silhouetteNorm.includes(qt)) {
      tokenScore = Math.max(tokenScore, 24);
    }
    if (swatchNorm.includes(qt)) tokenScore = Math.max(tokenScore, 20);
    if (locNorm.includes(qt)) tokenScore = Math.max(tokenScore, 18);
    if (sizeNorm === qt) tokenScore = Math.max(tokenScore, 16);
    if (fabricNorm.includes(qt) || sellerNorm.includes(qt)) tokenScore = Math.max(tokenScore, 14);
    if (descNorm.includes(qt)) tokenScore = Math.max(tokenScore, 10);

    if (tokenScore === 0) {
      const anyHit = tokenMatches(qt, allTokens, fullHaystack);
      if (anyHit) tokenScore = 9;
    }

    if (tokenScore > 0) {
      matchedCount += 1;
      score += tokenScore;
    }
  }

  // Require all query tokens (or >= 1 for multi-word only if exact phrase/high score)
  if (matchedCount < queryTokens.length) return 0;

  return score + product.popularity * 0.08;
}

export type FilterIntentSuggestion =
  | { type: 'query'; id: string; label: string; subtitle: string; query: string }
  | { type: 'category'; id: string; label: string; subtitle: string; category: Category }
  | { type: 'location'; id: string; label: string; subtitle: string; location: GhanaLocation }
  | { type: 'brand'; id: string; label: string; subtitle: string; brand: string }
  | { type: 'swatch'; id: string; label: string; subtitle: string; swatch: GarmentSwatch };

export interface SearchSuggestionsResult {
  intents: FilterIntentSuggestion[];
  products: Product[];
}

export function getSearchSuggestions(
  rawQuery: string,
  products: Product[],
  sellers: Seller[],
  recentSearches: string[]
): SearchSuggestionsResult {
  const activeProducts = products.filter((p) => p.active !== false && p.stock > 0);
  const norm = normalizeText(rawQuery);

  if (!norm) {
    const recentIntents: FilterIntentSuggestion[] = recentSearches.slice(0, 3).map((term) => ({
      type: 'query',
      id: `recent-${term}`,
      label: term,
      subtitle: 'Recent search',
      query: term,
    }));

    const fallbackTerms = ['Wrap dress', 'Denim jacket', 'Sneakers', 'Tote bag'];
    const trendingIntents: FilterIntentSuggestion[] = fallbackTerms
      .filter((t) => !recentSearches.some((r) => normalizeText(r) === normalizeText(t)))
      .slice(0, Math.max(2, 5 - recentIntents.length))
      .map((term) => ({
        type: 'query',
        id: `trend-${term}`,
        label: term,
        subtitle: 'Popular search',
        query: term,
      }));

    const topProducts = [...activeProducts]
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, 4);

    return {
      intents: [...recentIntents, ...trendingIntents],
      products: topProducts,
    };
  }

  const intents: FilterIntentSuggestion[] = [];

  for (const cat of CATEGORIES) {
    const catNorm = normalizeText(cat);
    if (catNorm.includes(norm) || tokenize(catNorm).some((t) => editDistance(norm, t) <= 1)) {
      const count = activeProducts.filter((p) => p.category === cat).length;
      intents.push({
        type: 'category',
        id: `cat-${cat}`,
        label: cat,
        subtitle: `${count} active listings`,
        category: cat,
      });
    }
  }

  const uniqueBrands = Array.from(
    new Set(activeProducts.map((p) => p.brand).filter((b) => b && b !== 'Local / Unbranded'))
  );
  for (const brand of uniqueBrands) {
    const bNorm = normalizeText(brand);
    if (bNorm.includes(norm) || editDistance(norm, bNorm) <= 1) {
      const count = activeProducts.filter((p) => p.brand === brand).length;
      intents.push({
        type: 'brand',
        id: `brand-${brand}`,
        label: brand,
        subtitle: `Brand · ${count} ${count === 1 ? 'find' : 'finds'}`,
        brand,
      });
    }
  }

  for (const sw of GARMENT_SWATCHES) {
    const sNorm = normalizeText(sw.name);
    if (sNorm.includes(norm) || tokenize(sNorm).some((t) => editDistance(norm, t) <= 1)) {
      intents.push({
        type: 'swatch',
        id: `swatch-${sw.id}`,
        label: sw.name,
        subtitle: 'Colour swatch filter',
        swatch: sw,
      });
    }
  }

  for (const loc of GHANA_LOCATIONS) {
    const lNorm = normalizeText(loc);
    if (lNorm.includes(norm) || editDistance(norm, lNorm) <= 1) {
      const count = activeProducts.filter((p) => p.location === loc).length;
      intents.push({
        type: 'location',
        id: `loc-${loc}`,
        label: loc,
        subtitle: `Ghana location · ${count} listings`,
        location: loc,
      });
    }
  }

  const scoredProducts = activeProducts
    .map((product) => {
      const seller = sellers.find((s) => s.id === product.sellerId);
      return { product, score: scoreSearchMatch(product, rawQuery, seller) };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((entry) => entry.product);

  return {
    intents: intents.slice(0, 4),
    products: scoredProducts,
  };
}

export function loadRecentSearches(allowed = true): string[] {
  if (!allowed) return [];
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveRecentSearch(term: string, allowed = true): string[] {
  if (!allowed) {
    clearRecentSearches();
    return [];
  }
  const cleaned = term.trim();
  if (cleaned.length < 2) return loadRecentSearches(allowed);
  const prev = loadRecentSearches(allowed);
  const next = [
    cleaned,
    ...prev.filter((item) => item.toLowerCase() !== cleaned.toLowerCase()),
  ].slice(0, MAX_RECENT_SEARCHES);
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return next;
}

export function clearRecentSearches(): string[] {
  try {
    localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // Ignore
  }
  return [];
}

export interface SimilarProductMatch {
  product: Product;
  score: number;
  reason: string;
}

/**
 * Weighted multi-signal "Similar to" ranking:
 * considers category, garment silhouette, gender, colour swatch family, size, price proximity, brand, and location.
 */
export function getSimilarProducts(
  target: Product,
  catalog: Product[],
  limit = 4
): SimilarProductMatch[] {
  const targetSwatch = findClosestSwatch(target.garmentArt.primaryColor);

  return catalog
    .filter((p) => p.id !== target.id && p.active !== false && p.stock > 0)
    .map((candidate) => {
      let score = 0;
      const reasons: string[] = [];

      if (candidate.category === target.category) {
        score += 34;
        reasons.push(candidate.category);
      }

      if (candidate.garmentArt.silhouette === target.garmentArt.silhouette) {
        score += 28;
        if (reasons.length === 0) reasons.push('Matching cut');
      }

      const candidateSwatch = findClosestSwatch(candidate.garmentArt.primaryColor);
      if (candidateSwatch.id === targetSwatch.id) {
        score += 18;
        reasons.push(`${candidateSwatch.name} tone`);
      }

      if (candidate.gender === target.gender) {
        score += 14;
      } else if (candidate.gender === 'Unisex' || target.gender === 'Unisex') {
        score += 7;
      }

      if (candidate.size === target.size) {
        score += 12;
        reasons.push(`Size ${candidate.size}`);
      }

      const priceDiffRatio = Math.abs(candidate.price - target.price) / Math.max(1, target.price);
      if (priceDiffRatio <= 0.25) {
        score += 14;
      } else if (priceDiffRatio <= 0.45) {
        score += 7;
      }

      if (
        candidate.brand &&
        candidate.brand !== 'Local / Unbranded' &&
        candidate.brand === target.brand
      ) {
        score += 12;
        reasons.push(candidate.brand);
      }

      if (candidate.location === target.location) {
        score += 8;
        if (reasons.length < 2) reasons.push(`In ${candidate.location}`);
      }

      score += candidate.popularity * 0.05;

      return {
        product: candidate,
        score,
        reason: reasons.slice(0, 2).join(' · ') || 'Similar thrift style',
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Generates personalized "Similar to what you viewed/saved" picks across multiple seed items.
 */
export function getRecommendationsForSeeds(
  seedProducts: Product[],
  catalog: Product[],
  excludeIds: Set<string>,
  limit = 4
): SimilarProductMatch[] {
  if (seedProducts.length === 0) return [];

  const aggregate = new Map<string, SimilarProductMatch>();

  for (const seed of seedProducts.slice(0, 5)) {
    const matches = getSimilarProducts(seed, catalog, 8);
    for (const m of matches) {
      if (excludeIds.has(m.product.id)) continue;
      const existing = aggregate.get(m.product.id);
      if (!existing || m.score > existing.score) {
        aggregate.set(m.product.id, {
          ...m,
          reason: `Similar to ${seed.title.split(' ').slice(0, 3).join(' ')}`,
        });
      }
    }
  }

  return Array.from(aggregate.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
