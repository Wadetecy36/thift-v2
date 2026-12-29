import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, ImagePlus, Lock, Palette, Search, Star, Upload, X } from 'lucide-react';
import {
  CATEGORIES,
  GENDERS,
  GHANA_LOCATIONS,
  SIZES,
} from '../data/mockData';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { useSellerAuthorization } from '../hooks/useSellerAuthorization';
import { resolveSellerRouteDecision } from '../lib/supabase/seller';
import {
  conditionGradeToDbCondition,
  resolveProductConditionGrade,
} from '../lib/conditionSystem';
import { Link, useRouter } from '../lib/router';
import type { InventoryImageMutation } from '../lib/supabase/inventory';
import { ghsAmountToPesewas } from '../lib/supabase/sellerListings';
import { validateMediaFile } from '../lib/media/client';
import { findClosestSwatch, GARMENT_SWATCHES, isLightSwatch } from '../lib/swatches';
import {
  Category,
  ClothConditionGrade,
  DeliveryOption,
  GarmentArtSpec,
  GarmentSilhouette,
  Gender,
  GhanaLocation,
} from '../types/marketplace';
import { ConditionGradePicker } from '../components/ConditionBadge';
import { GarmentStudioSvg } from '../components/ProductMedia';
import { EmptyStateCard, PageHeader, StatusTag } from '../components/ui/Primitives';

const MAX_PHOTOS = 5;
const MAX_DIMENSION = 1080;

type EditablePhotoItem =
  | {
      key: string;
      kind: 'existing';
      previewUrl: string;
      imageId?: string;
      storagePath?: string;
    }
  | {
      key: string;
      kind: 'new';
      previewUrl: string;
      file: File;
    };

const SILHOUETTE_OPTIONS: { value: GarmentSilhouette; label: string }[] = [
  { value: 'shirt', label: 'Shirt / Top' },
  { value: 'tshirt', label: 'T-Shirt' },
  { value: 'jacket', label: 'Jacket / Outerwear' },
  { value: 'hoodie', label: 'Hoodie' },
  { value: 'dress', label: 'Dress' },
  { value: 'skirt', label: 'Skirt' },
  { value: 'trousers', label: 'Trousers / Jeans' },
  { value: 'shorts', label: 'Shorts' },
  { value: 'sneakers', label: 'Sneakers' },
  { value: 'loafers', label: 'Loafers / Flats' },
  { value: 'sandals', label: 'Sandals' },
  { value: 'bag', label: 'Handbag / Satchel' },
  { value: 'tote', label: 'Tote Bag' },
  { value: 'backpack', label: 'Backpack' },
  { value: 'cap', label: 'Cap / Hat' },
  { value: 'sunglasses', label: 'Sunglasses' },
  { value: 'belt', label: 'Belt' },
  { value: 'jersey', label: 'Sports Jersey' },
];

const PATTERN_OPTIONS: { value: NonNullable<GarmentArtSpec['pattern']>; label: string }[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'striped', label: 'Striped' },
  { value: 'colorblock', label: 'Colorblock' },
  { value: 'plaid', label: 'Plaid' },
  { value: 'ribbed', label: 'Ribbed' },
];

