import React, { useEffect, useRef, useState } from 'react';
import {
  Accessibility,
  AlertTriangle,
  Bell,
  Camera,
  Check,
  Cookie,
  Download,
  Edit3,
  Handshake,
  Heart,
  Loader2,
  LogOut,
  MapPin,
  MessageSquare,
  Moon,
  Package,
  Plus,
  Save,
  ShieldCheck,
  Smartphone,
  Star,
  Store,
  Sun,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { GHANA_LOCATIONS } from '../data/mockData';
import { useAccessibility } from '../context/AccessibilityContext';
import { useConsent } from '../context/ConsentContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { useSellerAuthorization } from '../hooks/useSellerAuthorization';
import { useTheme } from '../context/ThemeContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { isValidGhanaPhone } from '../lib/format';
import {
  extractR2MediaKeyFromUrl,
  getMediaClient,
  validateMediaFile,
} from '../lib/media/client';
import { Link } from '../lib/router';
import { GhanaLocation, SavedAddress } from '../types/marketplace';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { AndroidApkDownloadLink, PWAInstallButton } from '../components/PWAInstallButton';
import { EmptyStateCard, PageHeader, StatusTag } from '../components/ui/Primitives';

const ADDRESS_LABELS = ['Home', 'Campus / Hostel', 'Work', 'Other'];

function getProfileLocation(
  value: string | null | undefined,
  fallback: GhanaLocation = 'Accra'
): GhanaLocation {
  return GHANA_LOCATIONS.find((location) => location === value) ?? fallback;
}

export function ProfilePage() {
  const {
    user: firebaseUser,
    loading: authLoading,
    profile,
    profileLoading,
    profileError: profileLoadError,
    retryProfileSync,
    saveProfile,
    signOut,
  } = useFirebaseAuth();
  const { consent, openPreferences, withdrawOptionalConsent } = useConsent();
  const { isDark, toggleTheme } = useTheme();
  const { openAccessibilityModal } = useAccessibility();
  const {
    user,
    wishlist,
    orders,
    offers,
    savedAddresses,
    notificationPrefs,
    safetyReports,
    updateDemoProfile,
    updateNotificationPreferences,
    exportPersonalData,
    deleteLocalProfileData,
    saveAddress,
    deleteAddress,
    setDefaultAddress,
  } = useMarketplace();
  const { isAuthorizedSeller } = useSellerAuthorization();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const deleteDialogRef = useRef<HTMLDivElement>(null);
  const deleteCloseRef = useRef<HTMLButtonElement>(null);

  useFocusTrap({
    isOpen: deleteDialogOpen,
    containerRef: deleteDialogRef,
    initialFocusRef: deleteCloseRef,
    onClose: () => setDeleteDialogOpen(false),
  });

  const [name, setName] = useState('');
  const email = firebaseUser?.email ?? profile?.email ?? '';
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState<GhanaLocation>('Accra');
  const [shopName, setShopName] = useState(user?.shopName || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [profileSaveError, setProfileSaveError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState('');
  const [avatarImgError, setAvatarImgError] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(profile?.full_name || firebaseUser?.displayName || '');
    setPhone(profile?.phone || '');
    setLocation(getProfileLocation(profile?.default_location));
    setShopName(user?.shopName || '');
    setBio(profile?.bio || '');
    setProfileSaveError('');
    setProfileSaved(false);
    setAvatarImgError(false);
  }, [profile, firebaseUser, user]);

  // Saved address form state
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | undefined>(undefined);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrRecipient, setAddrRecipient] = useState(profile?.full_name || user?.name || '');
  const [addrPhone, setAddrPhone] = useState(profile?.phone || user?.phone || '');
  const [addrLocation, setAddrLocation] = useState<GhanaLocation>(
    getProfileLocation(profile?.default_location, user?.location)
  );
  const [addrStreet, setAddrStreet] = useState('');
  const [addrInstructions, setAddrInstructions] = useState('');
  const [addrDefault, setAddrDefault] = useState(false);
  const [addrError, setAddrError] = useState('');

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setProfileSaveError('Enter your full name (at least 2 characters).');
      return;
    }
    if (name.trim().length > 120) {
      setProfileSaveError('Your full name must be 120 characters or fewer.');
      return;
    }
    if (!isValidGhanaPhone(phone)) {
      setProfileSaveError('Enter a valid 10-digit Ghanaian mobile number (e.g. 024 555 0192).');
      return;
    }

    const phoneDigits = phone.replace(/\D/g, '');
    setProfileSaveError('');
    setProfileSaved(false);
    setProfileSaving(true);
    try {
      await saveProfile({
        full_name: name.trim(),
        phone: phoneDigits.startsWith('233') ? `+${phoneDigits}` : phoneDigits,
        default_location: location,
        bio: bio.trim() || null,
      });
      updateDemoProfile({ shopName });
      setProfileSaved(true);
    } catch {
      setProfileSaveError('We could not save your profile. Check your connection and try again.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !profile) return;

    const validationError = validateMediaFile(file);
    if (validationError) {
      setAvatarError(validationError);
      return;
    }

    const previousAvatarKey = extractR2MediaKeyFromUrl(profile.avatar_url, 'avatars');
    setAvatarError('');
    setAvatarBusy(true);

    let uploadedKey: string | null = null;
    try {
      const mediaClient = getMediaClient();
      const uploaded = await mediaClient.uploadAvatar(file);
      uploadedKey = uploaded.key;
      await saveProfile({ avatar_url: uploaded.url });
      setAvatarImgError(false);

      if (previousAvatarKey && previousAvatarKey !== uploaded.key) {
        void mediaClient.deleteMedia(previousAvatarKey, { ignoreNotFound: true }).catch(() => {
          // Best-effort cleanup of replaced R2 avatar object
        });
      }
    } catch (err) {
      if (uploadedKey) {
        void getMediaClient()
          .deleteMedia(uploadedKey, { ignoreNotFound: true })
          .catch(() => {
            // Best-effort rollback of unreferenced R2 avatar object
          });
      }
      setAvatarError(
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'Could not update your profile photo. Please try again.'
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!profile?.avatar_url) return;
    const previousAvatarKey = extractR2MediaKeyFromUrl(profile.avatar_url, 'avatars');
    setAvatarError('');
    setAvatarBusy(true);
    try {
      await saveProfile({ avatar_url: null });
      if (previousAvatarKey) {
        void getMediaClient()
          .deleteMedia(previousAvatarKey, { ignoreNotFound: true })
          .catch(() => {
            // Best-effort cleanup of removed R2 avatar object
          });
      }
    } catch (err) {
      setAvatarError(
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'Could not remove your profile photo. Please try again.'
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const openNewAddressForm = () => {
    setEditingAddressId(undefined);
    setAddrLabel('Home');
    setAddrRecipient(profile?.full_name || user?.name || '');
    setAddrPhone(profile?.phone || user?.phone || '');
    setAddrLocation(getProfileLocation(profile?.default_location, user?.location));
    setAddrStreet('');
    setAddrInstructions('');
    setAddrDefault(savedAddresses.length === 0);
    setAddrError('');
    setAddressFormOpen(true);
  };

  const openEditAddressForm = (addr: SavedAddress) => {
    setEditingAddressId(addr.id);
    setAddrLabel(addr.label);
    setAddrRecipient(addr.recipientName);
    setAddrPhone(addr.phone);
    setAddrLocation(addr.location);
    setAddrStreet(addr.address);
    setAddrInstructions(addr.instructions || '');
    setAddrDefault(Boolean(addr.isDefault));
    setAddrError('');
    setAddressFormOpen(true);
  };

  const handleAddressSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (addrRecipient.trim().length < 2) {
      setAddrError('Enter the recipient name.');
      return;
    }
    if (!isValidGhanaPhone(addrPhone)) {
      setAddrError('Enter a valid 10-digit Ghanaian mobile number.');
      return;
    }
    if (addrStreet.trim().length < 5) {
      setAddrError('Enter a street, hostel, or closest landmark.');
      return;
    }

    setAddrError('');
    saveAddress({
      id: editingAddressId,
      label: addrLabel,
      recipientName: addrRecipient,
      phone: addrPhone,
      location: addrLocation,
      address: addrStreet,
      instructions: addrInstructions,
      isDefault: addrDefault,
    });
    setAddressFormOpen(false);
    setEditingAddressId(undefined);
  };

  const handleDownloadDataExport = () => {
    const data = exportPersonalData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'thrifted-personal-data-export.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const anyOptionalConsentEnabled =
    consent.categories.functional || consent.categories.analytics || consent.categories.marketing;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <PageHeader
        eyebrow="Account"
        title="Account & Saved Addresses"
        subtitle="Manage your profile details, Ghana delivery landmarks, display preferences, and privacy controls."
        actions={
          <>
            <Link
              to="/orders"
              className="ui-btn-secondary !px-3.5 !py-2 !text-xs"
            >
              <Package className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
              My Orders
            </Link>
            <Link
              to="/offers"
              className="ui-btn-secondary !px-3.5 !py-2 !text-xs"
            >
              <Handshake className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
              My Offers
            </Link>
            {isAuthorizedSeller && (
              <Link
                to="/seller/dashboard"
                className="ui-btn-primary !px-3.5 !py-2 !text-xs"
              >
                <Store className="w-3.5 h-3.5" aria-hidden="true" />
                Store Hub
              </Link>
            )}
          </>
        }
      />

      {/* Quick Account Hub Grid */}
      <nav aria-label="Account shortcuts" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link
          to="/orders"
          className="ui-card px-4 py-3 flex items-center gap-3 hover:border-brand-green transition-colors"
        >
          <Package className="w-4 h-4 text-brand-green shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-brand-ink truncate">Orders</p>
            <p className="text-[11px] text-brand-muted tabular-nums">{orders.length} local</p>
          </div>
        </Link>
        <Link
          to="/offers"
          className="ui-card px-4 py-3 flex items-center gap-3 hover:border-brand-green transition-colors"
        >
          <Handshake className="w-4 h-4 text-brand-green shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-brand-ink truncate">Offers</p>
            <p className="text-[11px] text-brand-muted tabular-nums">{offers.length} active</p>
          </div>
        </Link>
        <Link
          to="/wishlist"
          className="ui-card px-4 py-3 flex items-center gap-3 hover:border-brand-green transition-colors"
        >
          <Heart className="w-4 h-4 text-brand-green shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-brand-ink truncate">Saved items</p>
            <p className="text-[11px] text-brand-muted tabular-nums">{wishlist.length} saved</p>
          </div>
        </Link>
        <Link
          to="/messages"
          className="ui-card px-4 py-3 flex items-center gap-3 hover:border-brand-green transition-colors"
        >
          <MessageSquare className="w-4 h-4 text-brand-green shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-brand-ink truncate">Messages</p>
            <p className="text-[11px] text-brand-muted">Buyer &amp; seller chat</p>
          </div>
        </Link>
      </nav>

      {/* Main Split: Editable Profile + Saved Addresses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Personal Profile */}
        <section className="lg:col-span-6 ui-card p-5 sm:p-6 space-y-5">
          {authLoading ? (
            <p role="status" className="py-4 text-sm text-brand-muted">Checking your account…</p>
          ) : firebaseUser && profileLoading ? (
            <p role="status" className="py-4 text-sm text-brand-muted">Loading your account profile…</p>
          ) : firebaseUser && profileLoadError ? (
            <div className="space-y-3 py-2">
              <p role="alert" className="text-sm text-brand-danger">{profileLoadError}</p>
              <button
                type="button"
                onClick={retryProfileSync}
                className="ui-btn-secondary !py-2 !text-sm"
              >
                Try again
              </button>
            </div>
          ) : firebaseUser && profile ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {profile.avatar_url && !avatarImgError ? (
                    <img
                      src={profile.avatar_url}
                      alt={profile.full_name || 'Profile avatar'}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarImgError(true)}
                      className="w-12 h-12 rounded-xl object-cover border border-brand-border shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-brand-green-soft text-brand-green flex items-center justify-center shrink-0">
                      <UserCheck className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display font-bold text-lg text-brand-ink">
                        Account details
                      </h2>
                      <StatusTag tone={firebaseUser?.emailVerified ? 'success' : 'warning'}>
                        {firebaseUser?.emailVerified ? 'Verified' : 'Unverified email'}
                      </StatusTag>
                    </div>
                    <p className="text-xs text-brand-muted mt-0.5">
                      {firebaseUser?.emailVerified
                        ? 'Your account details sync across devices.'
                        : 'Verify your email address to protect account recovery.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand-border text-xs font-semibold text-brand-muted hover:text-brand-orange cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  Sign out
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-brand-border bg-brand-cream/55 px-3.5 py-2.5">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={() => avatarInputRef.current?.click()}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:border-brand-green disabled:opacity-50 cursor-pointer"
                >
                  {avatarBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-green" aria-hidden="true" />
                  ) : (
                    <Camera className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                  )}
                  {profile.avatar_url ? 'Change photo' : 'Upload photo'}
                </button>
                {profile.avatar_url && (
                  <button
                    type="button"
                    disabled={avatarBusy}
                    onClick={() => void handleRemoveAvatar()}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-muted hover:text-brand-danger hover:border-brand-danger/40 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Remove
                  </button>
                )}
                <span className="text-[11px] text-brand-muted">
                  JPEG, PNG, or WebP · max 5 MiB
                </span>
                {avatarError && (
                  <p role="alert" className="w-full text-xs font-medium text-brand-danger mt-1">
                    {avatarError}
                  </p>
                )}
              </div>

              <form onSubmit={handleProfileSave} noValidate className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="prof-name" className="ui-label">
                      Full name *
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="ui-input"
                    />
                  </div>

                  <div>
                    <label htmlFor="prof-phone" className="ui-label">
                      Mobile number *
                    </label>
                    <input
                      id="prof-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="024 555 0192"
                      className="ui-input tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="prof-email" className="ui-label">
                    Email address
                  </label>
                  <input
                    id="prof-email"
                    type="email"
                    value={email}
                    readOnly
                    className="ui-input opacity-85"
                  />
                  <p className="mt-1 text-[11px] text-brand-muted">Linked to your sign-in account.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="prof-loc" className="ui-label">
                      Default neighbourhood
                    </label>
                    <select
                      id="prof-loc"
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
                    <label htmlFor="prof-shop" className="ui-label">
                      Shop / closet name (optional)
                    </label>
                    <input
                      id="prof-shop"
                      type="text"
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder="e.g. Madina Thrift Rack"
                      className="ui-input"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="prof-bio" className="ui-label">
                    Short bio (optional)
                  </label>
                  <textarea
                    id="prof-bio"
                    rows={2}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Share your sizing, pickup preferences, or closet style..."
                    className="ui-input !min-h-[76px]"
                  />
                </div>

                {profileSaveError && (
                  <p role="alert" className="text-xs font-medium text-brand-danger">
                    {profileSaveError}
                  </p>
                )}
                {profileSaved && (
                  <p role="status" className="text-xs font-medium text-brand-green">
                    Profile changes saved.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={profileSaving}
                  className="ui-btn-primary w-full"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  {profileSaving ? 'Saving profile…' : 'Save profile changes'}
                </button>
              </form>
            </>
          ) : firebaseUser ? (
            <div className="space-y-3 py-2">
              <p role="alert" className="text-sm text-brand-danger">
                Your account profile is unavailable right now.
              </p>
              <button
                type="button"
                onClick={retryProfileSync}
                className="ui-btn-secondary !py-2"
              >
                Try again
              </button>
            </div>
          ) : (
            <div className="space-y-4 py-2">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-brand-green-soft text-brand-green flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-lg text-brand-ink">
                    Sign in to edit your profile
                  </h2>
                  <p className="text-xs text-brand-muted mt-1 leading-relaxed">
                    Sign in to sync your profile, messages, and seller listings across devices. Your saved addresses remain available locally for checkout.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <Link
                  to="/login"
                  className="ui-btn-primary !text-xs"
                >
                  Sign in with email
                </Link>
                <Link
                  to="/register"
                  className="ui-btn-secondary !text-xs"
                >
                  Create account
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* Right: Saved Addresses */}
        <section className="lg:col-span-6 ui-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg text-brand-ink">
                Saved addresses ({savedAddresses.length})
              </h2>
              <p className="text-xs text-brand-muted">
                Save your home, campus hostel, or meetup landmarks for fast checkout.
              </p>
            </div>
            {!addressFormOpen && (
              <button
                type="button"
                onClick={openNewAddressForm}
                className="ui-btn-primary !px-3.5 !py-2 !text-xs shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add address
              </button>
            )}
          </div>

          {/* Add / Edit Address Form */}
          {addressFormOpen && (
            <form
              onSubmit={handleAddressSubmit}
              noValidate
              className="rounded-xl bg-brand-cream border border-brand-border p-4 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-sm text-brand-ink">
                  {editingAddressId ? 'Edit saved address' : 'Add new address'}
                </span>
                <button
                  type="button"
                  onClick={() => setAddressFormOpen(false)}
                  className="text-xs font-semibold text-brand-muted hover:text-brand-ink cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-brand-ink">Address label</span>
                <div className="flex flex-wrap gap-1.5">
                  {ADDRESS_LABELS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAddrLabel(preset)}
                      className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold border-[1.5px] cursor-pointer transition-colors ${
                        addrLabel === preset
                          ? 'bg-brand-green text-brand-primary-fg border-brand-border-strong'
                          : 'bg-brand-surface border-brand-border text-brand-ink hover:border-brand-border-strong'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="addr-recip" className="block text-xs font-semibold text-brand-ink mb-1">
                    Recipient name *
                  </label>
                  <input
                    id="addr-recip"
                    type="text"
                    value={addrRecipient}
                    onChange={(e) => setAddrRecipient(e.target.value)}
                    placeholder="e.g. Akua Mensah"
                    className="w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-xs text-brand-ink"
                  />
                </div>
                <div>
                  <label htmlFor="addr-phone" className="block text-xs font-semibold text-brand-ink mb-1">
                    Mobile number *
                  </label>
                  <input
                    id="addr-phone"
                    type="tel"
                    value={addrPhone}
                    onChange={(e) => setAddrPhone(e.target.value)}
                    placeholder="024 123 4567"
                    className="w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-xs text-brand-ink tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="addr-loc" className="block text-xs font-semibold text-brand-ink mb-1">
                    City / Area *
                  </label>
                  <select
                    id="addr-loc"
                    value={addrLocation}
                    onChange={(e) => setAddrLocation(e.target.value as GhanaLocation)}
                    className="w-full rounded-lg border border-brand-border bg-brand-surface px-2.5 py-2 text-xs text-brand-ink"
                  >
                    {GHANA_LOCATIONS.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="addr-street" className="block text-xs font-semibold text-brand-ink mb-1">
                    Street, hostel, or landmark *
                  </label>
                  <input
                    id="addr-street"
                    type="text"
                    value={addrStreet}
                    onChange={(e) => setAddrStreet(e.target.value)}
                    placeholder="e.g. Legon Mensah Sarbah Hall, Block B"
                    className="w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-xs text-brand-ink"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="addr-notes" className="block text-xs font-semibold text-brand-ink mb-1">
                  Rider / meetup instructions (optional)
                </label>
                <input
                  id="addr-notes"
                  type="text"
                  value={addrInstructions}
                  onChange={(e) => setAddrInstructions(e.target.value)}
                  placeholder="Call when at the gate"
                  className="w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-xs text-brand-ink"
                />
              </div>

              <label className="min-h-[44px] sm:min-h-0 flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addrDefault}
                  onChange={(e) => setAddrDefault(e.target.checked)}
                  className="accent-brand-green w-5 h-5 sm:w-4 sm:h-4"
                />
                <span className="text-xs font-medium text-brand-ink">Set as default delivery address</span>
              </label>

              {addrError && (
                <p role="alert" className="text-xs font-medium text-brand-danger">
                  {addrError}
                </p>
              )}

              <button
                type="submit"
                className="ui-btn-primary w-full !text-xs"
              >
                {editingAddressId ? 'Update address' : 'Save address'}
              </button>
            </form>
          )}

          {/* Address Cards */}
          {savedAddresses.length === 0 ? (
            !addressFormOpen && (
              <EmptyStateCard
                compact
                icon={MapPin}
                title="No saved addresses yet"
                description="Add a home, hostel, or pickup landmark to pre-fill checkout automatically."
                primaryAction={{ label: 'Add first address', onClick: openNewAddressForm }}
              />
            )
          ) : (
            <div className="space-y-3">
              {savedAddresses.map((addr) => (
                <div
                  key={addr.id}
                  className={`rounded-xl border p-4 space-y-2 ${
                    addr.isDefault
                      ? 'border-brand-green bg-brand-green-soft/35'
                      : 'border-brand-border bg-brand-cream/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display font-bold text-sm text-brand-ink">
                        {addr.label}
                      </span>
                      {addr.isDefault && (
                        <StatusTag tone="success">
                          <Check className="w-3 h-3 mr-1" aria-hidden="true" />
                          Default
                        </StatusTag>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!addr.isDefault && (
                        <button
                          type="button"
                          onClick={() => setDefaultAddress(addr.id)}
                          title="Set as default"
                          className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 sm:px-2 py-1 rounded border border-brand-border bg-brand-surface text-[11px] font-semibold text-brand-ink hover:border-brand-green cursor-pointer"
                        >
                          <Star className="w-3 h-3 text-brand-green" aria-hidden="true" />
                          Set default
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditAddressForm(addr)}
                        aria-label={`Edit ${addr.label}`}
                        className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded border border-brand-border bg-brand-surface text-brand-ink hover:border-brand-green flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteAddress(addr.id)}
                        aria-label={`Delete ${addr.label}`}
                        className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded border border-brand-border bg-brand-surface text-brand-muted hover:text-brand-orange flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs font-medium text-brand-ink break-anywhere">
                    {addr.recipientName} · <span className="tabular-nums">{addr.phone}</span>
                  </p>
                  <p className="text-xs text-brand-muted flex items-start gap-1.5 break-anywhere">
                    <MapPin className="w-3.5 h-3.5 text-brand-green shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-brand-ink">{addr.location}:</strong> {addr.address}
                    </span>
                  </p>
                  {addr.instructions && (
                    <p className="text-[11px] text-brand-muted break-anywhere">Note: {addr.instructions}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Display, Accessibility & App Preferences */}
      <section className="ui-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-brand-border">
          <div>
            <h2 className="type-h2 text-brand-ink">Display, Accessibility &amp; App</h2>
            <p className="type-support text-brand-muted mt-0.5">
              Customize your theme, reading comfort, or install THRIFTED on your phone.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-brand-border bg-brand-cream/40 p-4 flex items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {isDark ? (
                <Moon className="w-4 h-4 text-brand-green mt-0.5 shrink-0" aria-hidden="true" />
              ) : (
                <Sun className="w-4 h-4 text-brand-green mt-0.5 shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-brand-ink">Theme appearance</p>
                <p className="text-[11px] text-brand-muted">
                  {isDark ? 'Dark theme active' : 'Light theme active'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="ui-btn-secondary !min-h-[38px] !px-3 !py-1.5 !text-xs shrink-0"
            >
              {isDark ? 'Use light' : 'Use dark'}
            </button>
          </div>

          <div className="rounded-xl border border-brand-border bg-brand-cream/40 p-4 flex items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <Accessibility className="w-4 h-4 text-brand-green mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-brand-ink">Accessibility options</p>
                <p className="text-[11px] text-brand-muted">Text size, high contrast &amp; motion</p>
              </div>
            </div>
            <button
              type="button"
              onClick={openAccessibilityModal}
              className="ui-btn-secondary !min-h-[38px] !px-3 !py-1.5 !text-xs shrink-0"
            >
              Customize
            </button>
          </div>

          <div className="rounded-xl border border-brand-border bg-brand-cream/40 p-4 space-y-2">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-brand-green shrink-0" aria-hidden="true" />
              <p className="text-xs font-semibold text-brand-ink">THRIFTED on mobile</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <PWAInstallButton variant="compact" />
              <AndroidApkDownloadLink variant="compact" label="Get APK" />
            </div>
          </div>
        </div>
      </section>

      {/* Communication Preferences + Privacy & Data Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 ui-card p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-green-soft text-brand-green flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="type-h2 text-brand-ink">Communication preferences</h2>
              <p className="type-support text-brand-muted mt-0.5">
                Manage in-app alert preferences saved to this browser. Promotional updates remain off unless you opt in.
              </p>
            </div>
          </div>

          <div className="divide-y divide-brand-border border border-brand-border rounded-xl bg-brand-cream/40">
            <div className="p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-brand-ink">Essential order &amp; security notices</p>
                <p className="text-[11px] text-brand-muted">
                  Order receipts, policy updates, and account actions (always active).
                </p>
              </div>
              <StatusTag tone="success">Always ON</StatusTag>
            </div>

            <div className="p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-brand-ink">Offer &amp; counteroffer updates</p>
                <p className="text-[11px] text-brand-muted">
                  Notifications when buyers or sellers respond to negotiations.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notificationPrefs.offerUpdates}
                aria-label="Toggle offer and counteroffer updates"
                onClick={() =>
                  updateNotificationPreferences({ offerUpdates: !notificationPrefs.offerUpdates })
                }
                className={`min-w-[52px] min-h-[36px] px-2.5 rounded-lg border-[1.5px] text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  notificationPrefs.offerUpdates
                    ? 'bg-brand-green text-brand-primary-fg border-brand-border-strong'
                    : 'bg-brand-stone border-brand-border text-brand-ink'
                }`}
              >
                {notificationPrefs.offerUpdates ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-brand-ink">Order &amp; pickup status updates</p>
                <p className="text-[11px] text-brand-muted">
                  Local order progression alerts in your dashboard.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notificationPrefs.orderUpdates}
                aria-label="Toggle order and pickup status updates"
                onClick={() =>
                  updateNotificationPreferences({
                    orderUpdates: !notificationPrefs.orderUpdates,
                  })
                }
                className={`min-w-[52px] min-h-[36px] px-2.5 rounded-lg border-[1.5px] text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  notificationPrefs.orderUpdates
                    ? 'bg-brand-green text-brand-primary-fg border-brand-border-strong'
                    : 'bg-brand-stone border-brand-border text-brand-ink'
                }`}
              >
                {notificationPrefs.orderUpdates ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-brand-ink">Marketing &amp; promotional updates</p>
                <p className="text-[11px] text-brand-muted">
                  Curated thrift drops and seasonal announcements (optional, off by default).
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notificationPrefs.marketingEmails}
                aria-label="Toggle marketing and promotional updates"
                onClick={() =>
                  updateNotificationPreferences({
                    marketingEmails: !notificationPrefs.marketingEmails,
                  })
                }
                className={`min-w-[52px] min-h-[36px] px-2.5 rounded-lg border-[1.5px] text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  notificationPrefs.marketingEmails
                    ? 'bg-brand-green text-brand-primary-fg border-brand-border-strong'
                    : 'bg-brand-stone border-brand-border text-brand-ink'
                }`}
              >
                {notificationPrefs.marketingEmails ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 ui-card p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-green-soft text-brand-green flex items-center justify-center shrink-0">
              <Cookie className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="type-h2 text-brand-ink">Privacy, cookie &amp; account data controls</h2>
              <p className="type-support text-brand-muted mt-0.5">
                Review or withdraw optional storage consent, export your saved marketplace records, or clear local profile data from this browser.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-brand-cream/55 border border-brand-border p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-brand-ink">Current cookie &amp; storage choices</span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={openPreferences}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-brand-border bg-brand-surface hover:border-brand-green font-semibold text-brand-ink cursor-pointer"
                >
                  Cookie Preferences
                </button>
                {anyOptionalConsentEnabled && (
                  <button
                    type="button"
                    onClick={withdrawOptionalConsent}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-brand-danger/40 bg-brand-surface hover:bg-brand-cream font-semibold text-brand-danger cursor-pointer"
                  >
                    Withdraw optional consent
                  </button>
                )}
              </div>
            </div>
            <p className="text-brand-muted">
              Necessary: <strong className="text-brand-ink">Active</strong> · Functional:{' '}
              <strong className="text-brand-ink">{consent.categories.functional ? 'Allowed' : 'Off'}</strong> · Analytics:{' '}
              <strong className="text-brand-ink">{consent.categories.analytics ? 'Allowed' : 'Off'}</strong> · Marketing:{' '}
              <strong className="text-brand-ink">{consent.categories.marketing ? 'Allowed' : 'Off'}</strong>.{' '}
              <Link to="/privacy" className="font-semibold text-brand-green hover:underline">
                Privacy Policy
              </Link>{' '}
              ·{' '}
              <Link to="/cookies" className="font-semibold text-brand-green hover:underline">
                Cookie Policy
              </Link>
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleDownloadDataExport}
              className="type-btn min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-brand-border bg-brand-surface hover:border-brand-green text-brand-ink cursor-pointer"
            >
              <Download className="w-4 h-4 text-brand-green" aria-hidden="true" />
              Export My Data (JSON)
            </button>

            <button
              type="button"
              onClick={() => setDeleteDialogOpen(true)}
              className="type-btn min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-brand-danger/50 bg-brand-surface hover:bg-brand-cream text-brand-danger cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Delete Account &amp; Local Data
            </button>
          </div>

          <p className="text-[11px] text-brand-muted leading-relaxed">
            Safety reports saved locally: <strong className="tabular-nums text-brand-ink">{safetyReports.length}</strong>. Export includes your local profile, saved addresses, orders, offers, messages, reviews, and preference settings.
          </p>
        </section>
      </div>

      {/* Delete Local Account Confirmation Dialog */}
      {deleteDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          onClick={() => setDeleteDialogOpen(false)}
        >
          <div
            ref={deleteDialogRef}
            onClick={(e) => e.stopPropagation()}
            className="bg-brand-surface w-full max-w-md rounded-xl border-[1.5px] border-brand-border-strong shadow-[var(--th-shadow-md)] overflow-hidden"
          >
            <div className="px-5 py-4 border-b-[1.5px] border-brand-border bg-brand-surface-alt flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-brand-terracotta" aria-hidden="true" />
                <h3 id="delete-account-title" className="font-display font-bold text-base text-brand-ink">
                  Delete account &amp; local data?
                </h3>
              </div>
              <button
                ref={deleteCloseRef}
                type="button"
                onClick={() => setDeleteDialogOpen(false)}
                aria-label="Close delete confirmation"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[0.625rem] text-brand-muted hover:text-brand-ink hover:bg-brand-cream cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-brand-muted leading-relaxed">
                This will sign you out and remove your local profile, saved addresses, cart, wishlist, and notification preferences from this browser.
              </p>
              <p className="text-xs text-brand-muted rounded-lg bg-brand-surface-alt border border-brand-border p-3 leading-relaxed">
                Completed transaction logs, dispute records, or fraud-prevention records may be retained where required for accounting and safety compliance.
              </p>
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteDialogOpen(false)}
                  className="ui-btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteLocalProfileData();
                    setDeleteDialogOpen(false);
                  }}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[0.625rem] border-[1.5px] border-brand-border-strong bg-brand-terracotta-surface hover:bg-[var(--th-accent-terracotta-surface-hover)] text-brand-terracotta-surface-fg text-sm font-bold shadow-[var(--th-shadow-sm)] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-[background-color,transform,box-shadow] duration-150 cursor-pointer"
                >
                  Confirm deletion
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
