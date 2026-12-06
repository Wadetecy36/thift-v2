import { Clock } from 'lucide-react';
import { formatCedi } from '../lib/format';
import { Link } from '../lib/router';
import { Product } from '../types/marketplace';
import { ProductMedia } from './ProductMedia';

interface RecentlyViewedShelfProps {
  items: Product[];
  onClear: () => void;
  title?: string;
  className?: string;
}

export function RecentlyViewedShelf({
  items,
  onClear,
  title = 'Recently viewed',
  className = '',
}: RecentlyViewedShelfProps) {
  if (items.length === 0) return null;

  return (
    <section
      className={`bg-brand-surface border border-brand-border rounded-2xl p-4 sm:p-5 ${className}`}
      aria-label={title}
    >
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <div className="inline-flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-brand-green-soft text-brand-green-dark dark:text-violet-300 inline-flex items-center justify-center">
            <Clock className="w-4 h-4" aria-hidden="true" />
          </span>
          <h2 className="font-display font-bold text-base sm:text-lg text-brand-ink">{title}</h2>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="min-h-[36px] sm:min-h-0 inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold text-brand-muted hover:text-brand-orange hover:bg-brand-cream transition-colors cursor-pointer"
        >
          Clear
        </button>
      </div>

      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 sm:grid sm:grid-cols-3 md:grid-cols-6 sm:overflow-visible sm:pb-0">
        {items.slice(0, 6).map((item) => (
          <Link
            key={`recent-card-${item.id}`}
            to={`/product/${item.id}`}
            className="group w-36 shrink-0 sm:w-auto flex flex-col rounded-xl bg-brand-cream/70 border border-brand-border/70 hover:border-brand-green overflow-hidden transition-all"
          >
            <div className="relative aspect-[4/4.5] bg-brand-stone overflow-hidden">
              <ProductMedia
                imageUrl={item.images?.[0] || item.imageUrl}
                garmentArt={item.garmentArt}
                title={item.title}
                className="w-full h-full group-hover:scale-[1.04] transition-transform duration-200"
              />
            </div>
            <div className="p-2 space-y-0.5">
              <p className="text-xs font-extrabold text-brand-green dark:text-violet-300 tabular-nums">
                {formatCedi(item.price)}
              </p>
              <p className="text-xs font-medium text-brand-ink group-hover:text-brand-green truncate transition-colors">
                {item.title}
              </p>
              <p className="text-[11px] text-brand-muted truncate">Size {item.size}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
