import { useMemo, useState } from 'react';
import {
  Archive,
  Eye,
  EyeOff,
  Loader2,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ProductMedia } from '../ProductMedia';
import {
  calculateListingFinancials,
  formatMarginPercent,
  formatPesewasAsGhs,
} from '../../lib/inventoryMath';
import {
  MAX_LISTING_STOCK,
  type AdminInventoryItem,
  type DbCategory,
  type ListingStatus,
} from '../../lib/supabase/inventory';

type SortMode = 'newest' | 'oldest' | 'price_asc' | 'price_desc';
type AvailabilityFilter = 'all' | 'in_stock' | 'out_of_stock';
type StatusFilter = 'all' | ListingStatus;

interface AdminInventoryPanelProps {
  items: AdminInventoryItem[];
  categories: DbCategory[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onCreateNew: () => void;
  onEdit: (item: AdminInventoryItem) => void;
  onUpdateStock: (item: AdminInventoryItem, nextStock: number) => Promise<void>;
  onUpdateStatus: (item: AdminInventoryItem, nextStatus: ListingStatus) => Promise<void>;
  onDelete: (item: AdminInventoryItem) => Promise<void>;
}

const STATUS_BADGE_CLASSES: Record<ListingStatus, string> = {
  published: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  draft: 'bg-amber-50 text-amber-800 border-amber-200',
  paused: 'bg-slate-100 text-slate-700 border-slate-200',
  removed: 'bg-rose-50 text-brand-danger border-rose-200',
};

const STATUS_LABELS: Record<ListingStatus, string> = {
  published: 'Published',
  draft: 'Draft',
  paused: 'Paused',
  removed: 'Archived',
};

export function AdminInventoryPanel({
  items,
  categories,
  loading,
  error,
  onRefresh,
  onCreateNew,
  onEdit,
  onUpdateStock,
  onUpdateStatus,
  onDelete,
}: AdminInventoryPanelProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [inspectedItem, setInspectedItem] = useState<AdminInventoryItem | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<AdminInventoryItem | null>(null);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = items.filter((item) => {
      if (q) {
        const hay = `${item.title} ${item.brand} ${item.size} ${item.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (categoryFilter !== 'all' && item.categoryId !== categoryFilter) {
        return false;
      }
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      if (availabilityFilter === 'in_stock' && item.stock <= 0) {
        return false;
      }
      if (availabilityFilter === 'out_of_stock' && item.stock > 0) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'oldest') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortMode === 'price_asc') {
        return a.pricePesewas - b.pricePesewas;
      }
      if (sortMode === 'price_desc') {
        return b.pricePesewas - a.pricePesewas;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [items, searchTerm, categoryFilter, statusFilter, availabilityFilter, sortMode]);

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  const resetFilters = () => {
    setSearchTerm('');
    setCategoryFilter('all');
    setStatusFilter('all');
    setAvailabilityFilter('all');
    setSortMode('newest');
  };

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    categoryFilter !== 'all' ||
    statusFilter !== 'all' ||
    availabilityFilter !== 'all';

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="w-4 h-4 text-brand-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search products by name, brand, or size..."
              aria-label="Search inventory products"
              className="w-full rounded-xl border border-brand-border bg-brand-cream pl-9 pr-3 py-2 text-sm text-brand-ink"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:bg-brand-stone cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-brand-green text-white text-xs font-semibold hover:bg-brand-green-dark transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              New product
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-brand-border bg-brand-cream px-3 py-2 text-xs font-medium text-brand-ink"
          >
            <option value="all">All categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by publication status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="rounded-xl border border-brand-border bg-brand-cream px-3 py-2 text-xs font-medium text-brand-ink"
          >
            <option value="all">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="paused">Paused</option>
            <option value="removed">Archived</option>
          </select>

          <select
            aria-label="Filter by stock availability"
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value as AvailabilityFilter)}
            className="rounded-xl border border-brand-border bg-brand-cream px-3 py-2 text-xs font-medium text-brand-ink"
          >
            <option value="all">All availability</option>
            <option value="in_stock">In stock (&gt; 0)</option>
            <option value="out_of_stock">Out of stock (0)</option>
          </select>

          <select
            aria-label="Sort inventory"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="rounded-xl border border-brand-border bg-brand-cream px-3 py-2 text-xs font-medium text-brand-ink"
          >
            <option value="newest">Sort: Newest first</option>
            <option value="oldest">Sort: Oldest first</option>
            <option value="price_asc">Sort: Price low to high</option>
            <option value="price_desc">Sort: Price high to low</option>
          </select>
        </div>

        <div className="flex items-center justify-between text-xs text-brand-muted pt-0.5">
          <span>
            Showing <strong className="text-brand-ink">{filteredItems.length}</strong> of{' '}
            <strong className="text-brand-ink">{items.length}</strong> database listings
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-brand-green-dark font-semibold hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-brand-danger flex flex-wrap items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-brand-danger hover:bg-rose-100 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && items.length === 0 ? (
        <div className="bg-brand-surface border border-brand-border rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-6 h-6 text-brand-green animate-spin mx-auto" aria-hidden="true" />
          <p className="text-sm text-brand-muted">Loading live inventory from Supabase…</p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-brand-surface border border-brand-border rounded-2xl p-12 text-center space-y-3">
          <h3 className="font-display font-bold text-lg text-brand-ink">
            {items.length === 0 ? 'No products in Supabase yet' : 'No matching products'}
          </h3>
          <p className="text-sm text-brand-muted max-w-md mx-auto">
            {items.length === 0
              ? 'Create your first second-hand item, upload photos, enter acquisition & cleaning costs, and publish it straight to the THRIFTED storefront.'
              : 'Try adjusting your search query or filters.'}
          </p>
          <div className="pt-2">
            {items.length === 0 ? (
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-green text-white text-sm font-semibold hover:bg-brand-green-dark cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add first product
              </button>
            ) : (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-brand-border text-xs font-semibold text-brand-ink hover:bg-brand-stone cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-brand-surface border border-brand-border rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-brand-border bg-brand-cream text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Stock</th>
                  <th className="py-3 px-3 text-right">Total cost</th>
                  <th className="py-3 px-3 text-right">Selling price</th>
                  <th className="py-3 px-3 text-right">Gross profit</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border text-sm">
                {filteredItems.map((item) => {
                  const fin = calculateListingFinancials({
                    acquisitionCostPesewas: item.acquisitionCostPesewas,
                    cleaningRepairCostPesewas: item.cleaningRepairCostPesewas,
                    sellingPricePesewas: item.pricePesewas,
                  });
                  const isBusy = busyId === item.id;
                  const thumb = item.images[0]?.signedUrl ?? undefined;

                  return (
                    <tr key={item.id} className="hover:bg-brand-cream/60 transition-colors">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setInspectedItem(item)}
                          className="flex items-center gap-3 text-left group cursor-pointer"
                        >
                          <div className="w-12 h-14 rounded-lg overflow-hidden border border-brand-border shrink-0 bg-brand-stone">
                            <ProductMedia
                              imageUrl={thumb}
                              garmentArt={item.garmentArt}
                              title={item.title}
                              loading="lazy"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-brand-ink group-hover:text-brand-green truncate max-w-[240px]">
                              {item.title}
                            </div>
                            <div className="text-xs text-brand-muted truncate max-w-[240px]">
                              {item.brand} · Size {item.size} · {item.condition}
                            </div>
                          </div>
                        </button>
                      </td>

                      <td className="py-3 px-3 text-xs text-brand-ink whitespace-nowrap">
                        <div>{item.categoryName}</div>
                        <div className="text-brand-muted">{item.gender}</div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            STATUS_BADGE_CLASSES[item.status]
                          }`}
                        >
                          {STATUS_LABELS[item.status]}
                        </span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 rounded-lg border border-brand-border bg-brand-cream px-1 py-0.5">
                          <button
                            type="button"
                            disabled={isBusy || item.stock <= 0}
                            onClick={() =>
                              void runAction(item.id, () => onUpdateStock(item, item.stock - 1))
                            }
                            aria-label={`Decrease stock for ${item.title}`}
                            className="p-1 rounded hover:bg-brand-surface text-brand-ink disabled:opacity-35 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span
                            className={`min-w-[1.75rem] text-center font-mono text-xs font-semibold ${
                              item.stock === 0 ? 'text-brand-danger' : 'text-brand-ink'
                            }`}
                          >
                            {item.stock}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy || item.stock >= MAX_LISTING_STOCK}
                            onClick={() =>
                              void runAction(item.id, () => onUpdateStock(item, item.stock + 1))
                            }
                            aria-label={`Increase stock for ${item.title}`}
                            className="p-1 rounded hover:bg-brand-surface text-brand-ink disabled:opacity-35 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono text-xs text-brand-muted whitespace-nowrap">
                        {formatPesewasAsGhs(fin.totalCostPesewas)}
                      </td>

                      <td className="py-3 px-3 text-right font-mono text-xs font-semibold text-brand-ink whitespace-nowrap">
                        {formatPesewasAsGhs(item.pricePesewas)}
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div
                          className={`font-mono text-xs font-semibold ${
                            fin.grossProfitPesewas < 0
                              ? 'text-brand-danger'
                              : fin.grossProfitPesewas > 0
                                ? 'text-emerald-700'
                                : 'text-brand-ink'
                          }`}
                        >
                          {formatPesewasAsGhs(fin.grossProfitPesewas)}
                        </div>
                        <div className="text-[11px] font-mono text-brand-muted">
                          {formatMarginPercent(fin.grossMarginPercent)}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void runAction(item.id, () =>
                                onUpdateStatus(
                                  item,
                                  item.status === 'published' ? 'paused' : 'published'
                                )
                              )
                            }
                            title={
                              item.status === 'published'
                                ? 'Unpublish (pause)'
                                : 'Publish to storefront'
                            }
                            aria-label={
                              item.status === 'published'
                                ? `Unpublish ${item.title}`
                                : `Publish ${item.title}`
                            }
                            className="p-2 rounded-lg text-brand-muted hover:text-brand-green hover:bg-brand-green-soft cursor-pointer disabled:opacity-40"
                          >
                            {item.status === 'published' ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onEdit(item)}
                            title="Edit product"
                            aria-label={`Edit ${item.title}`}
                            className="p-2 rounded-lg text-brand-muted hover:text-brand-ink hover:bg-brand-stone cursor-pointer disabled:opacity-40"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {item.status !== 'removed' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void runAction(item.id, () => onUpdateStatus(item, 'removed'))
                              }
                              title="Archive product"
                              aria-label={`Archive ${item.title}`}
                              className="p-2 rounded-lg text-brand-muted hover:text-amber-700 hover:bg-amber-50 cursor-pointer disabled:opacity-40"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteItem(item)}
                            title="Delete permanently"
                            aria-label={`Delete ${item.title}`}
                            className="p-2 rounded-lg text-brand-muted hover:text-brand-danger hover:bg-rose-50 cursor-pointer disabled:opacity-40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Product Detail Inspector Modal */}
      {inspectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="inspect-product-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-ink/50"
          onClick={() => setInspectedItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-brand-surface border border-brand-border rounded-2xl p-6 space-y-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                    STATUS_BADGE_CLASSES[inspectedItem.status]
                  }`}
                >
                  {STATUS_LABELS[inspectedItem.status]}
                </span>
                <h3
                  id="inspect-product-title"
                  className="font-display font-bold text-xl text-brand-ink mt-2"
                >
                  {inspectedItem.title}
                </h3>
                <p className="text-xs text-brand-muted font-mono mt-0.5">{inspectedItem.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedItem(null)}
                aria-label="Close product details"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-brand-stone cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {inspectedItem.images.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {inspectedItem.images.map((img, i) => (
                  <div
                    key={img.id}
                    className="aspect-[4/5] rounded-lg overflow-hidden border border-brand-border bg-brand-stone"
                  >
                    {img.signedUrl ? (
                      <img
                        src={img.signedUrl}
                        alt={`${inspectedItem.title} photo ${i + 1}`}
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                  </div>
                ))}
              </div>
            )}

            <p className="text-sm text-brand-ink leading-relaxed whitespace-pre-line">
              {inspectedItem.description}
            </p>
            {inspectedItem.defects && (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                <strong>Wear / flaws note:</strong> {inspectedItem.defects}
              </p>
            )}

            {(() => {
              const fin = calculateListingFinancials({
                acquisitionCostPesewas: inspectedItem.acquisitionCostPesewas,
                cleaningRepairCostPesewas: inspectedItem.cleaningRepairCostPesewas,
                sellingPricePesewas: inspectedItem.pricePesewas,
              });
              return (
                <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl bg-brand-cream border border-brand-border p-3">
                    <dt className="text-brand-muted">Acquisition cost</dt>
                    <dd className="font-mono font-semibold text-brand-ink mt-1">
                      {formatPesewasAsGhs(fin.acquisitionCostPesewas)}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-brand-cream border border-brand-border p-3">
                    <dt className="text-brand-muted">Cleaning / repair</dt>
                    <dd className="font-mono font-semibold text-brand-ink mt-1">
                      {formatPesewasAsGhs(fin.cleaningRepairCostPesewas)}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-brand-cream border border-brand-border p-3">
                    <dt className="text-brand-muted">Total cost</dt>
                    <dd className="font-mono font-semibold text-brand-ink mt-1">
                      {formatPesewasAsGhs(fin.totalCostPesewas)}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-brand-cream border border-brand-border p-3">
                    <dt className="text-brand-muted">Selling price</dt>
                    <dd className="font-mono font-semibold text-brand-ink mt-1">
                      {formatPesewasAsGhs(fin.sellingPricePesewas)}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-brand-cream border border-brand-border p-3">
                    <dt className="text-brand-muted">Gross profit</dt>
                    <dd className="font-mono font-semibold text-emerald-700 mt-1">
                      {formatPesewasAsGhs(fin.grossProfitPesewas)}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-brand-cream border border-brand-border p-3">
                    <dt className="text-brand-muted">Gross margin</dt>
                    <dd className="font-mono font-semibold text-brand-green-dark mt-1">
                      {formatMarginPercent(fin.grossMarginPercent)}
                    </dd>
                  </div>
                </dl>
              );
            })()}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-brand-muted border-t border-brand-border pt-4">
              <span>
                {inspectedItem.categoryName} · {inspectedItem.gender} · Size {inspectedItem.size} ·{' '}
                {inspectedItem.location} · Stock: {inspectedItem.stock}
              </span>
              <button
                type="button"
                onClick={() => {
                  const target = inspectedItem;
                  setInspectedItem(null);
                  onEdit(target);
                }}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-brand-green text-white font-semibold hover:bg-brand-green-dark cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                Edit product
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Permanent Delete Modal */}
      {confirmDeleteItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-product-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-ink/50"
          onClick={() => setConfirmDeleteItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-brand-surface border border-brand-border rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <h3 id="delete-product-title" className="font-display font-bold text-lg text-brand-ink">
              Delete product permanently?
            </h3>
            <p className="text-sm text-brand-muted leading-relaxed">
              This will permanently remove <strong className="text-brand-ink">{confirmDeleteItem.title}</strong>, its
              internal cost record, and {confirmDeleteItem.images.length} stored image file(s) from
              Supabase Storage. If you only want to hide it from the storefront, archive it instead.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-brand-border text-xs font-semibold text-brand-ink hover:bg-brand-stone cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === confirmDeleteItem.id}
                onClick={() => {
                  const target = confirmDeleteItem;
                  void runAction(target.id, async () => {
                    await onDelete(target);
                    setConfirmDeleteItem(null);
                  });
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-brand-danger text-white text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {busyId === confirmDeleteItem.id ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
