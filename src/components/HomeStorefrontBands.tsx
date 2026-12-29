import { ArrowDown, ArrowRight, PackageCheck, Search, Tag, Truck } from 'lucide-react';
import { formatCedi } from '../lib/format';
import { Link } from '../lib/router';
import type { Product } from '../types/marketplace';
import { ProductMedia } from './ProductMedia';
import vintageHeroImg from '../assets/images/vintage_clothing_hero_1796550625723.webp';

interface V0HeroSectionProps {
  products: Product[];
  inStockCount: number;
  location: string;
  onShopArrivals: () => void;
  onJumpHowItWorks: () => void;
}

export function V0HeroSection({
  products,
  inStockCount,
  location,
  onShopArrivals,
  onJumpHowItWorks,
}: V0HeroSectionProps) {
  const withMedia = products.filter((p) => p.stock > 0 && (p.images?.[0] || p.imageUrl));
  const primaryPiece = withMedia[0] ?? products[0] ?? null;
  const secondaryPiece =
    withMedia.find((p) => p.id !== primaryPiece?.id) ??
    products.find((p) => p.id !== primaryPiece?.id) ??
    null;

  const prices = products.filter((p) => p.stock > 0 && p.price > 0).map((p) => p.price);
  const minPrice = prices.length > 0 ? Math.min(...prices) : 0;

  return (
    <section
      aria-labelledby="hero-heading"
      className="border-b-2 border-brand-border-strong bg-brand-cream"
    >
      <div className="mx-auto max-w-7xl grid items-center gap-8 px-4 pb-10 pt-7 sm:px-6 sm:pb-12 sm:pt-10 lg:grid-cols-12 lg:gap-6 lg:pb-12 lg:pt-11">
        {/* Left Editorial Copy */}
        <div className="lg:col-span-6">
          <p className="inline-flex items-center gap-2 rounded-full border-2 border-brand-border-strong bg-brand-mustard px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-brand-mustard-fg">
            <Tag className="w-3.5 h-3.5" aria-hidden="true" />
            Second-hand, first choice
          </p>

          <h1
            id="hero-heading"
            className="mt-4 text-balance font-display text-[2.5rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-brand-ink sm:text-[3.6rem] lg:text-[4rem]"
          >
            Good clothes.
            <br />
            <span className="relative isolate inline-block">
              Fair prices.
              <span
                aria-hidden="true"
                className="absolute inset-x-[-0.06em] bottom-[0.04em] -z-10 h-[0.38em] -rotate-1 bg-brand-mustard"
              />
            </span>
          </h1>

          <p className="mt-4 max-w-md text-pretty text-base font-medium leading-relaxed text-brand-ink/80 sm:text-lg">
            Pre-loved and vintage pieces across{' '}
            {location === 'All Ghana' ? 'Ghana' : location} — graded honestly
            from Thrift to Minted and priced in Ghana Cedis.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onShopArrivals}
              className="ui-btn-primary !h-12 !px-5 !text-[15px] !bg-brand-inverse !text-brand-inverse-fg !shadow-[var(--th-shadow-md)] hover:opacity-92 active:!translate-x-[3px] active:!translate-y-[3px] active:!shadow-none"
            >
              Shop new arrivals
              <ArrowDown className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onJumpHowItWorks}
              className="inline-flex h-12 items-center gap-2 rounded-lg px-2 text-[15px] font-bold text-brand-ink underline decoration-2 underline-offset-4 transition-colors hover:decoration-brand-mustard hover:decoration-[3px] cursor-pointer"
            >
              How it works
            </button>
          </div>

          <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-brand-muted">
            <span className="inline-flex items-center gap-1.5 text-brand-ink">
              <span
                className="inline-block w-2 h-2 rounded-full bg-brand-green"
                aria-hidden="true"
              />
              {inStockCount > 0
                ? `${inStockCount} ${inStockCount === 1 ? 'piece' : 'pieces'} in stock`
                : 'Fresh racks added regularly'}
            </span>
            {minPrice > 0 && (
              <>
                <span aria-hidden="true" className="text-brand-muted/50">
                  /
                </span>
                <span className="tabular-nums">From {formatCedi(minPrice)}</span>
              </>
            )}
            <span aria-hidden="true" className="text-brand-muted/50">
              /
            </span>
            <span>Cash on delivery</span>
          </p>
        </div>

        {/* Right Framed Green Drop Collage */}
        <div className="mx-auto w-full max-w-[26rem] lg:col-span-6 lg:max-w-none">
          <div className="relative h-[23rem] sm:h-[27.5rem] lg:h-[29rem]">
            {/* Market-green framed panel */}
            <div className="absolute inset-x-0 bottom-0 top-4 overflow-hidden rounded-xl border-2 border-brand-border-strong bg-brand-primary-surface shadow-[var(--th-shadow-md)]">
              <p className="absolute left-4 top-3.5 font-display text-xs font-extrabold uppercase tracking-[0.14em] text-brand-primary-surface-fg sm:left-5 sm:top-4 sm:text-sm">
                New drop
              </p>
              <div
                aria-hidden="true"
                className="kente-stripes absolute inset-x-0 bottom-0 h-3 border-t-2 border-brand-border-strong"
              />
            </div>

            {primaryPiece ? (
              <>
                {/* Rear/Right Polaroid */}
                <Link
                  to={`/product/${primaryPiece.id}`}
                  aria-label={`View ${primaryPiece.title}, ${formatCedi(primaryPiece.price)}`}
                  className="group absolute right-3 top-12 w-[54%] rotate-[2deg] rounded-lg border-2 border-brand-border-strong bg-brand-surface p-1.5 shadow-[var(--th-shadow-lg)] transition-transform duration-300 hover:rotate-0 sm:right-5 sm:top-14"
                >
                  <div className="relative aspect-[4/5] overflow-hidden rounded-[4px] bg-brand-stone">
                    <ProductMedia
                      imageUrl={primaryPiece.images?.[0] || primaryPiece.imageUrl}
                      garmentArt={primaryPiece.garmentArt}
                      title={primaryPiece.title}
                      loading="eager"
                      className="w-full h-full"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-1 pb-0.5 pt-1.5 text-[12px] sm:text-[13px] font-bold text-brand-ink">
                    <span className="truncate">{primaryPiece.brand || primaryPiece.title}</span>
                    <span className="shrink-0 font-display text-sm font-extrabold tabular-nums">
                      {formatCedi(primaryPiece.price)}
                    </span>
                  </div>
                </Link>

                {/* Front/Left Polaroid */}
                {secondaryPiece && (
                  <Link
                    to={`/product/${secondaryPiece.id}`}
                    aria-label={`View ${secondaryPiece.title}, ${formatCedi(secondaryPiece.price)}`}
                    className="group absolute bottom-7 left-2.5 w-[44%] -rotate-[3deg] rounded-lg border-2 border-brand-border-strong bg-brand-surface p-1.5 shadow-[var(--th-shadow-md)] transition-transform duration-300 hover:rotate-0 sm:left-4"
                  >
                    <div className="relative aspect-[4/5] overflow-hidden rounded-[4px] bg-brand-stone">
                      <ProductMedia
                        imageUrl={secondaryPiece.images?.[0] || secondaryPiece.imageUrl}
                        garmentArt={secondaryPiece.garmentArt}
                        title={secondaryPiece.title}
                        loading="eager"
                        className="w-full h-full"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 px-1 pb-0.5 pt-1.5 text-[12px] sm:text-[13px] font-bold text-brand-ink">
                      <span className="truncate">
                        {secondaryPiece.brand || secondaryPiece.title}
                      </span>
                      <span className="shrink-0 font-display text-sm font-extrabold tabular-nums">
                        {formatCedi(secondaryPiece.price)}
                      </span>
                    </div>
                  </Link>
                )}
              </>
            ) : (
              /* Fallback hero photo inside the green frame if live catalog is empty */
              <div className="absolute inset-x-4 top-11 bottom-7 rounded-lg border-2 border-brand-border-strong bg-brand-surface p-1.5 shadow-[var(--th-shadow-md)]">
                <img
                  src={vintageHeroImg}
                  alt="Curated rack of vintage and second-hand clothing"
                  width={1200}
                  height={670}
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  className="w-full h-full object-cover rounded-[4px]"
                />
              </div>
            )}

            {/* Floating Mustard Price Badge */}
            {minPrice > 0 && (
              <div className="absolute left-[38%] sm:left-[40%] top-0 -rotate-[7deg] rounded-full border-2 border-brand-border-strong bg-brand-mustard px-4 py-2 text-center shadow-[var(--th-shadow-sm)] sm:px-5 sm:py-2.5 pointer-events-none">
                <span className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-brand-mustard-fg">
                  From
                </span>
                <span className="block font-display text-lg font-extrabold leading-none text-brand-mustard-fg sm:text-xl tabular-nums">
                  {formatCedi(minPrice)}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

interface V0FeaturedCollectionBandProps {
  products: Product[];
  onShopDrop: (category: string) => void;
}

export function V0FeaturedCollectionBand({
  products,
  onShopDrop,
}: V0FeaturedCollectionBandProps) {
  const vintageItems = products.filter(
    (p) => p.stock > 0 && (p.category === 'Vintage' || /denim|jacket|jean/i.test(p.title))
  );
  const pool = vintageItems.length >= 3 ? vintageItems : products.filter((p) => p.stock > 0);
  const featured = pool.slice(0, 3);
  if (featured.length < 3) return null;

  const minFeaturedPrice = Math.min(...featured.map((p) => p.price));
  const dropCategory = vintageItems.length >= 3 ? 'Vintage' : 'All';

  return (
    <section
      aria-labelledby="featured-drop-heading"
      className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 sm:pt-16"
    >
      <div className="relative overflow-hidden rounded-xl border-2 border-brand-border-strong bg-brand-primary-surface text-brand-primary-surface-fg shadow-[var(--th-shadow-lg)]">
        <div
          className="kente-stripes h-3 border-b-2 border-brand-border-strong"
          aria-hidden="true"
        />

        <div className="grid items-center gap-8 px-5 py-8 sm:px-8 sm:py-9 lg:grid-cols-12 lg:gap-6 lg:px-10 lg:py-10">
          <div className="lg:col-span-5">
            <p className="inline-flex items-center gap-2 rounded-full border-2 border-brand-border-strong bg-brand-mustard px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-brand-mustard-fg">
              <Tag className="w-3.5 h-3.5" aria-hidden="true" />
              Featured collection
            </p>
            <h2
              id="featured-drop-heading"
              className="mt-4 font-display text-[2.2rem] sm:text-5xl font-extrabold leading-[0.95] tracking-[-0.03em]"
            >
              {dropCategory === 'Vintage' ? 'The Vintage Rack' : 'Fresh Rack Picks'}
            </h2>
            <p className="mt-4 max-w-sm text-[15px] sm:text-base font-medium leading-relaxed text-brand-primary-surface-fg/92">
              Three standout pieces from the live catalog, graded honestly and ready to wear — starting from{' '}
              <span className="font-extrabold tabular-nums">
                {formatCedi(minFeaturedPrice)}
              </span>
              .
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
              <button
                type="button"
                onClick={() => onShopDrop(dropCategory)}
                className="ui-btn-accent !h-12 !px-5 !text-[15px]"
              >
                Shop the drop
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <p className="text-sm font-bold text-brand-primary-surface-fg tabular-nums">
                {featured.length} pieces · from {formatCedi(minFeaturedPrice)}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <ul className="grid grid-cols-3 gap-2.5 sm:gap-4">
              {featured.map((product, index) => (
                <li
                  key={product.id}
                  className={
                    index === 1
                      ? 'sm:-translate-y-3'
                      : index === 2
                        ? 'sm:translate-y-3'
                        : ''
                  }
                >
                  <Link
                    to={`/product/${product.id}`}
                    aria-label={`View ${product.title}, ${formatCedi(product.price)}`}
                    className="group block w-full rounded-lg border-2 border-brand-border-strong bg-brand-surface p-1.5 text-left text-brand-ink shadow-[var(--th-shadow-sm)] transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-[var(--th-shadow-md)]"
                  >
                    <span className="relative block aspect-[4/5] w-full overflow-hidden rounded-[4px] bg-brand-stone">
                      <ProductMedia
                        imageUrl={product.images?.[0] || product.imageUrl}
                        garmentArt={product.garmentArt}
                        title={product.title}
                        loading="eager"
                        className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                      />
                      {product.size && (
                        <span className="absolute left-1.5 top-1.5 rounded border-2 border-brand-border-strong bg-brand-surface px-1.5 py-px text-[10px] font-extrabold text-brand-ink">
                          {product.size}
                        </span>
                      )}
                    </span>
                    <span className="block px-0.5 pb-0.5 pt-1.5">
                      <span className="block truncate text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.08em] text-brand-muted">
                        {product.brand || 'THRIFTED'}
                      </span>
                      <span className="mt-0.5 hidden font-display text-[14px] sm:text-[15px] font-extrabold leading-tight sm:line-clamp-2 text-brand-ink">
                        {product.title}
                      </span>
                      <span className="mt-0.5 block font-display text-sm sm:text-lg font-extrabold text-brand-ink tabular-nums">
                        {formatCedi(product.price)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

const HOW_IT_WORKS_STEPS = [
  {
    icon: Search,
    title: 'Find your fit',
    body: 'Filter by category, size, location or our 4-tier condition scale — Minted, Slight use, Worn, and Thrift.',
  },
  {
    icon: PackageCheck,
    title: 'Confirm your order',
    body: 'See the exact GH₵ price up front, negotiate eligible pieces with Make Offer, and place a cash-on-delivery order.',
  },
  {
    icon: Truck,
    title: 'Pick up or get it delivered',
    body: 'Coordinate rider delivery or local pickup in Accra, Madina, Osu, Kumasi, Takoradi, and Cape Coast.',
  },
];

export function V0HowItWorksBand() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-heading"
      className="mt-14 scroll-mt-[7.5rem] border-y-2 border-brand-border-strong bg-brand-inverse text-brand-inverse-fg sm:mt-16"
    >
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-brand-mustard">
              How THRIFTED works
            </p>
            <h2
              id="how-heading"
              className="mt-1.5 text-balance font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl"
            >
              Great finds, zero guesswork.
            </h2>
          </div>
          <p className="max-w-sm text-[15px] font-medium leading-relaxed text-brand-inverse-fg/80">
            Every listing shows real measurements, honest wear notes, and transparent pricing in Ghana Cedis.
          </p>
        </div>

        <ol className="mt-9 grid gap-8 sm:grid-cols-3 sm:gap-6">
          {HOW_IT_WORKS_STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <li
                key={step.title}
                className="border-t-2 border-brand-inverse-fg/20 pt-5 sm:pr-4"
              >
                <div className="flex items-center gap-3">
                  <span className="grid w-11 h-11 shrink-0 place-items-center rounded-lg border-2 border-brand-mustard bg-brand-mustard/15 text-brand-mustard">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand-mustard">
                    Step {index + 1}
                  </span>
                </div>
                <h3 className="mt-4 font-display text-xl font-extrabold tracking-[-0.015em]">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-[15px] font-medium leading-relaxed text-brand-inverse-fg/80">
                  {step.body}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

export function V0SellBand() {
  return (
    <section
      aria-labelledby="store-contact-heading"
      className="border-b-2 border-brand-border-strong bg-brand-mustard text-brand-mustard-fg"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-9 sm:px-6 sm:py-10 md:flex-row md:items-center md:justify-between md:gap-10">
        <div className="max-w-xl">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-brand-mustard-fg/80">
            THRIFTED Store
          </p>
          <h2
            id="store-contact-heading"
            className="mt-1.5 text-balance font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl"
          >
            Questions about fit or condition?
          </h2>
          <p className="mt-2.5 text-[15px] font-medium leading-relaxed text-brand-mustard-fg/85 sm:text-base">
            Every piece is from our own curated stock. Message our store for exact measurements, wear notes, or Cash on Delivery details.
          </p>
        </div>

        <div className="shrink-0 flex flex-col items-start md:items-end gap-2.5">
          <Link
            to="/messages"
            className="inline-flex h-12 items-center gap-2 rounded-lg border-2 border-[#1B1714] bg-[#1B1714] px-6 text-[15px] font-extrabold text-[#FBF6EA] shadow-[var(--th-shadow-paper)] transition-transform active:translate-x-[3px] active:translate-y-[3px] active:shadow-none hover:opacity-92"
          >
            Message our store
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <Link
            to="/shop"
            className="text-xs font-extrabold text-brand-mustard-fg underline decoration-2 underline-offset-4 hover:opacity-80 mt-0.5"
          >
            Browse full catalog
          </Link>
        </div>
      </div>
    </section>
  );
}
