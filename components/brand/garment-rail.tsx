import type { CSSProperties, ReactNode } from 'react'

import { cn } from '@/lib/utils'

const HANGER_HOOK =
  'M17.5 13.8C17.5 12 18.7 10.6 20.3 10.6C21.9 10.6 23 11.7 23 13.1C23 14.4 22 15.2 20 16.3'
const HANGER_SHOULDERS =
  'M20 16.5L10.2 23.2C9.5 23.7 9.8 24.8 10.7 24.8H29.3C30.2 24.8 30.5 23.7 29.8 23.2L20 16.5Z'

function Hanger({ x }: { x: number }) {
  return (
    <g
      transform={`translate(${x - 25} 20.75) scale(1.25)`}
      fill="none"
      stroke="var(--foreground)"
      strokeOpacity="0.62"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={HANGER_HOOK} />
      <path d={HANGER_SHOULDERS} />
    </g>
  )
}

function RailPiece({
  x,
  delay,
  duration,
  children,
}: {
  x: number
  delay: string
  duration?: string
  children: ReactNode
}) {
  const style: CSSProperties = {
    transformOrigin: `${x}px 34px`,
    animationDelay: delay,
    ...(duration ? { animationDuration: duration } : {}),
  }

  return (
    <g className="brand-rail-piece" style={style}>
      <Hanger x={x} />
      <g transform={`translate(${x} 0)`}>{children}</g>
    </g>
  )
}

function RailTag({ x, delay }: { x: number; delay: string }) {
  const style: CSSProperties = {
    transformOrigin: `${x}px 34px`,
    animationDelay: delay,
    animationDuration: '4.6s',
  }

  return (
    <g className="brand-rail-piece" style={style}>
      <g transform={`translate(${x} 0)`}>
        <path
          d="M0 34V51"
          fill="none"
          stroke="var(--foreground)"
          strokeOpacity="0.5"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M-8 51H8V69Q8 73 4 73H-4Q-8 73 -8 69Z"
          fill="#facc15"
          stroke="var(--foreground)"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <circle cx="0" cy="56" r="1.6" fill="var(--foreground)" />
        <text
          x="0"
          y="68"
          textAnchor="middle"
          fontFamily="system-ui, sans-serif"
          fontSize="7.5"
          fontWeight="800"
          fill="#1b1714"
        >
          GH₵
        </text>
      </g>
    </g>
  )
}

/**
 * A clothing rail with three garments and a price tag, built as lightweight
 * inline SVG. The CSS-only sway keeps the loader smooth on low-end phones and
 * stops naturally under `prefers-reduced-motion`.
 */
export function GarmentRail({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 200"
      width="320"
      height="200"
      fill="none"
      aria-hidden="true"
      className={cn('block h-auto w-full', className)}
    >
      <ellipse cx="160" cy="187" rx="118" ry="6" fill="var(--foreground)" opacity="0.08" />

      <g
        fill="none"
        stroke="var(--brand-logo-tile)"
        strokeWidth="5.5"
        strokeLinecap="round"
      >
        <path d="M42 38V172" />
        <path d="M278 38V172" />
        <path d="M24 176H60" />
        <path d="M260 176H296" />
        <path d="M28 34H292" strokeWidth="6.5" />
      </g>

      <RailPiece x={88} delay="-0.2s" duration="3.8s">
        <path
          d="M-9 50L-24 57L-33 104Q-35 111-28 113L-20 115V150Q-20 157-13 157H13Q20 157 20 150V115L28 113Q35 111 33 104L24 57L9 50Z"
          fill="var(--brand-logo-tile)"
        />
        <path
          d="M-9 50Q0 60 9 50"
          fill="none"
          stroke="var(--background)"
          strokeOpacity="0.55"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M-4 54V65M4 54V65"
          fill="none"
          stroke="#facc15"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M0 52V149"
          fill="none"
          stroke="var(--foreground)"
          strokeOpacity="0.28"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M-12 126H12V138Q12 142 8 142H-8Q-12 142-12 138Z"
          fill="var(--foreground)"
          opacity="0.16"
        />
      </RailPiece>

      <RailPiece x={160} delay="-1.1s" duration="4s">
        <path
          d="M-7 52L-18 59L-13 91Q-22 108-31 145Q-33 153-25 155Q-18 156-15 151Q-8 157 0 156Q8 157 15 151Q18 156 25 155Q33 153 31 145Q22 108 13 91L18 59L7 52Q0 60-7 52Z"
          fill="var(--brand-coral)"
        />
        <path
          d="M-7 52Q0 60 7 52"
          fill="none"
          stroke="var(--background)"
          strokeOpacity="0.55"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path d="M-14.5 87.5H14.5V96H-14.5Z" fill="#facc15" />
        <path
          d="M0 87.5V96"
          fill="none"
          stroke="var(--foreground)"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
        <path
          d="M-8 112Q-11 130-16 148M9 112Q12 130 17 148"
          fill="none"
          stroke="var(--foreground)"
          strokeOpacity="0.22"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </RailPiece>

      <RailPiece x={232} delay="-0.6s" duration="3.4s">
        <path
          d="M-8 51L-24 58L-30 88Q-31 92-26 93L-19 95V148Q-19 154-13 154H13Q19 154 19 148V95L26 93Q31 92 30 88L24 58L8 51Q0 58-8 51Z"
          fill="var(--foreground)"
        />
        <path
          d="M-8 51Q0 60 8 51"
          fill="none"
          stroke="var(--background)"
          strokeOpacity="0.6"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path d="M-19 100H19V108H-19Z" fill="var(--background)" opacity="0.9" />
        <path d="M-19 112H19V114.5H-19Z" fill="var(--background)" opacity="0.5" />
      </RailPiece>

      <RailTag x={124} delay="-1.6s" />
    </svg>
  )
}
