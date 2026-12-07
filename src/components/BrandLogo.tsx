import { motion } from 'motion/react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'dark' | 'light';
  animated?: boolean;
  collapsible?: boolean;
  expanded?: boolean;
}

export function BrandLogo({
  size = 'md',
  tone = 'dark',
  animated = false,
  collapsible = false,
  expanded = false,
}: BrandLogoProps) {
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
      ? 'text-[#F5F4F9]'
      : 'text-brand-ink';
  const tagFill = tone === 'light' ? '#34D399' : '#0B7D52';
  const innerStroke = tone === 'light' ? '#0B1310' : '#FFFFFF';
  const accentBar = tone === 'light' ? '#181822' : '#FACC15';

  const wordmarkVisibilityClass = collapsible
    ? `inline-block overflow-hidden whitespace-nowrap transition-[max-width,opacity,margin] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        expanded
          ? 'max-w-[140px] opacity-100 ml-2.5'
          : 'max-w-0 opacity-0 ml-0 group-hover:max-w-[140px] group-hover:opacity-100 group-hover:ml-2.5 group-focus-visible:max-w-[140px] group-focus-visible:opacity-100 group-focus-visible:ml-2.5 group-active:max-w-[140px] group-active:opacity-100 group-active:ml-2.5'
      }`
    : '';

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap shrink-0 select-none ${
        collapsible ? '' : 'gap-2.5'
      }`}
    >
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

      <span
        className={`font-display font-bold tracking-tight leading-none ${textClass} ${wordColor} ${wordmarkVisibilityClass}`}
      >
        THRIFTED
      </span>
    </span>
  );
}
