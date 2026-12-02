import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useAccessibility } from '../context/AccessibilityContext';
import { BrandLogo } from './BrandLogo';

interface LoadingScreenProps {
  visible: boolean;
  onComplete: () => void;
  /** Optional future video asset path when ready to swap in user's loading video */
  videoSrc?: string;
}

export function LoadingScreen({ visible, onComplete, videoSrc }: LoadingScreenProps) {
  const { preferences } = useAccessibility();

  useEffect(() => {
    if (!visible) return;
    const prefersReduced =
      preferences.reduceMotion ||
      (typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const duration = prefersReduced ? 350 : 3200;

    const timer = window.setTimeout(() => {
      onComplete();
    }, duration);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onComplete();
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [visible, onComplete, preferences.reduceMotion]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-label="Loading THRIFTED marketplace"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] } }}
          className="fixed inset-0 z-50 bg-brand-green-dark text-white flex flex-col items-center justify-center px-6"
        >
          {videoSrc ? (
            <video
              src={videoSrc}
              autoPlay
              muted
              playsInline
              onEnded={onComplete}
              className="w-full max-w-md rounded-2xl object-cover"
            />
          ) : (
            <div className="flex flex-col items-center text-center max-w-xs w-full space-y-6">
              {/* Animated Custom Brand Logo */}
              <motion.div
                initial={{ opacity: 0, y: 14, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              >
                <BrandLogo size="lg" tone="light" animated />
              </motion.div>

              {/* Tagline reveal */}
              <motion.p
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className="text-xs sm:text-sm font-medium text-white/85 tracking-wide"
              >
                Ghana’s peer-to-peer thrift marketplace
              </motion.p>

              {/* Compositor-only progress sweep bar */}
              <div className="w-48 h-1.5 rounded-full bg-white/15 overflow-hidden">
                <motion.div
                  className="h-full w-full bg-brand-yellow origin-left rounded-full"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 2.9, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>

              {/* Clean skip option */}
              <motion.button
                type="button"
                onClick={onComplete}
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.9 }}
                transition={{ delay: 0.4 }}
                whileHover={{ opacity: 1 }}
                className="min-h-[44px] px-4 rounded-lg text-sm font-semibold text-white/90 hover:text-brand-yellow transition-colors cursor-pointer inline-flex items-center justify-center"
              >
                Enter marketplace →
              </motion.button>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
