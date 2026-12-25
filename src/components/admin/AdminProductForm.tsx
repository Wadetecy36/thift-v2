import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react';
import {
  calculateListingFinancials,
  formatMarginPercent,
  formatPesewasAsGhs,
  parseGhsToPesewas,
  pesewasToInputString,
} from '../../lib/inventoryMath';
import {
  CLOTH_CONDITION_GRADES,
  CONDITION_GRADE_META,
  conditionGradeToDbCondition,
  resolveProductConditionGrade,
} from '../../lib/conditionSystem';
import {
  MAX_LISTING_STOCK,
  VALID_DELIVERY_OPTIONS,
  VALID_GENDERS,
  VALID_GHANA_LOCATIONS,
  validateInventoryInput,
  type AdminInventoryItem,
  type DbCategory,
  type InventoryImageMutation,
  type ListingStatus,
  type SaveAdminProductInput,
} from '../../lib/supabase/inventory';
import { validateMediaFile } from '../../lib/media/client';
import { MAX_IMAGES_PER_LISTING } from '../../lib/supabase/storage';
import type {
  ClothConditionGrade,
  DeliveryOption,
  Gender,
  GhanaLocation,
} from '../../types/marketplace';

interface EditableImageSlot {
  key: string;
  kind: 'existing' | 'new';
  /** Existing DB row ID */
  id?: string;
  /** Existing Storage path */
  storagePath?: string;
  /** Display URL (signedUrl for existing, objectURL for new) */
  previewUrl: string | null;
  /** Newly selected file */
  file?: File;
}

interface AdminProductFormProps {
  categories: DbCategory[];
  editingItem?: AdminInventoryItem | null;
  currentUserUid: string;
  onSave: (
    input: SaveAdminProductInput,
    imageMutation: InventoryImageMutation<File>,
    editingId?: string
  ) => Promise<void>;
  onCancel: () => void;
}

