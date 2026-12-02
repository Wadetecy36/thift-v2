import { useEffect, useRef, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const ANDROID_APK_URL = '/downloads/thrifted-ghana.apk';
export const ANDROID_APK_FILENAME = 'THRIFTED-Ghana.apk';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
  label?: string;
}

export function AndroidApkDownloadLink({
  variant = 'compact',
  label = 'Download Android APK',
}: PWAInstallButtonProps) {
  const { isAndroidApp } = usePWAInstall();

  if (isAndroidApp) {
    return null;
  }

  const linkClasses =
    variant === 'card'
      ? 'type-btn min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white transition-colors'
      : 'min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-xs font-semibold text-white transition-colors whitespace-nowrap';

  return (
    <a
      href={ANDROID_APK_URL}
      download={ANDROID_APK_FILENAME}
      className={linkClasses}
    >
      <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </a>
  );
}

export function PWAInstallButton({
  variant = 'compact',
  label = 'Install App',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!guideOpen) return;
    const timer = window.setTimeout(() => closeBtnRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [guideOpen]);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) return;
      return;
    }
    setGuideOpen(true);
  };

  const buttonClasses =
    variant === 'card'
      ? 'type-btn min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-brand-green bg-brand-green-soft/60 hover:bg-brand-green-soft text-brand-green-dark transition-colors cursor-pointer'
      : 'min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-green/40 bg-brand-green-soft/60 hover:bg-brand-green-soft text-xs font-semibold text-brand-green-dark transition-colors cursor-pointer whitespace-nowrap';

  const buttonText = isInstallable
    ? label
    : isIOS
      ? 'Install on iOS'
      : isAndroid
        ? 'Install Web App'
        : 'Install on Phone';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={buttonClasses}
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>{buttonText}</span>
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          onClick={() => setGuideOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-brand-surface w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-brand-border shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-brand-border flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-brand-green" aria-hidden="true" />
                <h2 id="pwa-install-guide-title" className="font-display font-bold text-base text-brand-ink">
                  {isIOS ? 'Install THRIFTED on iPhone / iPad' : 'Get THRIFTED on Android'}
                </h2>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install instructions"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-brand-muted hover:text-brand-ink hover:bg-brand-cream cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 text-sm text-brand-muted">
              {isIOS ? (
                <ol className="list-decimal pl-5 space-y-2 text-brand-ink">
                  <li>Open THRIFTED directly in Safari on your iPhone or iPad.</li>
                  <li>
                    Tap the <strong>Share</strong> button in the Safari toolbar.
                  </li>
                  <li>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </li>
                </ol>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl bg-brand-cream border border-brand-border p-3.5 space-y-2.5">
                    <p className="text-xs font-semibold text-brand-ink">
                      Option 1: Direct Android App (.apk · Android 7.0+)
                    </p>
                    <a
                      href={ANDROID_APK_URL}
                      download={ANDROID_APK_FILENAME}
                      className="type-btn min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white transition-colors"
                    >
                      <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Download THRIFTED-Ghana.apk</span>
                    </a>
                    <p className="text-xs text-brand-muted leading-relaxed">
                      Open the downloaded APK file on your phone and allow installs from your browser if prompted.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-brand-ink">
                      Option 2: Install via Chrome
                    </p>
                    <ol className="list-decimal pl-5 space-y-1.5 text-xs text-brand-ink leading-relaxed">
                      <li>Open the shared app link directly in Google Chrome on Android.</li>
                      <li>Tap the Chrome <strong>⋮ menu</strong> → <strong>Add to Home screen</strong> → <strong>Install</strong>.</li>
                    </ol>
                  </div>
                </div>
              )}

              <p className="text-xs text-brand-muted rounded-lg bg-brand-cream border border-brand-border p-3 leading-relaxed">
                Both the Android APK and Chrome web app support offline browsing and local storage persistence for your cart, saved items, and listings.
              </p>

              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="type-btn w-full min-h-[44px] py-2.5 rounded-lg border border-brand-border hover:bg-brand-cream text-brand-ink cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
