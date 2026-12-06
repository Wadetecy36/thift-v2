import { useCallback, useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { animate, stagger, svg, utils } from 'animejs';
import { useAccessibility } from '../context/AccessibilityContext';

interface LoadingScreenProps {
  visible: boolean;
  onComplete: () => void;
  /** Optional future video asset path when ready to swap in user's loading video */
  videoSrc?: string;
}

/* ------------------------------------------------------------------ */
/* Design tokens (flat archival editorial palette, hard-coded on purpose
   so the intro never depends on the site's theme variables)            */
/* ------------------------------------------------------------------ */
const C = {
  forest: '#15281F',
  ivory: '#F6F3EC',
  ivoryMuted: '#E6E0D6',
  ivoryQuiet: '#D3CDC2',
  ochre: '#D99B2D',
  terracotta: '#A63F29',
} as const;

const DISPLAY_FONT = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Georgia, serif';
const UI_FONT = '"DM Sans", system-ui, -apple-system, sans-serif';

const WORDMARK = 'THRIFTED'.split('');
const SLOGAN = 'Ghana’s curated thrift marketplace';
const SLOGAN_WORDS = SLOGAN.split(' ');

/* Timing (ms). Stage 1 → 2 → 3, ~3.4s end to end. */
const COLLAPSE_AT = 1150; // wordmark has landed and held briefly
const SLOGAN_AT = COLLAPSE_AT + 1040; // emblem has finished drawing
const TOTAL_MS = SLOGAN_AT + 1250; // slogan lands + short hold
const REDUCED_MS = 400;
const NUDGE_PX = 34; // emblem lifts to make room for the slogan

type Pausable = { pause: () => unknown };

/**
 * Runs the whole 3-stage sequence against the DOM under `root`.
 * Returns a cleanup that cancels every timer and pauses every animation,
 * so React 19 StrictMode's mount → unmount → mount never double-plays or freezes.
 * Every tween uses explicit from-values, so a re-run always starts clean.
 */
function playSequence(root: HTMLElement, finish: () => void): () => void {
  const timers: number[] = [];
  const anims: Pausable[] = [];
  let cancelled = false;

  const later = (fn: () => void, ms: number) => {
    timers.push(
      window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms),
    );
  };

  const cleanup = () => {
    cancelled = true;
    timers.forEach((t) => window.clearTimeout(t));
    anims.forEach((a) => a.pause());
  };

  const one = <T extends Element>(selector: string) => root.querySelector<T>(selector);
  const many = <T extends Element>(selector: string) =>
    Array.from(root.querySelectorAll<T>(selector));

  const letters = many<HTMLElement>('[data-letter]');
  const rises = many<HTMLElement>('[data-rise]');
  const frames = many<HTMLElement>('[data-frame]');
  const sloganWords = many<HTMLElement>('[data-slogan-word]');
  const group = one<HTMLElement>('[data-emblem-group]');
  const tile = one<HTMLElement>('[data-tile]');
  const hook = one<SVGPathElement>('[data-hook]');
  const shoulders = one<SVGPathElement>('[data-shoulders]');
  const stitch = one<SVGLineElement>('[data-stitch]');
  const rule = one<HTMLElement>('[data-rule]');
  const progress = one<HTMLElement>('[data-progress]');

  if (
    letters.length === 0 ||
    !group ||
    !tile ||
    !hook ||
    !shoulders ||
    !stitch ||
    !rule ||
    !progress
  ) {
    // Markup missing for some reason: never trap the visitor on the intro.
    later(finish, REDUCED_MS);
    return cleanup;
  }

  // Drawable proxies for the emblem strokes; start fully undrawn.
  const hookD = svg.createDrawable(hook);
  const shouldersD = svg.createDrawable(shoulders);
  const stitchD = svg.createDrawable(stitch);
  utils.set(hookD, { draw: '0 0' });
  utils.set(shouldersD, { draw: '0 0' });
  utils.set(stitchD, { draw: '0 0' });

  /* Quiet bottom progress line runs the whole intro. */
  anims.push(
    animate(progress, {
      scaleX: [0, 1],
      duration: TOTAL_MS - 120,
      ease: 'linear',
    }),
  );

  /* ---------------- Stage 1: wordmark only ---------------- */
  anims.push(
    // Hairline frames draw outward from the centre.
    animate(frames, {
      scaleX: [0, 1],
      duration: 720,
      delay: stagger(90),
      ease: 'outExpo',
    }),
    // Letters rise out of their masks.
    animate(rises, {
      translateY: ['1.3em', '0em'],
      duration: 600,
      delay: stagger(48, { start: 140 }),
      ease: 'outExpo',
    }),
  );

  /* ---------------- Stage 2: collapse into the emblem ---------------- */
  const collapse = () => {
    // Measure at the moment of collapse so late web-font swaps can't skew it.
    const target = group.getBoundingClientRect();
    const cx = target.left + target.width / 2;
    const cy = target.top + target.height / 2;

    const dx: number[] = [];
    const dy: number[] = [];
    letters.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      dx[i] = cx - (r.left + r.width / 2);
      dy[i] = cy - (r.top + r.height / 2);
    });

    // Every glyph is pulled to one point.
    letters.forEach((el, i) => {
      anims.push(
        animate(el, {
          translateX: dx[i] ?? 0,
          translateY: dy[i] ?? 0,
          scale: [1, 0.12],
          opacity: [1, 0],
          duration: 460,
          ease: 'inExpo',
        }),
      );
    });

    anims.push(
      animate(frames, {
        scaleX: [1, 0],
        opacity: [1, 0],
        duration: 380,
        ease: 'inExpo',
      }),

      // At the peak the point blooms into the ivory tile.
      animate(tile, { opacity: [0, 1], duration: 60, delay: 380, ease: 'linear' }),
      animate(tile, { scale: [0.06, 1], duration: 520, delay: 380, ease: 'outExpo' }),

      // Hanger hook → shoulders → terracotta stitch, drawn in order.
      animate(hook, { opacity: [0, 1], duration: 1, delay: 470 }),
      animate(hookD, { draw: ['0 0', '0 1'], duration: 320, delay: 470, ease: 'outQuad' }),
      animate(shoulders, { opacity: [0, 1], duration: 1, delay: 560 }),
      animate(shouldersD, { draw: ['0 0', '0 1'], duration: 400, delay: 560, ease: 'outQuad' }),
      animate(stitch, { opacity: [0, 1], duration: 1, delay: 820 }),
      animate(stitchD, { draw: ['0 0', '0 1'], duration: 220, delay: 820, ease: 'outQuad' }),
    );
  };

  /* ---------------- Stage 3: slogan underneath ---------------- */
  const revealSlogan = () => {
    anims.push(
      animate(group, {
        translateY: [0, -NUDGE_PX],
        duration: 440,
        ease: 'inOutQuart',
      }),
      animate(rule, { scaleX: [0, 1], duration: 420, delay: 140, ease: 'outExpo' }),
      animate(sloganWords, {
        translateY: ['1.2em', '0em'],
        duration: 520,
        delay: stagger(65, { start: 240 }),
        ease: 'outExpo',
      }),
    );
  };

  later(collapse, COLLAPSE_AT);
  later(revealSlogan, SLOGAN_AT);
  later(finish, TOTAL_MS);

  return cleanup;
}

