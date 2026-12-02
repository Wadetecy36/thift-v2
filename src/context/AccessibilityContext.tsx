import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export interface AccessibilityPreferences {
  highContrast: boolean;
  largeText: boolean;
  reduceMotion: boolean;
  underlineLinks: boolean;
}

const DEFAULT_PREFERENCES: AccessibilityPreferences = {
  highContrast: false,
  largeText: false,
  reduceMotion: false,
  underlineLinks: false,
};

const STORAGE_KEY = 'thrifted_a11y_prefs';

function loadPreferences(): AccessibilityPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<AccessibilityPreferences>;
    return {
      highContrast: Boolean(parsed.highContrast),
      largeText: Boolean(parsed.largeText),
      reduceMotion: Boolean(parsed.reduceMotion),
      underlineLinks: Boolean(parsed.underlineLinks),
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

interface AccessibilityContextValue {
  preferences: AccessibilityPreferences;
  isModalOpen: boolean;
  openAccessibilityModal: () => void;
  closeAccessibilityModal: () => void;
  togglePreference: (key: keyof AccessibilityPreferences) => void;
  resetAccessibility: () => void;
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null);

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [preferences, setPreferences] = useState<AccessibilityPreferences>(() => loadPreferences());
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage quota errors in restricted browsing contexts
    }

    const root = document.documentElement;
    root.classList.toggle('a11y-high-contrast', preferences.highContrast);
    root.classList.toggle('a11y-large-text', preferences.largeText);
    root.classList.toggle('a11y-reduce-motion', preferences.reduceMotion);
    root.classList.toggle('a11y-underline-links', preferences.underlineLinks);
  }, [preferences]);

  const openAccessibilityModal = useCallback(() => setIsModalOpen(true), []);
  const closeAccessibilityModal = useCallback(() => setIsModalOpen(false), []);

  const togglePreference = useCallback((key: keyof AccessibilityPreferences) => {
    setPreferences((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const resetAccessibility = useCallback(() => {
    setPreferences(DEFAULT_PREFERENCES);
  }, []);

  return (
    <AccessibilityContext.Provider
      value={{
        preferences,
        isModalOpen,
        openAccessibilityModal,
        closeAccessibilityModal,
        togglePreference,
        resetAccessibility,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used inside AccessibilityProvider');
  }
  return ctx;
}
