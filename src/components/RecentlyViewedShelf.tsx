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
    <section className={className} aria-label={title}>
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-brand-green shrink-0" aria-hidden="true" />
          <h2 className="font-display font-bold text-sm sm:text-base text-brand-ink">{title}</h2>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="min-h-[44px] sm:min-h-0 inline-flex items-center px-2 sm:px-0 text-xs font-semibold text-brand-muted hover:text-brand-green transition-colors cursor-pointer"
        >
          Clear history
        </button>
      </div>

      <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 sm:grid sm:grid-cols-3 md:grid-cols-6 sm:overflow-visible sm:pb-0">
        {items.slice(0, 6).map((item) => (
          <Link
            key={`recent-card-${item.id}`}
            to={`/product/${item.id}`}
            className="group w-36 shrink-0 sm:w-auto bg-brand-surface border border-brand-border hover:border-brand-green rounded-lg overflow-hidden transition-colors flex flex-col"
          >
            <div className="relative aspect-[4/3] bg-brand-stone overflow-hidden">
              <ProductMedia
                imageUrl={item.images?.[0] || item.imageUrl}
                garmentArt={item.garmentArt}
                title={item.title}
                className="group-hover:scale-[1.03] transition-transform duration-200"
              />
            </div>
            <div className="p-2 space-y-0.5">
              <p className="text-xs font-semibold text-brand-ink group-hover:text-brand-green truncate transition-colors">
                {item.title}
              </p>
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <span className="font-bold text-brand-green tabular-nums">
                  {formatCedi(item.price)}
                </span>
                <span className="text-brand-muted truncate">Size {item.size}</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