export function LoadingScreen({ visible, onComplete, videoSrc }: LoadingScreenProps) {
  const { preferences } = useAccessibility();
  const systemReduced = useReducedMotion();
  const reduced = preferences.reduceMotion || Boolean(systemReduced);

  const rootRef = useRef<HTMLDivElement>(null);
  const onCompleteRef = useRef(onComplete);
  const doneRef = useRef(false);

  // Keep the latest callback without restarting the sequence when the parent re-renders.
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Fires at most once per showing, whether from the timer, Skip, or Escape.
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

    let stop: () => void;
    if (reduced) {
      const t = window.setTimeout(finish, REDUCED_MS);
      stop = () => window.clearTimeout(t);
    } else if (videoSrc) {
      const t = window.setTimeout(finish, TOTAL_MS);
      stop = () => window.clearTimeout(t);
    } else if (rootRef.current) {
      stop = playSequence(rootRef.current, finish);
    } else {
      const t = window.setTimeout(finish, REDUCED_MS);
      stop = () => window.clearTimeout(t);
    }

    return () => {
      window.removeEventListener('keydown', onKey);
      stop();
    };
  }, [visible, reduced, videoSrc, finish]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          ref={rootRef}
          role="status"
          aria-label="Loading THRIFTED marketplace"
          initial={false}
          exit={
            reduced
              ? { opacity: 0, transition: { duration: 0.2, ease: 'easeOut' } }
              : { y: '-100%', transition: { duration: 0.65, ease: [0.76, 0, 0.24, 1] } }
          }
          className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-6"
          style={{ backgroundColor: C.forest, color: C.ivory, fontFamily: UI_FONT }}
        >
          <span className="sr-only">{SLOGAN}</span>

          {videoSrc ? (
            <video
              src={videoSrc}
              autoPlay
              muted
              playsInline
              onEnded={finish}
              className="w-full max-w-md rounded-2xl object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="relative grid h-[340px] w-full max-w-xl place-items-center"
            >
              {/* ---- Stage 1: wordmark ---- */}
              <div
                className="relative col-start-1 row-start-1 px-5 py-4"
                style={{ visibility: reduced ? 'hidden' : 'visible' }}
              >
                <div
                  data-frame
                  className="absolute inset-x-0 top-0 flex items-center justify-between"
                  style={{ transform: 'scaleX(0)' }}
                >
                  <i className="block size-1" style={{ backgroundColor: C.terracotta }} />
                  <i className="block h-px flex-1" style={{ backgroundColor: C.ochre }} />
                  <i className="block size-1" style={{ backgroundColor: C.terracotta }} />
                </div>

                <div
                  className="flex"
                  style={{
                    fontFamily: DISPLAY_FONT,
                    fontWeight: 600,
                    fontSize: 'clamp(1.75rem, 8.5vw, 3.75rem)',
                    lineHeight: 1.1,
                    color: C.ivory,
                  }}
                >
                  {WORDMARK.map((ch, i) => (
                    <span
                      key={i}
                      data-letter
                      className="inline-block overflow-hidden"
                      style={{ padding: '0.1em 0.07em' }}
                    >
                      <span
                        data-rise
                        className="inline-block"
                        style={{ transform: 'translateY(1.3em)' }}
                      >
                        {ch}
                      </span>
                    </span>
                  ))}
                </div>

                <div
                  data-frame
                  className="absolute inset-x-0 bottom-0 flex items-center justify-between"
                  style={{ transform: 'scaleX(0)' }}
                >
                  <i className="block size-1" style={{ backgroundColor: C.terracotta }} />
                  <i className="block h-px flex-1" style={{ backgroundColor: C.ochre }} />
                  <i className="block size-1" style={{ backgroundColor: C.terracotta }} />
                </div>
              </div>

              {/* ---- Stage 2: emblem (tile) ---- */}
              <div
                data-emblem-group
                className="relative col-start-1 row-start-1 grid place-items-center"
                style={{ transform: reduced ? `translateY(-${NUDGE_PX}px)` : 'translateY(0px)' }}
              >
                <div
                  data-tile
                  className="col-start-1 row-start-1"
                  style={{
                    opacity: reduced ? 1 : 0,
                    transform: reduced ? 'none' : 'scale(0.06)',
                  }}
                >
                  <svg width="96" height="96" viewBox="0 0 96 96" fill="none">
                    <rect width="96" height="96" rx="24" fill={C.ivory} />
                    <path
                      data-hook
                      d="M42 32.4C42 28.32 44.88 25.2 48.72 25.2C52.56 25.2 55.2 27.84 55.2 31.2C55.2 34.32 52.8 36.24 48 38.88"
                      stroke={C.forest}
                      strokeWidth="5.5"
                      strokeLinecap="round"
                      style={{ opacity: reduced ? 1 : 0 }}
                    />
                    <path
                      data-shoulders
                      d="M48 39.6L24 55.68C22.32 56.88 23.04 59.52 25.2 59.52H70.8C72.96 59.52 73.68 56.88 72 55.68L48 39.6Z"
                      stroke={C.forest}
                      strokeWidth="5.5"
                      strokeLinejoin="round"
                      style={{ opacity: reduced ? 1 : 0 }}
                    />
                    <line
                      data-stitch
                      x1="32.4"
                      y1="70.8"
                      x2="63.6"
                      y2="70.8"
                      stroke={C.terracotta}
                      strokeWidth="4.8"
                      strokeLinecap="round"
                      style={{ opacity: reduced ? 1 : 0 }}
                    />
                  </svg>
                </div>
              </div>

              {/* ---- Stage 3: slogan under the emblem ---- */}
              <div
                className="absolute inset-x-0 flex flex-col items-center"
                style={{ top: 'calc(50% + 58px)' }}
              >
                <span
                  data-rule
                  className="block h-px w-14"
                  style={{
                    backgroundColor: C.ochre,
                    transform: reduced ? 'none' : 'scaleX(0)',
                  }}
                />
                <p
                  className="mt-4 flex max-w-[20rem] flex-wrap justify-center gap-x-[0.35em] text-center text-[0.9375rem] sm:text-base"
                  style={{ color: C.ivoryMuted, letterSpacing: '0.02em', lineHeight: 1.4 }}
                >
                  {SLOGAN_WORDS.map((word) => (
                    <span key={word} className="inline-block overflow-hidden py-[0.15em]">
                      <span
                        data-slogan-word
                        className="inline-block"
                        style={{ transform: reduced ? 'none' : 'translateY(1.2em)' }}
                      >
                        {word}
                      </span>
                    </span>
                  ))}
                </p>
              </div>
            </div>
          )}

          {/* Skip + quiet progress line */}
          <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-1 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
            <motion.button
              type="button"
              onClick={finish}
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.4 }}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-md px-4 text-[0.8125rem] font-medium tracking-[0.04em] text-[#D3CDC2] transition-colors hover:text-[#F6F3EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D99B2D]"
            >
              Skip intro
            </motion.button>

            {!reduced && !videoSrc && (
              <div
                className="h-[2px] w-40 overflow-hidden"
                style={{ backgroundColor: 'rgba(246, 243, 236, 0.12)' }}
              >
                <div
                  data-progress
                  className="h-full w-full origin-left"
                  style={{ backgroundColor: C.ochre, transform: 'scaleX(0)' }}
                />
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
