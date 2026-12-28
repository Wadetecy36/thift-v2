'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'

interface LoadingScreenProps {
  visible: boolean
  onComplete: () => void
  /** Optional video asset path to show instead of the animation */
  videoSrc?: string
}

const SLOGAN = 'Ghana’s curated thrift marketplace'
const REVEAL_AT = 1500
const TOTAL_MS = 3400
const REDUCED_MS = 400

const TEE = 'M34 34L18 42L8 62L22 68L27 60V108H73V60L78 68L92 62L82 42L66 34Q50 48 34 34Z'
const DRESS = 'M38 34L30 52L40 62L20 118H80L60 62L70 52L62 34Q50 46 38 34Z'
const JACKET = 'M36 33L20 42L10 92L24 95L29 66V110H71V66L76 95L90 92L80 42L64 33L50 62Z'

const GARMENTS = [
  { d: TEE, fill: 'var(--intro-garment-1)' },
  { d: DRESS, fill: 'var(--intro-garment-2)' },
  { d: JACKET, fill: 'var(--intro-garment-3)' },
  { d: DRESS, fill: 'var(--intro-garment-4)' },
  { d: TEE, fill: 'var(--intro-garment-5)' },
]
const MIDDLE = 2

function Garment({ d, fill }: { d: string; fill: string }) {
  return (
    <svg viewBox="0 0 100 124" className="w-full overflow-visible" fill="none">
      <path
        d="M50 24V15C50 12 58 12 58 7C58 -1 44 -1 43 7M50 24L22 42H78Z"
        stroke="var(--intro-surface)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d={d} fill={fill} />
    </svg>
  )
}

function Rail({ still }: { still: boolean }) {
  const [revealed, setRevealed] = useState(still)

  useEffect(() => {
    if (still) return
    const t = window.setTimeout(() => setRevealed(true), REVEAL_AT)
    return () => window.clearTimeout(t)
  }, [still])

  return (
    <div aria-hidden="true" className="relative h-[360px] w-full max-w-md">
      <motion.div
        className="absolute inset-x-0 top-[7px] h-[3px] rounded-full bg-intro-accent"
        initial={still ? false : { scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      />

      <div className="relative flex justify-center">
        {GARMENTS.map((g, i) => {
          const middle = i === MIDDLE
          return (
            <motion.div
              key={i}
              className="w-1/5"
              animate={
                revealed && !middle
                  ? { x: i < MIDDLE ? -420 : 420, opacity: 0 }
                  : { x: 0, opacity: 1 }
              }
              transition={{ duration: 0.55, ease: [0.7, 0, 0.3, 1] }}
            >
              {/* Zip along the rail */}
              <motion.div
                initial={still ? false : { x: 420, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 170, damping: 22, delay: 0.2 + i * 0.1 }}
              >
                {/* Swing from the hook and settle */}
                <motion.div
                  style={{ originX: 0.5, originY: 0.05 }}
                  initial={still ? false : { rotate: 18 }}
                  animate={{ rotate: still ? 0 : [18, -12, 7, -4, 2, 0] }}
                  transition={{ duration: 1.5, ease: 'easeInOut', delay: 0.3 + i * 0.1 }}
                >
                  <Garment d={g.d} fill={g.fill} />
                </motion.div>
              </motion.div>
            </motion.div>
          )
        })}
      </div>

      {/* Price tag drops from the middle hanger */}
      {revealed && (
        <motion.div
          className="absolute inset-x-0 top-[84px] flex flex-col items-center"
          style={{ originY: 0 }}
          initial={still ? false : { y: -30, opacity: 0, rotate: -14 }}
          animate={{ y: 0, opacity: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 130, damping: 8, delay: 0.15 }}
        >
          <span className="block h-10 w-px bg-intro-surface" />
          <div className="relative rounded-xl bg-intro-surface px-6 pb-4 pt-7 text-intro-ink">
            <span className="absolute left-1/2 top-2.5 size-2.5 -translate-x-1/2 rounded-full bg-intro-ink" />
            <span className="font-serif text-[clamp(1.9rem,9vw,2.75rem)] font-semibold leading-none">
              THRIFTED
            </span>
          </div>
        </motion.div>
      )}

      {revealed && (
        <motion.p
          className="absolute inset-x-0 bottom-6 text-center text-base text-intro-muted"
          initial={still ? false : { y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.55, ease: 'easeOut' }}
        >
          {SLOGAN}
        </motion.p>
      )}
    </div>
  )
}

export function LoadingScreen({ visible, onComplete, videoSrc }: LoadingScreenProps) {
  const reduced = Boolean(useReducedMotion())

  const onCompleteRef = useRef(onComplete)
  const doneRef = useRef(false)

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  // Fires at most once per showing, whether from the timer, a tap, or Escape.
  const finish = useCallback(() => {
    if (doneRef.current) return
    doneRef.current = true
    onCompleteRef.current()
  }, [])

  useEffect(() => {
    if (!visible) return
    doneRef.current = false
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish()
    }
    window.addEventListener('keydown', onKey)
    const t = window.setTimeout(finish, reduced ? REDUCED_MS : TOTAL_MS)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(t)
    }
  }, [visible, reduced, finish])

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-label="Loading THRIFTED marketplace"
          onClick={finish}
          exit={
            reduced
              ? { opacity: 0, transition: { duration: 0.2 } }
              : { y: '-100%', transition: { duration: 0.65, ease: [0.76, 0, 0.24, 1] } }
          }
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-intro px-4"
        >
          <span className="sr-only">{SLOGAN}</span>
          {videoSrc && !reduced ? (
            <video
              src={videoSrc}
              autoPlay
              muted
              playsInline
              onEnded={finish}
              className="w-full max-w-md rounded-2xl"
            />
          ) : (
            <Rail still={reduced} />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
