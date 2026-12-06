import { motion } from 'motion/react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'dark' | 'light';
  animated?: boolean;
}

export function BrandLogo({ size = 'md', tone = 'dark', animated = false }: BrandLogoProps) {
  const iconDims =
    size === 'lg' ? 'w-12 h-12' : size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const textClass =
    size === 'lg'
      ? 'text-3xl sm:text-4xl'
      : size === 'sm'
        ? 'text-[17px]'
        : 'text-[20px]';

  const wordColor =
    tone === 'light'
      ? 'text-[#F6F3EC]'
      : 'text-brand-ink';
  const tagFill = tone === 'light' ? '#F6F3EC' : '#214031';
  const innerStroke = tone === 'light' ? '#15281F' : '#F6F3EC';
  const accentBar = tone === 'light' ? '#A63F29' : '#D99B2D';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        className={`${iconDims} shrink-0`}
        aria-hidden="true"
      >
        <rect
          x="2"
          y="2"
          width="36"
          height="36"
          rx="8"
          fill={tagFill}
        />
        {/* Hanger hook */}
        <motion.path
          d="M17.5 13.8C17.5 12 18.7 10.6 20.3 10.6C21.9 10.6 23 11.7 23 13.1C23 14.4 22 15.2 20 16.3"
          stroke={innerStroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          initial={animated ? { pathLength: 0, opacity: 0 } : false}
          animate={animated ? { pathLength: 1, opacity: 1 } : undefined}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        />
        {/* Hanger shoulders */}
        <motion.path
          d="M20 16.5L10.2 23.2C9.5 23.7 9.8 24.8 10.7 24.8H29.3C30.2 24.8 30.5 23.7 29.8 23.2L20 16.5Z"
          stroke={innerStroke}
          strokeWidth="2.2"
          strokeLinejoin="round"
          initial={animated ? { pathLength: 0, opacity: 0 } : false}
          animate={animated ? { pathLength: 1, opacity: 1 } : undefined}
          transition={{ duration: 0.85, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
        />
        {/* Clean accent base rule */}
        <motion.line
          x1="14"
          y1="29.4"
          x2="26"
          y2="29.4"
          stroke={accentBar}
          strokeWidth="2.2"
          strokeLinecap="round"
          initial={animated ? { scaleX: 0 } : false}
          animate={animated ? { scaleX: 1 } : undefined}
          transition={{ duration: 0.45, delay: 0.55 }}
        />
      </svg>

      <span className={`font-display font-bold tracking-tight leading-none ${textClass} ${wordColor}`}>
        THRIFTED
      </span>
    </span>
  );
}