export function AdminProductForm({
  categories,
  editingItem,
  currentUserUid,
  onSave,
  onCancel,
}: AdminProductFormProps) {
  const isEditing = Boolean(editingItem);
  const canUploadNewImages = !editingItem || editingItem.sellerId === currentUserUid;

  const [title, setTitle] = useState(editingItem?.title ?? '');
  const [description, setDescription] = useState(editingItem?.description ?? '');
  const [defects, setDefects] = useState(editingItem?.defects ?? '');
  const [categoryId, setCategoryId] = useState(
    editingItem?.categoryId ?? categories[0]?.id ?? ''
  );
  const [brand, setBrand] = useState(editingItem?.brand ?? '');
  const [size, setSize] = useState(editingItem?.size ?? '');
  const [conditionGrade, setConditionGrade] = useState<ClothConditionGrade>(
    editingItem ? resolveProductConditionGrade(editingItem) : 'Slight use'
  );
  const [gender, setGender] = useState<Gender>(editingItem?.gender ?? 'Unisex');
  const [location, setLocation] = useState<GhanaLocation>(editingItem?.location ?? 'Accra');
  const [deliveryOption, setDeliveryOption] = useState<DeliveryOption>(
    editingItem?.deliveryOption ?? 'Pickup & Rider Delivery'
  );
  const [negotiable, setNegotiable] = useState(editingItem?.negotiable ?? false);
  const [status, setStatus] = useState<ListingStatus>(editingItem?.status ?? 'draft');

  const [acquisitionCostText, setAcquisitionCostText] = useState(
    editingItem ? pesewasToInputString(editingItem.acquisitionCostPesewas) : '0'
  );
  const [cleaningCostText, setCleaningCostText] = useState(
    editingItem ? pesewasToInputString(editingItem.cleaningRepairCostPesewas) : '0'
  );
  const [sellingPriceText, setSellingPriceText] = useState(
    editingItem ? pesewasToInputString(editingItem.pricePesewas) : ''
  );
  const [previousPriceText, setPreviousPriceText] = useState(
    editingItem?.previousPricePesewas
      ? pesewasToInputString(editingItem.previousPricePesewas)
      : ''
  );
  const [stockText, setStockText] = useState(
    editingItem !== undefined && editingItem !== null ? String(editingItem.stock) : '1'
  );

  const [imageSlots, setImageSlots] = useState<EditableImageSlot[]>(() =>
    (editingItem?.images ?? []).map((img) => ({
      key: `existing-${img.id}`,
      kind: 'existing',
      id: img.id,
      storagePath: img.storagePath,
      previewUrl: img.signedUrl,
    }))
  );
  const [removedExisting, setRemovedExisting] = useState<{ id: string; storagePath: string }[]>(
    []
  );
  const [imageError, setImageError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const addFileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetKeyRef = useRef<string | null>(null);
  const createdObjectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    if (!categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  useEffect(() => {
    const urls = createdObjectUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  const parsedAcquisition = parseGhsToPesewas(acquisitionCostText);
  const parsedCleaning = parseGhsToPesewas(cleaningCostText);
  const parsedSelling = sellingPriceText.trim()
    ? parseGhsToPesewas(sellingPriceText)
    : 0;

  const financials = useMemo(
    () =>
      calculateListingFinancials({
        acquisitionCostPesewas: parsedAcquisition ?? 0,
        cleaningRepairCostPesewas: parsedCleaning ?? 0,
        sellingPricePesewas: parsedSelling ?? 0,
      }),
    [parsedAcquisition, parsedCleaning, parsedSelling]
  );

  const handleAddFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImageError(null);

    const remainingSlots = MAX_IMAGES_PER_LISTING - imageSlots.length;
    if (remainingSlots <= 0) {
      setImageError(`Maximum ${MAX_IMAGES_PER_LISTING} images allowed per product.`);
      return;
    }

    const nextSlots: EditableImageSlot[] = [];
    const errors: string[] = [];

    for (const file of Array.from(files)) {
      if (nextSlots.length >= remainingSlots) {
        errors.push(`Only ${MAX_IMAGES_PER_LISTING} images can be uploaded per product.`);
        break;
      }
      const err = validateMediaFile(file);
      if (err) {
        errors.push(err);
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      createdObjectUrlsRef.current.push(previewUrl);
      nextSlots.push({
        key: `new-${crypto.randomUUID()}`,
        kind: 'new',
        previewUrl,
        file,
      });
    }

    if (errors.length > 0) {
      setImageError(errors[0]);
    }
    if (nextSlots.length > 0) {
      setImageSlots((prev) => [...prev, ...nextSlots]);
    }
    if (addFileInputRef.current) {
      addFileInputRef.current.value = '';
    }
  };

  const handleReplaceFile = (files: FileList | null) => {
    const targetKey = replaceTargetKeyRef.current;
    replaceTargetKeyRef.current = null;
    if (!files || files.length === 0 || !targetKey) return;
    setImageError(null);

    const file = files[0];
    const err = validateMediaFile(file);
    if (err) {
      setImageError(err);
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    createdObjectUrlsRef.current.push(previewUrl);

    setImageSlots((prev) =>
      prev.map((slot) => {
        if (slot.key !== targetKey) return slot;
        if (slot.kind === 'existing' && slot.id && slot.storagePath) {
          setRemovedExisting((rem) => [
            ...rem,
            { id: slot.id!, storagePath: slot.storagePath! },
          ]);
        }
        return {
          key: `new-${crypto.randomUUID()}`,
          kind: 'new',
          previewUrl,
          file,
        };
      })
    );

    if (replaceInputRef.current) {
      replaceInputRef.current.value = '';
    }
  };

  const handleSetPrimary = (key: string) => {
    setImageSlots((prev) => {
      const idx = prev.findIndex((s) => s.key === key);
      if (idx <= 0) return prev;
      const target = prev[idx];
      return [target, ...prev.slice(0, idx), ...prev.slice(idx + 1)];
    });
  };

  const handleRemoveSlot = (key: string) => {
    setImageError(null);
    setImageSlots((prev) => {
      const target = prev.find((s) => s.key === key);
      if (target && target.kind === 'existing' && target.id && target.storagePath) {
        setRemovedExisting((rem) => [
          ...rem,
          { id: target.id!, storagePath: target.storagePath! },
        ]);
      }
      return prev.filter((s) => s.key !== key);
    });
  };

  const handleSubmit = async (overrideStatus?: ListingStatus) => {
    setSubmitError(null);
    setImageError(null);

    const nextStatus = overrideStatus ?? status;
    const acq = parseGhsToPesewas(acquisitionCostText);
    const clean = parseGhsToPesewas(cleaningCostText);
    const price = sellingPriceText.trim() ? parseGhsToPesewas(sellingPriceText) : null;
    const prevPrice = previousPriceText.trim() ? parseGhsToPesewas(previousPriceText) : null;
    const stock = /^\d+$/.test(stockText.trim()) ? Number(stockText.trim()) : -1;

    const parseErrors: Record<string, string> = {};
    if (acq === null) parseErrors.acquisitionCost = 'Enter a valid GHS amount (up to 2 decimals).';
    if (clean === null)
      parseErrors.cleaningRepairCost = 'Enter a valid GHS amount (up to 2 decimals).';
    if (price === null || price <= 0)
      parseErrors.price = 'Enter a valid selling price greater than GH₵ 0.00.';
    if (previousPriceText.trim() && prevPrice === null)
      parseErrors.previousPrice = 'Enter a valid GHS amount (up to 2 decimals).';

    const input: SaveAdminProductInput = {
      title,
      description,
      defects: defects.trim() || null,
      categoryId,
      gender,
      brand: brand.trim() || 'Local / Unbranded',
      size,
      condition: conditionGradeToDbCondition(conditionGrade),
      location,
      deliveryOption,
      negotiable,
      pricePesewas: price ?? 0,
      previousPricePesewas: prevPrice,
      acquisitionCostPesewas: acq ?? 0,
      cleaningRepairCostPesewas: clean ?? 0,
      stock,
      status: nextStatus,
      garmentArt: {
        silhouette: editingItem?.garmentArt?.silhouette ?? 'shirt',
        primaryColor: editingItem?.garmentArt?.primaryColor ?? '#2D4F3E',
        secondaryColor: editingItem?.garmentArt?.secondaryColor,
        accentColor: editingItem?.garmentArt?.accentColor,
        pattern: editingItem?.garmentArt?.pattern ?? 'solid',
        fabricNote: editingItem?.garmentArt?.fabricNote,
        conditionGrade,
      },
    };

    const schemaErrors = validateInventoryInput(input);
    const mergedErrors = { ...schemaErrors, ...parseErrors };
    setFieldErrors(mergedErrors);

    if (Object.keys(mergedErrors).length > 0) {
      setSubmitError('Please fix the highlighted fields before saving.');
      return;
    }

    const newFiles: File[] = [];
    const ordered = imageSlots.map((slot) => {
      if (slot.kind === 'existing') {
        return {
          kind: 'existing' as const,
          id: slot.id!,
          storagePath: slot.storagePath!,
        };
      }
      const idx = newFiles.length;
      newFiles.push(slot.file!);
      return {
        kind: 'new' as const,
        newFileIndex: idx,
      };
    });

    const imageMutation: InventoryImageMutation<File> = {
      ordered,
      newFiles,
      removed: removedExisting,
    };

    setSubmitting(true);
    try {
      await onSave(input, imageMutation, editingItem?.id);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit();
      }}
      noValidate
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-2 min-h-[40px] px-3 py-2 rounded-xl border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:bg-brand-stone transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to inventory
        </button>
        <div className="text-xs text-brand-muted font-mono">
          {isEditing ? `Editing ${editingItem?.id.slice(0, 8)}…` : 'New live Supabase listing'}
        </div>
      </div>

      {submitError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm text-brand-danger flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Basic Information */}
      <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="font-display font-bold text-lg text-brand-ink">Basic information</h2>
          <p className="text-xs text-brand-muted mt-0.5">
            Shown on the public THRIFTED storefront once published and in stock.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="prod-title" className="block text-xs font-semibold text-brand-ink mb-1">
              Product name *
            </label>
            <input
              id="prod-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Vintage Levi's Washed Denim Jacket"
              maxLength={160}
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3.5 py-2.5 text-sm text-brand-ink"
            />
            {fieldErrors.title && (
              <p className="text-xs text-brand-danger mt-1">{fieldErrors.title}</p>
            )}
          </div>

          <div className="md:col-span-2">
            <label htmlFor="prod-desc" className="block text-xs font-semibold text-brand-ink mb-1">
              Description *
            </label>
            <textarea
              id="prod-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe fabric, fit, measurements, wash/care details (minimum 15 characters)..."
              maxLength={5000}
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3.5 py-2.5 text-sm text-brand-ink"
            />
            {fieldErrors.description && (
              <p className="text-xs text-brand-danger mt-1">{fieldErrors.description}</p>
            )}
          </div>

          <div>
            <label htmlFor="prod-category" className="block text-xs font-semibold text-brand-ink mb-1">
              Category *
            </label>
            <select
              id="prod-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3.5 py-2.5 text-sm text-brand-ink"
            >
              {categories.length === 0 && <option value="">No categories loaded</option>}
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            {fieldErrors.categoryId && (
              <p className="text-xs text-brand-danger mt-1">{fieldErrors.categoryId}</p>
            )}
          </div>

          <div>
            <label htmlFor="prod-brand" className="block text-xs font-semibold text-brand-ink mb-1">
              Brand
            </label>
            <input
              id="prod-brand"
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g. Nike, Zara, or leave blank for Local / Unbranded"
              maxLength={120}
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3.5 py-2.5 text-sm text-brand-ink"
            />
            {fieldErrors.brand && (
              <p className="text-xs text-brand-danger mt-1">{fieldErrors.brand}</p>
            )}
          </div>

          <div>
            <label htmlFor="prod-size" className="block text-xs font-semibold text-brand-ink mb-1">
              Size *
            </label>
            <input
              id="prod-size"
              type="text"
              value={size}
              onChange={(e) => setSize(e.target.value)}
              placeholder="e.g. M, UK 10, EU 42, One Size"
              maxLength={32}
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3.5 py-2.5 text-sm text-brand-ink"
            />
            {fieldErrors.size && (
              <p className="text-xs text-brand-danger mt-1">{fieldErrors.size}</p>
            )}
          </div>

          <div>
            <label htmlFor="prod-condition" className="block text-xs font-semibold text-brand-ink mb-1">
              Cloth condition grade *
            </label>
            <select
              id="prod-condition"
              value={conditionGrade}
              onChange={(e) => setConditionGrade(e.target.value as ClothConditionGrade)}
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3.5 py-2.5 text-sm text-brand-ink"
            >
              {CLOTH_CONDITION_GRADES.map((g) => (
                <option key={g} value={g}>
                  {g} ({CONDITION_GRADE_META[g].stampCode}) — {CONDITION_GRADE_META[g].shortTag}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prod-gender" className="block text-xs font-semibold text-brand-ink mb-1">
              Gender / targeting *
            </label>
            <select
              id="prod-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as Gender)}
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3.5 py-2.5 text-sm text-brand-ink"
            >
              {VALID_GENDERS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prod-location" className="block text-xs font-semibold text-brand-ink mb-1">
              Location *
            </label>
            <select
              id="prod-location"
              value={location}
              onChange={(e) => setLocation(e.target.value as GhanaLocation)}
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3.5 py-2.5 text-sm text-brand-ink"
            >
              {VALID_GHANA_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prod-delivery" className="block text-xs font-semibold text-brand-ink mb-1">
              Delivery option *
            </label>
            <select
              id="prod-delivery"
              value={deliveryOption}
              onChange={(e) => setDeliveryOption(e.target.value as DeliveryOption)}
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3.5 py-2.5 text-sm text-brand-ink"
            >
              {VALID_DELIVERY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prod-status" className="block text-xs font-semibold text-brand-ink mb-1">
              Publication status
            </label>
            <select
              id="prod-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ListingStatus)}
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3.5 py-2.5 text-sm text-brand-ink"
            >
              <option value="draft">Draft (hidden from storefront)</option>
              <option value="published">Published (live when stock &gt; 0)</option>
              <option value="paused">Paused (temporarily hidden)</option>
              <option value="removed">Archived / Removed</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="prod-defects" className="block text-xs font-semibold text-brand-ink mb-1">
              Flaws / wear notes (optional)
            </label>
            <input
              id="prod-defects"
              type="text"
              value={defects}
              onChange={(e) => setDefects(e.target.value)}
              placeholder="e.g. Minor fade near left cuff"
              maxLength={2000}
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3.5 py-2.5 text-sm text-brand-ink"
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-2.5">
            <input
              id="prod-negotiable"
              type="checkbox"
              checked={negotiable}
              onChange={(e) => setNegotiable(e.target.checked)}
              className="w-4 h-4 accent-brand-green rounded"
            />
            <label htmlFor="prod-negotiable" className="text-sm text-brand-ink cursor-pointer">
              Allow buyer price offers (negotiable listing)
            </label>
          </div>
        </div>
      </section>

      {/* Commercial Information & Integer-Pesewa Profit Calculator */}
      <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="font-display font-bold text-lg text-brand-ink">
            Commercial information &amp; margin
          </h2>
          <p className="text-xs text-brand-muted mt-0.5">
            All amounts are saved in integer pesewas (GHS). Acquisition and cleaning costs are
            stored in the admin-only cost ledger and never exposed on the public storefront.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label htmlFor="prod-acq" className="block text-xs font-semibold text-brand-ink mb-1">
              Acquisition cost (GH₵)
            </label>
            <input
              id="prod-acq"
              type="text"
              inputMode="decimal"
              value={acquisitionCostText}
              onChange={(e) => setAcquisitionCostText(e.target.value)}
              placeholder="35.00"
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3 py-2.5 text-sm font-mono text-brand-ink"
            />
            {fieldErrors.acquisitionCost && (
              <p className="text-xs text-brand-danger mt-1">{fieldErrors.acquisitionCost}</p>
            )}
          </div>

          <div>
            <label htmlFor="prod-clean" className="block text-xs font-semibold text-brand-ink mb-1">
              Cleaning &amp; repair (GH₵)
            </label>
            <input
              id="prod-clean"
              type="text"
              inputMode="decimal"
              value={cleaningCostText}
              onChange={(e) => setCleaningCostText(e.target.value)}
              placeholder="5.00"
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3 py-2.5 text-sm font-mono text-brand-ink"
            />
            {fieldErrors.cleaningRepairCost && (
              <p className="text-xs text-brand-danger mt-1">{fieldErrors.cleaningRepairCost}</p>
            )}
          </div>

          <div>
            <label htmlFor="prod-price" className="block text-xs font-semibold text-brand-ink mb-1">
              Selling price (GH₵) *
            </label>
            <input
              id="prod-price"
              type="text"
              inputMode="decimal"
              value={sellingPriceText}
              onChange={(e) => setSellingPriceText(e.target.value)}
              placeholder="85.00"
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3 py-2.5 text-sm font-mono text-brand-ink"
            />
            {fieldErrors.price && (
              <p className="text-xs text-brand-danger mt-1">{fieldErrors.price}</p>
            )}
          </div>

          <div>
            <label htmlFor="prod-prev-price" className="block text-xs font-semibold text-brand-ink mb-1">
              Previous price (optional)
            </label>
            <input
              id="prod-prev-price"
              type="text"
              inputMode="decimal"
              value={previousPriceText}
              onChange={(e) => setPreviousPriceText(e.target.value)}
              placeholder="110.00"
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3 py-2.5 text-sm font-mono text-brand-ink"
            />
            {fieldErrors.previousPrice && (
              <p className="text-xs text-brand-danger mt-1">{fieldErrors.previousPrice}</p>
            )}
          </div>

          <div>
            <label htmlFor="prod-stock" className="block text-xs font-semibold text-brand-ink mb-1">
              Stock quantity (0–{MAX_LISTING_STOCK}) *
            </label>
            <input
              id="prod-stock"
              type="number"
              min={0}
              max={MAX_LISTING_STOCK}
              step={1}
              value={stockText}
              onChange={(e) => setStockText(e.target.value)}
              className="w-full rounded-xl border border-brand-border bg-brand-cream px-3 py-2.5 text-sm font-mono text-brand-ink"
            />
            {fieldErrors.stock && (
              <p className="text-xs text-brand-danger mt-1">{fieldErrors.stock}</p>
            )}
          </div>
        </div>

        {/* Live Unit Profit Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-brand-stone border border-brand-border p-4">
          <div>
            <div className="text-xs text-brand-muted">Total unit cost</div>
            <div className="font-display font-bold text-lg text-brand-ink tabular-nums mt-0.5">
              {formatPesewasAsGhs(financials.totalCostPesewas)}
            </div>
            <div className="text-[11px] text-brand-muted">
              Acquisition + cleaning/repair
            </div>
          </div>

          <div>
            <div className="text-xs text-brand-muted">Gross profit (per unit)</div>
            <div
              className={`font-display font-bold text-lg tabular-nums mt-0.5 ${
                financials.grossProfitPesewas < 0
                  ? 'text-brand-danger'
                  : financials.grossProfitPesewas > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-brand-ink'
              }`}
            >
              {formatPesewasAsGhs(financials.grossProfitPesewas)}
            </div>
            <div className="text-[11px] text-brand-muted">
              Selling price − total cost
            </div>
          </div>

          <div>
            <div className="text-xs text-brand-muted">Gross margin</div>
            <div
              className={`font-display font-bold text-lg tabular-nums mt-0.5 ${
                financials.grossMarginPercent !== null && financials.grossMarginPercent < 0
                  ? 'text-brand-danger'
                  : 'text-brand-green-dark'
              }`}
            >
              {formatMarginPercent(financials.grossMarginPercent)}
            </div>
            <div className="text-[11px] text-brand-muted">
              (Gross profit ÷ selling price) × 100
            </div>
          </div>
        </div>
      </section>

      {/* Product Images */}
      <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-brand-ink">
              Product images ({imageSlots.length}/{MAX_IMAGES_PER_LISTING})
            </h2>
            <p className="text-xs text-brand-muted mt-0.5">
              Upload JPEG, PNG, or WebP photos (up to 5 MiB each). The first image is the primary
              storefront thumbnail.
            </p>
          </div>
          {canUploadNewImages && imageSlots.length < MAX_IMAGES_PER_LISTING && (
            <button
              type="button"
              onClick={() => addFileInputRef.current?.click()}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-brand-green-soft text-brand-green-dark text-xs font-semibold hover:bg-brand-green hover:text-white transition-colors cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" aria-hidden="true" />
              Add images
            </button>
          )}
        </div>

        {!canUploadNewImages && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
            This listing belongs to seller UID{' '}
            <code className="font-mono">{editingItem?.sellerId}</code>. You can reorder or remove
            existing images, while new uploads are restricted to the listing owner&apos;s account.
          </div>
        )}

        <input
          ref={addFileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={(e) => handleAddFiles(e.target.files)}
          className="hidden"
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => handleReplaceFile(e.target.files)}
          className="hidden"
        />

        {imageError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs text-brand-danger flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{imageError}</span>
          </div>
        )}

        {imageSlots.length === 0 ? (
          <button
            type="button"
            disabled={!canUploadNewImages}
            onClick={() => addFileInputRef.current?.click()}
            className="w-full rounded-2xl border-2 border-dashed border-brand-border bg-brand-cream hover:border-brand-green py-10 px-4 flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ImagePlus className="w-7 h-7 text-brand-green" aria-hidden="true" />
            <span className="text-sm font-semibold text-brand-ink">
              Click to upload product photos
            </span>
            <span className="text-xs text-brand-muted">
              Up to {MAX_IMAGES_PER_LISTING} images · JPEG, PNG, or WebP
            </span>
          </button>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {imageSlots.map((slot, index) => {
              const isPrimary = index === 0;
              return (
                <div
                  key={slot.key}
                  className={`rounded-xl border overflow-hidden bg-brand-cream flex flex-col ${
                    isPrimary ? 'border-brand-green ring-2 ring-brand-green/20' : 'border-brand-border'
                  }`}
                >
                  <div className="relative aspect-[4/5] bg-brand-stone overflow-hidden">
                    {slot.previewUrl ? (
                      <img
                        src={slot.previewUrl}
                        alt={`Product photo ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-brand-muted px-2 text-center">
                        Stored image
                      </div>
                    )}
                    {isPrimary && (
                      <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand-green-dark text-brand-yellow text-[10px] font-semibold">
                        <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                        Primary
                      </span>
                    )}
                    {slot.kind === 'new' && (
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-brand-ink/80 text-white text-[10px] font-mono">
                        New
                      </span>
                    )}
                  </div>
                  <div className="p-2 flex items-center justify-between gap-1 bg-brand-surface border-t border-brand-border">
                    {!isPrimary ? (
                      <button
                        type="button"
                        onClick={() => handleSetPrimary(slot.key)}
                        className="text-[11px] font-semibold text-brand-green-dark hover:text-brand-green cursor-pointer px-1.5 py-1 rounded hover:bg-brand-green-soft"
                        title="Set as primary image"
                      >
                        Make primary
                      </button>
                    ) : (
                      <span className="text-[11px] text-brand-muted px-1">Cover</span>
                    )}
                    <div className="flex items-center gap-0.5">
                      {canUploadNewImages && (
                        <button
                          type="button"
                          onClick={() => {
                            replaceTargetKeyRef.current = slot.key;
                            replaceInputRef.current?.click();
                          }}
                          aria-label={`Replace image ${index + 1}`}
                          title="Replace image"
                          className="p-1.5 rounded text-brand-muted hover:text-brand-ink hover:bg-brand-stone cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveSlot(slot.key)}
                        aria-label={`Remove image ${index + 1}`}
                        title="Remove image"
                        className="p-1.5 rounded text-brand-muted hover:text-brand-danger hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Form Actions */}
      <div className="flex flex-wrap items-center justify-end gap-3 pb-4">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="min-h-[44px] px-5 py-2.5 rounded-xl border border-brand-border bg-brand-surface text-sm font-semibold text-brand-ink hover:bg-brand-stone transition-colors cursor-pointer disabled:opacity-50"
        >
          Cancel
        </button>
        {!isEditing && (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit('draft')}
            className="min-h-[44px] px-5 py-2.5 rounded-xl border border-brand-green text-brand-green-dark bg-brand-green-soft text-sm font-semibold hover:bg-brand-green hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            Save as draft
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          onClick={(e) => {
            if (!isEditing) {
              e.preventDefault();
              void handleSubmit('published');
            }
          }}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl bg-brand-green text-white text-sm font-semibold hover:bg-brand-green-dark transition-colors cursor-pointer disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Saving to Supabase…
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              {isEditing ? 'Save changes' : 'Save & publish'}
            </>
          )}
        </button>
      </div>
    </form>
  );
}
