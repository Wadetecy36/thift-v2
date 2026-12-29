import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useAccessibility } from '../context/AccessibilityContext';

interface LoadingScreenProps {
  visible: boolean;
  onComplete: () => void;
  /** Optional video asset path when swapping in a pre-rendered intro clip */
  videoSrc?: string;
}

const DISPLAY_FONT = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Georgia, serif';
const UI_FONT = '"DM Sans", system-ui, -apple-system, sans-serif';
const SLOGAN = 'Ghana’s curated thrift marketplace';

/* Timing (ms) */
const REVEAL_AT = 1500;
const TOTAL_MS = 3400;
const REDUCED_MS = 400;

/* Garment silhouettes & palette */
const TEE = 'M34 34L18 42L8 62L22 68L27 60V108H73V60L78 68L92 62L82 42L66 34Q50 48 34 34Z';
const DRESS = 'M38 34L30 52L40 62L20 118H80L60 62L70 52L62 34Q50 46 38 34Z';
const JACKET = 'M36 33L20 42L10 92L24 95L29 66V110H71V66L76 95L90 92L80 42L64 33L50 62Z';

const GARMENTS = [
  { d: TEE, fill: '#FACC15' }, // Yellow
  { d: DRESS, fill: '#FB7185' }, // Pink
  { d: JACKET, fill: '#F7F5F2' }, // Off-white
  { d: DRESS, fill: '#34D399' }, // Green
  { d: TEE, fill: '#FB923C' }, // Orange
] as const;

const MIDDLE = 2;

function Garment({ d, fill }: { d: string; fill: string }) {
  return (
    <svg viewBox="0 0 100 124" className="block w-full overflow-visible" fill="none">
      <path
        d="M50 24V15C50 12 58 12 58 7C58 -1 44 -1 43 7M50 24L22 42H78Z"
        stroke="#F7F5F2"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d={d} fill={fill} />
    </svg>
  );
}

function Rail({ still }: { still: boolean }) {
  const [revealed, setRevealed] = useState(still);

  useEffect(() => {
    if (still) {
      setRevealed(true);
      return;
    }
    setRevealed(false);
    const t = window.setTimeout(() => setRevealed(true), REVEAL_AT);
    return () => window.clearTimeout(t);
  }, [still]);

  return (
    <div aria-hidden="true" className="relative h-[340px] w-full max-w-[448px] sm:h-[360px]">
      {/* Yellow hanging rail */}
      <motion.div
        className="absolute inset-x-0 top-[7px] h-[3px] origin-center rounded-full bg-[#FACC15]"
        initial={still ? false : { scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      />

      {/* Five garments: spring slide in, damped swing, outer 4 part away at REVEAL_AT */}
      <div className="relative flex justify-center">
        {GARMENTS.map((garment, i) => {
          const isMiddle = i === MIDDLE;
          return (
            <motion.div
              key={i}
              className="w-[20%]"
              animate={
                revealed && !isMiddle
                  ? { x: i < MIDDLE ? -420 : 420, opacity: 0 }
                  : { x: 0, opacity: 1 }
              }
              transition={{ duration: 0.55, ease: [0.7, 0, 0.3, 1] }}
            >
              <motion.div
                initial={still ? false : { x: 420, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{
                  type: 'spring',
                  stiffness: 170,
                  damping: 22,
                  delay: 0.2 + i * 0.1,
                }}
              >
                <motion.div
                  style={{ originX: 0.5, originY: 0.05 }}
                  initial={still ? false : { rotate: 18 }}
                  animate={{ rotate: still ? 0 : [18, -12, 7, -4, 2, 0] }}
                  transition={{
                    duration: 1.5,
                    ease: 'easeInOut',
                    delay: 0.3 + i * 0.1,
                  }}
                >
                  <Garment d={garment.d} fill={garment.fill} />
                </motion.div>
              </motion.div>
            </motion.div>
          );
        })}
      </div>

      {/* Hanging THRIFTED price tag */}
      {revealed && (
        <motion.div
          className="absolute inset-x-0 top-[84px] flex flex-col items-center"
          style={{ originY: 0 }}
          initial={still ? false : { y: -30, opacity: 0, rotate: -14 }}
          animate={{ y: 0, opacity: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 130, damping: 8, delay: 0.15 }}
        >
          <span className="block h-[40px] w-px bg-[#F7F5F2]" />
          <div className="relative rounded-xl bg-[#F7F5F2] px-6 pb-4 pt-7 text-[#064E3B] shadow-md">
            <span className="absolute left-1/2 top-[10px] h-[10px] w-[10px] -translate-x-1/2 rounded-full bg-[#064E3B]" />
            <span
              className="block leading-none"
              style={{
                fontFamily: DISPLAY_FONT,
                fontWeight: 600,
                fontSize: 'clamp(1.9rem, 9vw, 2.75rem)',
              }}
            >
              THRIFTED
            </span>
          </div>
        </motion.div>
      )}

      {/* Ghana-focused slogan */}
      {revealed && (
        <motion.p
          className="absolute inset-x-0 bottom-6 m-0 text-center text-base text-[#DCFCE7]"
          initial={still ? false : { y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.55, ease: 'easeOut' }}
        >
          {SLOGAN}
        </motion.p>
      )}
    </div>
  );
}

export function LoadingScreen({ visible, onComplete, videoSrc }: LoadingScreenProps) {
  const { preferences } = useAccessibility();
  const systemReduced = useReducedMotion();
  const reduced = preferences.reduceMotion || Boolean(systemReduced);

  const onCompleteRef = useRef(onComplete);
  const doneRef = useRef(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    onCompleteRef.current();
  }, []);

  useEffect(() => {
    if (!visible) return;
    doneRef.current = false;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    const t = window.setTimeout(finish, reduced ? REDUCED_MS : TOTAL_MS);

    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(t);
    };
  }, [visible, reduced, finish]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-label="Loading THRIFTED marketplace"
          onClick={finish}
          initial={false}
          exit={
            reduced
              ? { opacity: 0, transition: { duration: 0.2, ease: 'easeOut' } }
              : { y: '-100%', transition: { duration: 0.65, ease: [0.76, 0, 0.24, 1] } }
          }
          className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#064E3B] px-4 text-[#F7F5F2]"
          style={{ fontFamily: UI_FONT }}
        >
          <span className="sr-only">{SLOGAN}</span>
          {videoSrc && !reduced ? (
            <video
              src={videoSrc}
              autoPlay
              muted
              playsInline
              onEnded={finish}
              className="w-full max-w-[448px] rounded-2xl object-cover"
            />
          ) : (
            <Rail still={reduced} />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default LoadingScreen;