async function compressImageFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });

    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.drawImage(img, 0, 0, width, height);
    const webp = canvas.toDataURL('image/webp', 0.82);
    if (webp.startsWith('data:image/webp')) return webp;
    return canvas.toDataURL('image/jpeg', 0.84);
  } catch {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Failed to read image'));
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function AddProductPage({ editingProductId }: { editingProductId?: string }) {
  const {
    addSellerProduct,
    updateSellerProduct,
    getProductById,
    getSellerListingImages,
    catalogSource,
    catalogLoading,
    sellerListingsLoading,
    user,
  } = useMarketplace();
  const { user: firebaseUser, loading: authLoading, profile: firebaseProfile } = useFirebaseAuth();
  const {
    status: sellerStatus,
    errorMessage: sellerAuthError,
    refresh: refreshSellerAuth,
  } = useSellerAuthorization();
  const { navigate } = useRouter();

  const existingProduct = editingProductId ? getProductById(editingProductId) : undefined;
  const isEditing = Boolean(editingProductId);
  const defaultLocation: GhanaLocation =
    (firebaseProfile?.default_location as GhanaLocation | undefined) ||
    user?.location ||
    'Accra';

  const [title, setTitle] = useState(existingProduct?.title || '');
  const [description, setDescription] = useState(existingProduct?.description || '');
  const [defects, setDefects] = useState(existingProduct?.defects || '');
  const [category, setCategory] = useState<Category>(
    existingProduct?.category || "Women's Clothing"
  );
  const [gender, setGender] = useState<Gender>(existingProduct?.gender || 'Women');
  const [brand, setBrand] = useState(existingProduct?.brand || '');
  const [price, setPrice] = useState(existingProduct ? String(existingProduct.price) : '');
  const [previousPrice, setPreviousPrice] = useState(
    existingProduct?.previousPrice ? String(existingProduct.previousPrice) : ''
  );
  const [conditionGrade, setConditionGrade] = useState<ClothConditionGrade>(
    existingProduct ? resolveProductConditionGrade(existingProduct) : 'Slight use'
  );
  const [size, setSize] = useState(existingProduct?.size || 'M');
  const [location, setLocation] = useState<GhanaLocation>(
    existingProduct?.location || defaultLocation
  );
  const [stock, setStock] = useState(existingProduct ? String(Math.max(1, existingProduct.stock)) : '1');
  const [negotiable, setNegotiable] = useState(existingProduct?.negotiable ?? true);
  const [deliveryOption, setDeliveryOption] = useState<DeliveryOption>(
    existingProduct?.deliveryOption || 'Pickup & Rider Delivery'
  );
  const [photoItems, setPhotoItems] = useState<EditablePhotoItem[]>([]);
  const [removedImages, setRemovedImages] = useState<{ id: string; storagePath: string }[]>([]);
  const [activePreviewIndex, setActivePreviewIndex] = useState(0);
  const [previewTab, setPreviewTab] = useState<'photos' | 'swatch'>(() =>
    existingProduct && (existingProduct.images?.length || existingProduct.imageUrl) ? 'photos' : 'swatch'
  );
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [silhouette, setSilhouette] = useState<GarmentSilhouette>(
    existingProduct?.garmentArt.silhouette || 'shirt'
  );
  const [colorHex, setColorHex] = useState(
    existingProduct?.garmentArt.primaryColor || '#2D4F3E'
  );
  const [secondaryHex, setSecondaryHex] = useState<string>(
    existingProduct?.garmentArt.secondaryColor || ''
  );
  const [pattern, setPattern] = useState<NonNullable<GarmentArtSpec['pattern']>>(
    existingProduct?.garmentArt.pattern || 'solid'
  );
  const [fabricNote, setFabricNote] = useState(
    existingProduct?.garmentArt.fabricNote || ''
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const hydratedTargetRef = useRef<string | null>(null);

  // Sync form state whenever navigating between /seller/add and /seller/edit/:id
  useEffect(() => {
    if (!editingProductId) {
      if (hydratedTargetRef.current !== 'create') {
        hydratedTargetRef.current = 'create';
        setTitle('');
        setDescription('');
        setDefects('');
        setCategory("Women's Clothing");
        setGender('Women');
        setBrand('');
        setPrice('');
        setPreviousPrice('');
        setConditionGrade('Slight use');
        setSize('M');
        setLocation(defaultLocation);
        setStock('1');
        setNegotiable(true);
        setDeliveryOption('Pickup & Rider Delivery');
        setPhotoItems([]);
        setRemovedImages([]);
        setActivePreviewIndex(0);
        setPreviewTab('swatch');
        setSilhouette('shirt');
        setColorHex('#2D4F3E');
        setSecondaryHex('');
        setPattern('solid');
        setFabricNote('');
        setErrors({});
        setSubmitError(null);
      }
      return;
    }

    const target = getProductById(editingProductId);
    if (!target) return;

    const storedMeta = getSellerListingImages(target.id);
    const hydrationKey = `${target.id}:${storedMeta.map((m) => m.id).join(',')}`;
    if (hydratedTargetRef.current === hydrationKey) return;
    hydratedTargetRef.current = hydrationKey;

    setTitle(target.title);
    setDescription(target.description);
    setDefects(target.defects || '');
    setCategory(target.category);
    setGender(target.gender);
    setBrand(target.brand);
    setPrice(String(target.price));
    setPreviousPrice(target.previousPrice ? String(target.previousPrice) : '');
    setConditionGrade(resolveProductConditionGrade(target));
    setSize(target.size);
    setLocation(target.location);
    setStock(String(Math.max(1, target.stock)));
    setNegotiable(target.negotiable);
    setDeliveryOption(target.deliveryOption);

    const initialItems: EditablePhotoItem[] =
      storedMeta.length > 0
        ? storedMeta
            .map((img) => ({
              key: `existing-${img.id}`,
              kind: 'existing' as const,
              previewUrl: img.signedUrl || '',
              imageId: img.id,
              storagePath: img.storagePath,
            }))
            .filter((item) => Boolean(item.previewUrl))
        : (target.images && target.images.length > 0
            ? target.images
            : target.imageUrl
              ? [target.imageUrl]
              : []
          ).map((url, idx) => ({
            key: `existing-${idx}-${url.slice(0, 16)}`,
            kind: 'existing' as const,
            previewUrl: url,
          }));

    setPhotoItems(initialItems);
    setRemovedImages([]);
    setActivePreviewIndex(0);
    setPreviewTab(initialItems.length > 0 ? 'photos' : 'swatch');
    setSilhouette(target.garmentArt.silhouette);
    setColorHex(target.garmentArt.primaryColor);
    setSecondaryHex(target.garmentArt.secondaryColor || '');
    setPattern(target.garmentArt.pattern || 'solid');
    setFabricNote(target.garmentArt.fabricNote || '');
    setErrors({});
    setSubmitError(null);
  }, [editingProductId, getProductById, getSellerListingImages, defaultLocation]);

  if (
    catalogSource === 'supabase' &&
    (authLoading || (isEditing && !existingProduct && (catalogLoading || sellerListingsLoading)))
  ) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center space-y-3">
        <p role="status" className="text-sm font-medium text-brand-muted">
          Loading listing editor...
        </p>
      </div>
    );
  }

  const returnTarget = editingProductId
    ? `/seller/edit/${encodeURIComponent(editingProductId)}`
    : '/seller/add';
  const sellerDecision = resolveSellerRouteDecision({
    authLoading,
    user: firebaseUser,
    sellerStatus,
    errorMessage: sellerAuthError,
    returnTarget,
  });

  if (sellerDecision.kind === 'loading') {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center">
        <p role="status" className="text-sm font-medium text-brand-muted">
          Verifying store-management permissions…
        </p>
      </div>
    );
  }

  if (sellerDecision.kind === 'redirect-login') {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14">
        <EmptyStateCard
          icon={Lock}
          title="Store inventory access"
          description="Sign in with the authorised store account to publish or edit THRIFTED listings."
          primaryAction={{ label: 'Sign in to continue', to: sellerDecision.target }}
          secondaryAction={{ label: 'Browse marketplace', to: '/shop' }}
        />
      </div>
    );
  }

  if (sellerDecision.kind === 'error') {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14 space-y-4">
        <EmptyStateCard
          icon={Lock}
          tone="danger"
          title="Permission check unavailable"
          description={sellerDecision.message}
          primaryAction={{ label: 'Browse marketplace', to: '/shop' }}
        />
        <div className="text-center">
          <button type="button" onClick={refreshSellerAuth} className="ui-btn-secondary">
            Retry verification
          </button>
        </div>
      </div>
    );
  }

  if (sellerDecision.kind === 'denied') {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14">
        <EmptyStateCard
          icon={Lock}
          tone="danger"
          title="Store management restricted"
          description="THRIFTED currently sells its own curated inventory. Public listing creation is disabled, and only the authorised store account can publish or edit items."
          primaryAction={{ label: 'Browse marketplace', to: '/shop' }}
          secondaryAction={{ label: 'Message our store', to: '/messages' }}
        />
      </div>
    );
  }

  if (isEditing && !existingProduct) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14">
        <EmptyStateCard
          icon={Search}
          tone="neutral"
          title="Listing not found"
          description="This listing could not be found or may have been deleted from your Seller Dashboard."
          primaryAction={{ label: 'Back to seller dashboard', to: '/seller/dashboard' }}
        />
      </div>
    );
  }

  if (
    catalogSource === 'supabase' &&
    isEditing &&
    existingProduct &&
    firebaseUser &&
    existingProduct.sellerId !== firebaseUser.uid
  ) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14">
        <EmptyStateCard
          icon={AlertCircle}
          tone="danger"
          title="Access denied"
          description="You can only edit listings published by your own seller account."
          primaryAction={{ label: 'Back to seller dashboard', to: '/seller/dashboard' }}
        />
      </div>
    );
  }

  const matchedSwatch = findClosestSwatch(colorHex);
  const resolvedSecondary = secondaryHex || matchedSwatch.secondaryHex;
  const resolvedAccent = matchedSwatch.accentHex;

  const studioGarmentArt: GarmentArtSpec = {
    silhouette,
    primaryColor: colorHex,
    secondaryColor: resolvedSecondary,
    accentColor: resolvedAccent,
    pattern,
    fabricNote: fabricNote.trim() || undefined,
  };

  const processFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const validImages: File[] = [];
    let firstRejection: string | null = null;
    for (const file of files) {
      const validationError = validateMediaFile(file);
      if (validationError) {
        if (!firstRejection) firstRejection = validationError;
      } else {
        validImages.push(file);
      }
    }

    if (validImages.length === 0) {
      setErrors((prev) => ({
        ...prev,
        image: firstRejection || 'Please select valid image files (JPEG, PNG, or WebP).',
      }));
      return;
    }

    const availableSlots = MAX_PHOTOS - photoItems.length;
    if (availableSlots <= 0) {
      setErrors((prev) => ({
        ...prev,
        image: `Maximum of ${MAX_PHOTOS} photos reached. Remove one to add another.`,
      }));
      return;
    }

    const batch = validImages.slice(0, availableSlots);
    setIsProcessingPhotos(true);
    try {
      const encoded = await Promise.all(
        batch.map(async (file, idx) => ({
          key: `new-${Date.now()}-${idx}-${file.name}`,
          kind: 'new' as const,
          previewUrl: await compressImageFile(file),
          file,
        }))
      );
      setPhotoItems((prev) => [...prev, ...encoded].slice(0, MAX_PHOTOS));
      setPreviewTab('photos');
      setErrors((prev) => {
        const copy = { ...prev };
        if (validImages.length > availableSlots) {
          copy.image = `Added ${batch.length} photos (limit is ${MAX_PHOTOS} per listing).`;
        } else {
          delete copy.image;
        }
        return copy;
      });
    } catch {
      setErrors((prev) => ({
        ...prev,
        image: 'Could not process one of the selected photos. Try another image.',
      }));
    } finally {
      setIsProcessingPhotos(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    void processFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void processFiles(e.dataTransfer.files);
  };

  const removePhoto = (index: number) => {
    const target = photoItems[index];
    if (target?.kind === 'existing' && target.imageId && target.storagePath) {
      setRemovedImages((prev) => [
        ...prev,
        { id: target.imageId!, storagePath: target.storagePath! },
      ]);
    }
    setPhotoItems((prev) => {
      const next = prev.filter((_, i) => i !== index);
      setActivePreviewIndex((cur) => Math.min(cur, Math.max(0, next.length - 1)));
      if (next.length === 0) setPreviewTab('swatch');
      return next;
    });
  };

  const setAsCoverPhoto = (index: number) => {
    if (index === 0) return;
    setPhotoItems((prev) => {
      const target = prev[index];
      if (!target) return prev;
      return [target, ...prev.filter((_, i) => i !== index)];
    });
    setActivePreviewIndex(0);
  };

  const validate = () => {
    const next: Record<string, string> = {};
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    if (trimmedTitle.length < 4 || trimmedTitle.length > 160) {
      next.title = 'Enter a descriptive title (between 4 and 160 characters).';
    }
    if (trimmedDesc.length < 15 || trimmedDesc.length > 5000) {
      next.description = 'Describe condition, fit, or flaws (between 15 and 5,000 characters).';
    }
    const pricePesewas = ghsAmountToPesewas(price);
    if (!price || pricePesewas <= 0) {
      next.price = 'Enter a valid selling price in GH₵ (max 2 decimal places).';
    }
    if (previousPrice.trim()) {
      const prevPesewas = ghsAmountToPesewas(previousPrice);
      if (prevPesewas <= 0 || (pricePesewas > 0 && prevPesewas <= pricePesewas)) {
        next.previousPrice = 'Previous price must be higher than the current selling price.';
      }
    }
    const numStock = Number(stock);
    if (!Number.isInteger(numStock) || numStock < 1 || numStock > 20) {
      next.stock = 'Quantity must be a whole number between 1 and 20.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!validate() || isSubmitting) return;

    const photos = photoItems.map((item) => item.previewUrl);
    const newFiles: File[] = [];
    const ordered = photoItems.map((item) => {
      if (item.kind === 'existing') {
        return {
          kind: 'existing' as const,
          id: item.imageId,
          storagePath: item.storagePath,
        };
      }
      const newFileIndex = newFiles.length;
      newFiles.push(item.file);
      return {
        kind: 'new' as const,
        newFileIndex,
      };
    });
    const imageMutation: InventoryImageMutation<File> = {
      ordered,
      newFiles,
      removed: removedImages,
    };

    const payload = {
      title,
      description,
      defects: defects.trim() || undefined,
      category,
      gender,
      brand: brand.trim() || 'Local / Unbranded',
      price: Number(price),
      previousPrice: previousPrice ? Number(previousPrice) : undefined,
      condition: conditionGradeToDbCondition(conditionGrade),
      size,
      location,
      stock: Number(stock),
      negotiable,
      deliveryOption,
      imageUrl: photos[0] || undefined,
      images: photos.length > 0 ? photos : undefined,
      imageMutation,
      garmentArt: { ...studioGarmentArt, conditionGrade },
    };

    setIsSubmitting(true);
    try {
      if (isEditing && existingProduct) {
        await updateSellerProduct(existingProduct.id, payload);
      } else {
        await addSellerProduct(payload);
      }
      navigate('/seller/dashboard');
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Could not save your listing. Please check your connection and try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const photos = photoItems.map((item) => item.previewUrl);
  const previewPhoto = photos[activePreviewIndex] || photos[0];
  const showingPhoto = Boolean(previewPhoto) && previewTab === 'photos';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <PageHeader
        backLink={{ to: '/seller/dashboard', label: '← Back to seller dashboard' }}
        eyebrow={isEditing ? 'Edit Listing' : 'New Listing'}
        title={isEditing ? 'Edit listing' : 'List an item for sale'}
        subtitle={
          isEditing
            ? 'Update price, photos, stock, or colour swatches — changes reflect across the marketplace immediately.'
            : 'Complete the four short sections below and upload photos to publish straight to the marketplace.'
        }
        actions={
          isEditing && existingProduct ? (
            <Link
              to={`/product/${existingProduct.id}`}
              className="ui-btn-secondary !px-3.5 !py-2 !text-xs"
            >
              View live item page →
            </Link>
          ) : undefined
        }
      />

      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 ui-card p-5 sm:p-6 space-y-6">
          {/* Section 01: Item Details */}
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-brand-border">
              <h2 className="font-display font-bold text-base text-brand-ink">
                01. Item details
              </h2>
              <span className="text-[11px] text-brand-muted">Required fields marked *</span>
            </div>

            <div>
              <label htmlFor="prod-title" className="ui-label">
                Product title *
              </label>
              <input
                id="prod-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Vintage Forest Green Corduroy Overshirt"
                className="ui-input break-anywhere"
              />
              {errors.title && (
                <p role="alert" className="text-xs font-medium text-brand-danger mt-1">
                  {errors.title}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="prod-desc" className="ui-label">
                Description *
              </label>
              <textarea
                id="prod-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Include fit notes, fabric, measurements, and styling details..."
                className="ui-input !min-h-[108px] break-anywhere"
              />
              {errors.description && (
                <p role="alert" className="text-xs font-medium text-brand-danger mt-1">
                  {errors.description}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="prod-defects" className="ui-label">
                Known defects or wear notes (optional)
              </label>
              <input
                id="prod-defects"
                type="text"
                value={defects}
                onChange={(e) => setDefects(e.target.value)}
                placeholder="e.g. Slight cuff fade, tiny scuff on heel, missing spare button"
                className="ui-input break-anywhere"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="prod-cat" className="ui-label">
                  Category *
                </label>
                <select
                  id="prod-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as Category)}
                  className="ui-input"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="prod-gender" className="ui-label">
                  Gender *
                </label>
                <select
                  id="prod-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender)}
                  className="ui-input"
                >
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="prod-brand" className="ui-label">
                  Brand (optional)
                </label>
                <input
                  id="prod-brand"
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. Zara, Nike"
                  className="ui-input"
                />
              </div>
            </div>
          </div>

          {/* Section 02: Cloth Condition Grade */}
          <div className="pt-5 border-t border-brand-border space-y-3">
            <h2 className="font-display font-bold text-base text-brand-ink">
              02. Cloth condition grade *
            </h2>
            <ConditionGradePicker
              value={conditionGrade}
              onChange={setConditionGrade}
              idPrefix="seller-cond"
            />
          </div>

          {/* Section 03: Sizing & Pricing */}
          <div className="pt-5 border-t border-brand-border space-y-4">
            <h2 className="font-display font-bold text-base text-brand-ink">
              03. Sizing &amp; pricing
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="prod-price" className="ui-label">
                  Price (GH₵) *
                </label>
                <input
                  id="prod-price"
                  type="number"
                  min="1"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="120"
                  className="ui-input tabular-nums"
                />
                {errors.price && (
                  <p role="alert" className="text-xs font-medium text-brand-danger mt-1">
                    {errors.price}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="prod-prev-price" className="ui-label">
                  Old price (optional)
                </label>
                <input
                  id="prod-prev-price"
                  type="number"
                  min="1"
                  value={previousPrice}
                  onChange={(e) => setPreviousPrice(e.target.value)}
                  placeholder="160"
                  className="ui-input tabular-nums"
                />
                {errors.previousPrice && (
                  <p role="alert" className="text-xs font-medium text-brand-danger mt-1">
                    {errors.previousPrice}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="prod-size" className="ui-label">
                  Size *
                </label>
                <select
                  id="prod-size"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  className="ui-input"
                >
                  {SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="prod-fabric" className="ui-label">
                Material / fabric note (optional)
              </label>
              <input
                id="prod-fabric"
                type="text"
                value={fabricNote}
                onChange={(e) => setFabricNote(e.target.value)}
                placeholder="e.g. 100% Cotton Denim, Linen Blend, Genuine Leather"
                className="ui-input break-anywhere"
              />
            </div>
          </div>

          {/* Section 04: Fulfillment & Negotiation */}
          <div className="pt-5 border-t border-brand-border space-y-4">
            <h2 className="font-display font-bold text-base text-brand-ink">
              04. Fulfillment &amp; stock
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="prod-loc" className="ui-label">
                  Location *
                </label>
                <select
                  id="prod-loc"
                  value={location}
                  onChange={(e) => setLocation(e.target.value as GhanaLocation)}
                  className="ui-input"
                >
                  {GHANA_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="prod-stock" className="ui-label">
                  Quantity *
                </label>
                <input
                  id="prod-stock"
                  type="number"
                  min="1"
                  max="20"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="ui-input tabular-nums"
                />
                {errors.stock && (
                  <p role="alert" className="text-xs font-medium text-brand-danger mt-1">
                    {errors.stock}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="prod-delivery" className="ui-label">
                  Fulfillment
                </label>
                <select
                  id="prod-delivery"
                  value={deliveryOption}
                  onChange={(e) => setDeliveryOption(e.target.value as DeliveryOption)}
                  className="ui-input"
                >
                  <option value="Pickup & Rider Delivery">Pickup &amp; Rider Delivery</option>
                  <option value="Pickup only">Pickup only</option>
                  <option value="Rider Delivery">Rider Delivery</option>
                </select>
              </div>
            </div>

            <label className="min-h-[44px] sm:min-h-0 flex items-center gap-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={negotiable}
                onChange={(e) => setNegotiable(e.target.checked)}
                className="accent-brand-green w-4 h-4 shrink-0"
              />
              <span className="text-xs font-semibold text-brand-ink">
                Allow buyers to negotiate price (enable Make an Offer button)
              </span>
            </label>

            <p className="text-xs text-brand-muted leading-relaxed">
              By publishing, you confirm your item follows our{' '}
              <Link to="/seller-policy" className="font-semibold text-brand-green hover:underline">
                Seller Policy
              </Link>{' '}
              and{' '}
              <Link to="/prohibited-items" className="font-semibold text-brand-green hover:underline">
                Prohibited Items Policy
              </Link>
              .
            </p>

            {submitError && (
              <div
                role="alert"
                className="rounded-lg border border-brand-danger/40 bg-brand-danger/10 px-3.5 py-2.5 text-xs font-medium text-brand-danger"
              >
                {submitError}
              </div>
            )}

            <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
              {isEditing && (
                <Link
                  to="/seller/dashboard"
                  className="ui-btn-secondary sm:w-36"
                >
                  Cancel
                </Link>
              )}
              <button
                type="submit"
                disabled={isSubmitting || isProcessingPhotos}
                className="ui-btn-primary flex-1"
              >
                {isSubmitting
                  ? isEditing
                    ? 'Saving changes...'
                    : 'Publishing listing...'
                  : isEditing
                    ? 'Save listing changes'
                    : 'Publish listing to marketplace'}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Multi-Photo Upload & Aligned Swatch Studio */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 ui-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base text-brand-ink">Photos &amp; Swatches</h2>
            {photos.length > 0 ? (
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-brand-cream border border-brand-border text-[11px]">
                <button
                  type="button"
                  aria-pressed={previewTab === 'photos'}
                  onClick={() => setPreviewTab('photos')}
                  className={`min-h-[44px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                    previewTab === 'photos'
                      ? 'bg-brand-surface text-brand-ink shadow-sm'
                      : 'text-brand-muted hover:text-brand-ink'
                  }`}
                >
                  Photos ({photos.length}/{MAX_PHOTOS})
                </button>
                <button
                  type="button"
                  aria-pressed={previewTab === 'swatch'}
                  onClick={() => setPreviewTab('swatch')}
                  className={`min-h-[44px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                    previewTab === 'swatch'
                      ? 'bg-brand-surface text-brand-ink shadow-sm'
                      : 'text-brand-muted hover:text-brand-ink'
                  }`}
                >
                  Swatch studio
                </button>
              </div>
            ) : (
              <span className="text-xs font-semibold text-brand-muted tabular-nums">
                0 / {MAX_PHOTOS} photos
              </span>
            )}
          </div>

          <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-brand-border bg-brand-stone">
            {showingPhoto && previewPhoto ? (
              <>
                <img
                  src={previewPhoto}
                  alt={`Listing preview ${activePreviewIndex + 1}`}
                  className="w-full h-full object-cover"
                />
                {activePreviewIndex === 0 ? (
                  <div className="absolute top-2 left-2">
                    <StatusTag tone="brand">Cover photo</StatusTag>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAsCoverPhoto(activePreviewIndex)}
                    className="min-h-[44px] sm:min-h-0 absolute top-2 left-2 inline-flex items-center gap-1 px-2.5 py-1.5 sm:px-2 sm:py-1 rounded bg-brand-surface/95 border border-brand-border text-[11px] font-semibold text-brand-ink hover:border-brand-green cursor-pointer"
                  >
                    <Star className="w-3 h-3 text-brand-green" aria-hidden="true" />
                    Set as cover
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removePhoto(activePreviewIndex)}
                  aria-label="Remove selected photo"
                  className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center absolute top-2 right-2 p-2 sm:p-1.5 rounded-lg bg-brand-surface/95 border border-brand-border text-brand-ink hover:text-brand-orange cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </>
            ) : (
              <GarmentStudioSvg garmentArt={studioGarmentArt} />
            )}
          </div>

          {/* Multi-photo thumbnail strip */}
          {photos.length > 0 && (
            <div className="grid grid-cols-5 gap-2">
              {photos.map((src, idx) => (
                <div key={`${src.slice(0, 32)}-${idx}`} className="relative group">
                  <button
                    type="button"
                    onClick={() => {
                      setActivePreviewIndex(idx);
                      setPreviewTab('photos');
                    }}
                    aria-label={`Preview photo ${idx + 1}`}
                    className={`w-full aspect-square rounded-lg overflow-hidden border block cursor-pointer ${
                      previewTab === 'photos' && activePreviewIndex === idx
                        ? 'border-brand-green ring-2 ring-brand-green/40'
                        : 'border-brand-border hover:border-brand-ink/40'
                    }`}
                  >
                    <img
                      src={src}
                      alt={`Uploaded thumbnail ${idx + 1}`}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </button>
                  {idx === 0 && (
                    <span className="pointer-events-none absolute bottom-1 left-1 px-1 rounded bg-brand-green text-white text-[9px] font-bold leading-tight">
                      Cover
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => removePhoto(idx)}
                    aria-label={`Remove photo ${idx + 1}`}
                    className="absolute -top-2 -right-2 w-7 h-7 sm:w-6 sm:h-6 rounded-full bg-brand-ink text-white flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 transition-opacity shadow-sm cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                  </button>
                </div>
              ))}

              {photos.length < MAX_PHOTOS && (
                <label
                  title="Add another photo"
                  className="aspect-square rounded-lg border border-dashed border-brand-border hover:border-brand-green bg-brand-cream flex flex-col items-center justify-center text-brand-muted hover:text-brand-green cursor-pointer transition-colors"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span className="text-[10px] font-semibold mt-0.5">Add</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          )}

          {/* Drag & Drop / Multi-file Upload Trigger */}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center gap-1 w-full py-3 px-4 rounded-lg border border-dashed text-xs font-semibold cursor-pointer transition-colors text-center ${
              isDragging
                ? 'border-brand-green bg-brand-green-soft text-brand-green-dark'
                : 'border-brand-green bg-brand-green-soft/50 text-brand-green-dark hover:bg-brand-green-soft'
            } ${photos.length >= MAX_PHOTOS ? 'opacity-60 pointer-events-none' : ''}`}
          >
            <div className="inline-flex items-center gap-2">
              <Upload className="w-4 h-4" />
              <span>
                {isProcessingPhotos
                  ? 'Optimizing photos...'
                  : photos.length === 0
                    ? `Upload up to ${MAX_PHOTOS} photos (JPG, PNG, WebP)`
                    : photos.length >= MAX_PHOTOS
                      ? `Maximum ${MAX_PHOTOS} photos added`
                      : `Add more photos (${MAX_PHOTOS - photos.length} left)`}
              </span>
            </div>
            <span className="text-[11px] font-normal text-brand-muted">
              Click to browse or drag &amp; drop · Max 5 MiB per photo
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={photos.length >= MAX_PHOTOS || isProcessingPhotos || isSubmitting}
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
          {errors.image && (
            <p role="alert" className="text-xs font-medium text-brand-danger">
              {errors.image}
            </p>
          )}

          {/* Aligned Colour Swatches & Studio Shape Integration (always accessible) */}
          <div className="pt-3 border-t border-brand-border space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-ink">
                <Palette className="w-3.5 h-3.5 text-brand-green shrink-0" />
                <span>Colour swatch &amp; studio alignment</span>
              </span>
              <span className="text-[11px] font-semibold text-brand-green truncate">
                {matchedSwatch.name}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="preview-sil" className="block text-[11px] font-semibold text-brand-muted mb-1">
                  Garment shape
                </label>
                <select
                  id="preview-sil"
                  value={silhouette}
                  onChange={(e) => setSilhouette(e.target.value as GarmentSilhouette)}
                  className="w-full rounded-lg border border-brand-border bg-brand-cream px-2.5 py-2 text-xs text-brand-ink"
                >
                  {SILHOUETTE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="preview-pat" className="block text-[11px] font-semibold text-brand-muted mb-1">
                  Pattern
                </label>
                <select
                  id="preview-pat"
                  value={pattern}
                  onChange={(e) =>
                    setPattern(e.target.value as NonNullable<GarmentArtSpec['pattern']>)
                  }
                  className="w-full rounded-lg border border-brand-border bg-brand-cream px-2.5 py-2 text-xs text-brand-ink"
                >
                  {PATTERN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-brand-muted">
                  Primary colour swatch
                </span>
                <span className="text-[11px] text-brand-muted tabular-nums">
                  Shown on cards &amp; filters
                </span>
              </div>
              <div className="grid grid-cols-6 gap-2">
                {GARMENT_SWATCHES.map((swatch) => {
                  const selected = colorHex.toLowerCase() === swatch.hex.toLowerCase();
                  const light = isLightSwatch(swatch.hex);
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      onClick={() => {
                        setColorHex(swatch.hex);
                        if (!secondaryHex) setSecondaryHex('');
                      }}
                      title={swatch.name}
                      aria-label={`Select primary colour ${swatch.name}`}
                      aria-pressed={selected}
                      className={`min-h-[44px] sm:min-h-0 h-11 sm:h-8 w-full rounded-lg border flex items-center justify-center transition-transform cursor-pointer ${
                        selected
                          ? 'ring-2 ring-brand-green ring-offset-2 border-brand-ink scale-[1.03]'
                          : 'border-black/15 hover:scale-[1.03]'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    >
                      {selected && (
                        <Check
                          className={`w-3.5 h-3.5 ${light ? 'text-brand-ink' : 'text-white'}`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-brand-muted">
                  Trim / secondary swatch
                </span>
                {secondaryHex && (
                  <button
                    type="button"
                    onClick={() => setSecondaryHex('')}
                    className="min-h-[44px] sm:min-h-0 px-2 sm:px-0 text-[11px] font-semibold text-brand-green hover:underline cursor-pointer"
                  >
                    Auto-match
                  </button>
                )}
              </div>
              <div className="grid grid-cols-6 gap-2">
                {GARMENT_SWATCHES.slice(0, 6).map((swatch) => {
                  const activeTrim = resolvedSecondary.toLowerCase() === swatch.hex.toLowerCase();
                  const light = isLightSwatch(swatch.hex);
                  return (
                    <button
                      key={`trim-${swatch.id}`}
                      type="button"
                      onClick={() => setSecondaryHex(swatch.hex)}
                      title={`Trim: ${swatch.name}`}
                      aria-label={`Select trim colour ${swatch.name}`}
                      aria-pressed={activeTrim}
                      className={`min-h-[44px] sm:min-h-0 h-11 sm:h-6 w-full rounded-md border flex items-center justify-center transition-transform cursor-pointer ${
                        activeTrim
                          ? 'ring-2 ring-brand-green ring-offset-1 border-brand-ink'
                          : 'border-black/15 hover:scale-[1.03]'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    >
                      {activeTrim && (
                        <Check
                          className={`w-3 h-3 ${light ? 'text-brand-ink' : 'text-white'}`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
