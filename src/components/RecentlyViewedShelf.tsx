import { resolveProductConditionGrade } from '../lib/conditionSystem';
import { formatCedi } from '../lib/format';
import { Link } from '../lib/router';
import { Product } from '../types/marketplace';
import { ConditionBadge } from './ConditionBadge';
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
      className={`pt-6 border-t-2 border-brand-border space-y-4 ${className}`}
      aria-label={title}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display font-bold text-xl sm:text-2xl text-brand-ink">{title}</h2>
        <button
          type="button"
          onClick={onClear}
          className="text-xs font-bold text-brand-muted hover:text-brand-ink hover:underline transition-colors cursor-pointer"
        >
          Clear history
        </button>
      </div>

      <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1 sm:grid sm:grid-cols-3 md:grid-cols-6 sm:overflow-visible sm:pb-0">
        {items.slice(0, 6).map((item) => (
          <Link
            key={`recent-card-${item.id}`}
            to={`/product/${item.id}`}
            className="group w-36 shrink-0 sm:w-auto flex flex-col gap-2"
          >
            <div className="relative aspect-[4/5] rounded-xl bg-brand-surface-alt border-2 border-brand-border group-hover:border-brand-border-strong group-hover:shadow-[var(--th-shadow-sm)] overflow-hidden transition-[border-color,box-shadow] duration-150">
              <ProductMedia
                imageUrl={item.images?.[0] || item.imageUrl}
                garmentArt={item.garmentArt}
                title={item.title}
                className="w-full h-full group-hover:scale-[1.03] transition-transform duration-200"
              />
            </div>
            <div className="space-y-1 px-0.5">
              <p className="font-display font-bold text-xs text-brand-ink group-hover:underline decoration-brand-mustard decoration-2 underline-offset-2 truncate">
                {item.title}
              </p>
              <p className="text-xs font-sans font-extrabold text-brand-ink tabular-nums">
                {formatCedi(item.price)}
              </p>
              <div className="flex items-center justify-between gap-1 pt-0.5">
                <ConditionBadge grade={resolveProductConditionGrade(item)} size="xs" />
                <span className="text-[10px] font-mono font-bold text-brand-ink border border-brand-border-strong/50 rounded px-1 truncate">{item.size}</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
