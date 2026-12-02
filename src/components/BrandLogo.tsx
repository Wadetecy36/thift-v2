import { motion } from 'motion/react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'dark' | 'light';
  animated?: boolean;
}

export function BrandLogo({ size = 'md', tone = 'dark', animated = false }: BrandLogoProps) {
  const iconDims =
    size === 'lg' ? 'w-14 h-14' : size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const textClass =
    size === 'lg'
      ? 'text-3xl sm:text-4xl'
      : size === 'sm'
        ? 'text-lg'
        : 'text-xl';

  const wordColor = tone === 'light' ? 'text-white' : 'text-brand-green-dark';
  const accentStroke = tone === 'light' ? '#FACC15' : '#6D28D9';
  const tagFill = tone === 'light' ? '#FACC15' : '#6D28D9';
  const pinFill = '#E11D48';

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        className={`${iconDims} shrink-0`}
        aria-hidden="true"
      >
        {/* Rounded hanger-tag emblem */}
        <rect
          x="2"
          y="2"
          width="36"
          height="36"
          rx="10"
          fill={tagFill}
        />
        {/* Hanger hook */}
        <motion.path
          d="M17.5 13.5C17.5 11.8 18.7 10.5 20.3 10.5C21.9 10.5 23 11.6 23 13C23 14.3 22 15.1 20 16.2"
          stroke={tone === 'light' ? '#2E1065' : '#FFFFFF'}
          strokeWidth="2.4"
          strokeLinecap="round"
          initial={animated ? { pathLength: 0, opacity: 0 } : false}
          animate={animated ? { pathLength: 1, opacity: 1 } : undefined}
          transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
        />
        {/* Hanger shoulders + tag silhouette */}
        <motion.path
          d="M20 16.5L10 23.2C9.3 23.7 9.6 24.8 10.5 24.8H29.5C30.4 24.8 30.7 23.7 30 23.2L20 16.5Z"
          stroke={tone === 'light' ? '#2E1065' : '#FFFFFF'}
          strokeWidth="2.4"
          strokeLinejoin="round"
          initial={animated ? { pathLength: 0, opacity: 0 } : false}
          animate={animated ? { pathLength: 1, opacity: 1 } : undefined}
          transition={{ duration: 0.9, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
        />
        {/* Coral price-tag notch dot */}
        <motion.circle
          cx="29.5"
          cy="10.5"
          r="3.5"
          fill={pinFill}
          stroke={tone === 'light' ? '#2E1065' : accentStroke}
          strokeWidth="1.5"
          initial={animated ? { scale: 0 } : false}
          animate={animated ? { scale: 1 } : undefined}
          transition={{ duration: 0.35, delay: 0.75, type: 'spring', stiffness: 320, damping: 18 }}
        />
        {/* Bottom stitch bar */}
        <motion.line
          x1="13.5"
          y1="29.5"
          x2="26.5"
          y2="29.5"
          stroke={tone === 'light' ? '#2E1065' : '#FACC15'}
          strokeWidth="2.4"
          strokeLinecap="round"
          initial={animated ? { scaleX: 0 } : false}
          animate={animated ? { scaleX: 1 } : undefined}
          transition={{ duration: 0.5, delay: 0.65 }}
        />
      </svg>

      <span className={`font-display font-extrabold tracking-tight ${textClass} ${wordColor}`}>
        THRIFTED
      </span>
    </span>
  );
}
