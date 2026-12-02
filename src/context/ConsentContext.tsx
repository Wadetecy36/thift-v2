import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  CONSENT_VERSION,
  DEFAULT_CONSENT_STATE,
  normalizeConsentState,
} from '../lib/marketplaceRules';
import { ConsentCategories, ConsentState } from '../types/marketplace';

export const COOKIE_CONSENT_STORAGE_KEY = 'thrifted_cookie_consent_v1';

function loadConsentState(): ConsentState {
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) return DEFAULT_CONSENT_STATE;
    return normalizeConsentState(JSON.parse(raw));
  } catch {
    return DEFAULT_CONSENT_STATE;
  }
}

export interface ConsentCategoryUpdate {
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
}

interface ConsentContextValue {
  consent: ConsentState;
  needsBanner: boolean;
  preferencesOpen: boolean;
  openPreferences: () => void;
  closePreferences: () => void;
  acceptAll: () => void;
  rejectNonEssential: () => void;
  savePreferences: (categories: ConsentCategoryUpdate) => void;
  withdrawOptionalConsent: () => void;
  hasConsentFor: (category: keyof ConsentCategories) => boolean;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);

function clearOptionalConvenienceStorage() {
  try {
    localStorage.removeItem('thrifted_v2_recent');
    localStorage.removeItem('thrifted_v2_recent_searches');
  } catch {
    // Ignore storage errors
  }
}

export function ConsentProvider({ children }: { children: React.ReactNode }) {
  const [consent, setConsent] = useState<ConsentState>(() => loadConsentState());
  const [preferencesOpen, setPreferencesOpen] = useState(false);

  const persistConsent = useCallback((next: ConsentState) => {
    setConsent(next);
    try {
      localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    if (!next.categories.functional) {
      clearOptionalConvenienceStorage();
    }
  }, []);

  useEffect(() => {
    if (!consent.categories.functional) {
      clearOptionalConvenienceStorage();
    }
  }, [consent.categories.functional]);

  const openPreferences = useCallback(() => setPreferencesOpen(true), []);
  const closePreferences = useCallback(() => setPreferencesOpen(false), []);

  const acceptAll = useCallback(() => {
    persistConsent({
      version: CONSENT_VERSION,
      decided: true,
      updatedAt: new Date().toISOString(),
      categories: {
        necessary: true,
        functional: true,
        analytics: true,
        marketing: true,
      },
    });
    setPreferencesOpen(false);
  }, [persistConsent]);

  const rejectNonEssential = useCallback(() => {
    persistConsent({
      version: CONSENT_VERSION,
      decided: true,
      updatedAt: new Date().toISOString(),
      categories: {
        necessary: true,
        functional: false,
        analytics: false,
        marketing: false,
      },
    });
    setPreferencesOpen(false);
  }, [persistConsent]);

  const savePreferences = useCallback(
    (categories: ConsentCategoryUpdate) => {
      persistConsent({
        version: CONSENT_VERSION,
        decided: true,
        updatedAt: new Date().toISOString(),
        categories: {
          necessary: true,
          functional: Boolean(categories.functional),
          analytics: Boolean(categories.analytics),
          marketing: Boolean(categories.marketing),
        },
      });
      setPreferencesOpen(false);
    },
    [persistConsent]
  );

  const withdrawOptionalConsent = useCallback(() => {
    persistConsent({
      version: CONSENT_VERSION,
      decided: true,
      updatedAt: new Date().toISOString(),
      categories: {
        necessary: true,
        functional: false,
        analytics: false,
        marketing: false,
      },
    });
  }, [persistConsent]);

  const hasConsentFor = useCallback(
    (category: keyof ConsentCategories) => {
      if (category === 'necessary') return true;
      return Boolean(consent.decided && consent.categories[category]);
    },
    [consent]
  );

  return (
    <ConsentContext.Provider
      value={{
        consent,
        needsBanner: !consent.decided,
        preferencesOpen,
        openPreferences,
        closePreferences,
        acceptAll,
        rejectNonEssential,
        savePreferences,
        withdrawOptionalConsent,
        hasConsentFor,
      }}
    >
      {children}
    </ConsentContext.Provider>
  );
}

export function useConsent(): ConsentContextValue {
  const ctx = useContext(ConsentContext);
  if (!ctx) {
    throw new Error('useConsent must be used inside ConsentProvider');
  }
  return ctx;
}
