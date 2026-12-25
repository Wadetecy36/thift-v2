import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Camera,
  Check,
  Cookie,
  Download,
  Edit3,
  Handshake,
  Loader2,
  LogOut,
  MapPin,
  Package,
  Plus,
  Save,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { GHANA_LOCATIONS } from '../data/mockData';
import { useConsent } from '../context/ConsentContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { isValidGhanaPhone } from '../lib/format';
import {
  extractR2MediaKeyFromUrl,
  getMediaClient,
  validateMediaFile,
} from '../lib/media/client';
import { Link } from '../lib/router';
import { GhanaLocation, SavedAddress } from '../types/marketplace';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';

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
  const {
    user,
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
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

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
      {/* Header + Quick Account Hub Links */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-brand-border">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-brand-ink">
            Profile &amp; Saved Addresses
          </h1>
          <p className="text-sm text-brand-muted mt-1">
            Manage your contact details, shop info, and Ghana delivery landmarks for faster checkout.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/orders"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:border-brand-green"
          >
            <Package className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
            My Orders
          </Link>
          <Link
            to="/offers"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:border-brand-green"
          >
            <Handshake className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
            My Offers
          </Link>
          <Link
            to="/seller/dashboard"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand-green text-white text-xs font-semibold hover:bg-brand-green-dark"
          >
            <Store className="w-3.5 h-3.5" aria-hidden="true" />
            Seller Hub
          </Link>
        </div>
      </div>

      {/* Main Split: Editable Profile + Saved Addresses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Personal Profile */}
        <section className="lg:col-span-6 bg-brand-surface border border-brand-border rounded-2xl p-5 sm:p-6 space-y-5">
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
                className="min-h-[44px] px-4 py-2 rounded-lg border border-brand-border text-sm font-semibold text-brand-ink hover:border-brand-green"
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
                    <h2 className="font-display font-bold text-lg text-brand-ink">
                      Account details
                    </h2>
                    <p className="text-xs text-brand-muted">
                      {firebaseUser?.emailVerified
                        ? 'Signed in with a verified Firebase account.'
                        : 'Signed in with Firebase. Verify your email for account recovery.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand-border text-xs font-semibold text-brand-muted hover:text-brand-orange cursor-pointer shrink-0"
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
                    <label htmlFor="prof-name" className="block text-xs font-semibold text-brand-ink mb-1">
                      Full name *
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-sm text-brand-ink"
                    />
                  </div>

                  <div>
                    <label htmlFor="prof-phone" className="block text-xs font-semibold text-brand-ink mb-1">
                      Mobile number *
                    </label>
                    <input
                      id="prof-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="024 555 0192"
                      className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-sm text-brand-ink tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="prof-email" className="block text-xs font-semibold text-brand-ink mb-1">
                    Email address
                  </label>
                  <input
                    id="prof-email"
                    type="email"
                    value={email}
                    readOnly
                    className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-sm text-brand-ink"
                  />
                  <p className="mt-1 text-[11px] text-brand-muted">Managed by your Firebase sign-in account.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="prof-loc" className="block text-xs font-semibold text-brand-ink mb-1">
                      Default neighbourhood
                    </label>
                    <select
                      id="prof-loc"
                      value={location}
                      onChange={(e) => setLocation(e.target.value as GhanaLocation)}
                      className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-sm text-brand-ink"
                    >
                      {GHANA_LOCATIONS.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="prof-shop" className="block text-xs font-semibold text-brand-ink mb-1">
                      Shop / closet name (optional)
                    </label>
                    <input
                      id="prof-shop"
                      type="text"
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder="e.g. Madina Thrift Rack"
                      className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-sm text-brand-ink"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="prof-bio" className="block text-xs font-semibold text-brand-ink mb-1">
                    Short bio (optional)
                  </label>
                  <textarea
                    id="prof-bio"
                    rows={2}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Share your sizing, pickup preferences, or closet style..."
                    className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-sm text-brand-ink"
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
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold transition-colors cursor-pointer"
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
                className="min-h-[44px] px-4 py-2 rounded-lg border border-brand-border text-sm font-semibold text-brand-ink hover:border-brand-green"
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
                    Sign in with Firebase to keep account access separate from browser demo data. Your saved addresses remain available as local checkout data.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <Link
                  to="/login"
                  className="px-4 py-2.5 rounded-lg border border-brand-border bg-brand-cream text-xs font-semibold text-brand-ink hover:border-brand-green"
                >
                  Sign in with email
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2.5 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:border-brand-green"
                >
                  Create account
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* Right: Saved Addresses */}
        <section className="lg:col-span-6 bg-brand-surface border border-brand-border rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg text-brand-ink">
                Saved addresses ({savedAddresses.length})
              </h2>
              <p className="text-xs text-brand-muted">
                Save your home, campus hostel, or meetup landmarks for 1-click checkout.
              </p>
            </div>
            {!addressFormOpen && (
              <button
                type="button"
                onClick={openNewAddressForm}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold shrink-0 cursor-pointer"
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
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                        addrLabel === preset
                          ? 'bg-brand-green text-white border-brand-green'
                          : 'bg-brand-surface border-brand-border text-brand-ink hover:border-brand-green'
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
                className="w-full min-h-[44px] py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold cursor-pointer"
              >
                {editingAddressId ? 'Update address' : 'Save address'}
              </button>
            </form>
          )}

          {/* Address Cards */}
          {savedAddresses.length === 0 ? (
            !addressFormOpen && (
              <div className="rounded-xl border border-dashed border-brand-border bg-brand-cream/40 p-8 text-center space-y-2.5">
                <MapPin className="w-6 h-6 text-brand-green mx-auto" />
                <p className="font-display font-bold text-sm text-brand-ink">No saved addresses yet</p>
                <p className="text-xs text-brand-muted max-w-xs mx-auto">
                  Add a home, hostel, or pickup landmark to pre-fill checkout automatically.
                </p>
                <button
                  type="button"
                  onClick={openNewAddressForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:border-brand-green cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-brand-green" />
                  Add first address
                </button>
              </div>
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
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-brand-green text-white text-[10px] font-bold">
                          <Check className="w-2.5 h-2.5" />
                          Default
                        </span>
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

                  <p className="text-xs font-medium text-brand-ink">
                    {addr.recipientName} · <span className="tabular-nums">{addr.phone}</span>
                  </p>
                  <p className="text-xs text-brand-muted flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-brand-green shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-brand-ink">{addr.location}:</strong> {addr.address}
                    </span>
                  </p>
                  {addr.instructions && (
                    <p className="text-[11px] text-brand-muted">Note: {addr.instructions}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Communication Preferences + Privacy & Data Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 bg-brand-surface border border-brand-border rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-green-soft text-brand-green flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="type-h2 text-brand-ink">Communication preferences</h2>
              <p className="type-support text-brand-muted mt-0.5">
                Stored locally in your browser. Promotional marketing stays off unless you actively opt in. No external emails or SMS are sent by this prototype.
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
              <span className="px-2.5 py-1 rounded-md bg-brand-green-soft text-brand-green-dark text-[11px] font-bold shrink-0">
                Always ON
              </span>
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
                className={`min-w-[52px] min-h-[32px] px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  notificationPrefs.offerUpdates
                    ? 'bg-brand-green text-white'
                    : 'bg-brand-stone border border-brand-border text-brand-ink'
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
                className={`min-w-[52px] min-h-[32px] px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  notificationPrefs.orderUpdates
                    ? 'bg-brand-green text-white'
                    : 'bg-brand-stone border border-brand-border text-brand-ink'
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
                className={`min-w-[52px] min-h-[32px] px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  notificationPrefs.marketingEmails
                    ? 'bg-brand-green text-white'
                    : 'bg-brand-stone border border-brand-border text-brand-ink'
                }`}
              >
                {notificationPrefs.marketingEmails ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 bg-brand-surface border border-brand-border rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-green-soft text-brand-green flex items-center justify-center shrink-0">
              <Cookie className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="type-h2 text-brand-ink">Privacy, cookie &amp; account data controls</h2>
              <p className="type-support text-brand-muted mt-0.5">
                Review or withdraw optional storage consent, export your local prototype records, or erase personal profile data from this browser.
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          onClick={() => setDeleteDialogOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-brand-surface w-full max-w-md rounded-2xl border border-brand-border shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-brand-border flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-brand-danger" aria-hidden="true" />
                <h3 id="delete-account-title" className="font-display font-bold text-base text-brand-ink">
                  Delete account &amp; local data?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteDialogOpen(false)}
                aria-label="Close delete confirmation"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-brand-muted hover:text-brand-ink hover:bg-brand-cream cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-brand-muted leading-relaxed">
                This will sign you out and remove your local profile, saved addresses, cart, wishlist, and notification preferences from this browser.
              </p>
              <p className="text-xs text-brand-muted rounded-lg bg-brand-cream border border-brand-border p-3 leading-relaxed">
                Real-world legal note: In a live production marketplace, certain completed transaction logs, dispute records, or fraud-prevention records may need to be retained for statutory accounting and safety periods.
              </p>
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteDialogOpen(false)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-lg border border-brand-border text-sm font-semibold text-brand-ink hover:bg-brand-cream cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteLocalProfileData();
                    setDeleteDialogOpen(false);
                  }}
                  className="flex-1 min-h-[44px] py-2.5 rounded-lg bg-brand-danger hover:opacity-95 text-white text-sm font-semibold cursor-pointer"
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
