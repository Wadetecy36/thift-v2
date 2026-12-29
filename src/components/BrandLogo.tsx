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
  collapsible = false,
  expanded = false,
}: BrandLogoProps) {
  const boxDims =
    size === 'lg'
      ? 'w-12 h-12 rounded-[10px]'
      : size === 'sm'
        ? 'w-8 h-8 rounded-[7px]'
        : 'w-9 h-9 sm:w-10 sm:h-10 rounded-[8px]';
  const iconDims =
    size === 'lg' ? 'w-7 h-7' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  const textClass =
    size === 'lg'
      ? 'text-3xl sm:text-4xl'
      : size === 'sm'
        ? 'text-[18px]'
        : 'text-[21px] sm:text-2xl';

  const wordColor =
    tone === 'light' ? 'text-brand-inverse-fg' : 'text-brand-ink';

  const wordmarkVisibilityClass = collapsible
    ? `inline-block overflow-hidden whitespace-nowrap transition-[max-width,opacity,margin] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        expanded
          ? 'max-w-[140px] opacity-100 ml-2.5'
          : 'max-w-0 opacity-0 ml-0 group-hover:max-w-[140px] group-hover:opacity-100 group-hover:ml-2.5 group-focus-visible:max-w-[140px] group-focus-visible:opacity-100 group-focus-visible:ml-2.5'
      }`
    : '';

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap shrink-0 select-none ${
        collapsible ? '' : 'gap-2'
      }`}
    >
      <span
        className={`grid place-items-center shrink-0 border-2 border-brand-border-strong bg-brand-mustard shadow-[var(--th-shadow-sm)] ${boxDims}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" fill="none" className={iconDims}>
          <path
            d="M9.6 7.4C9.6 5.8 10.8 4.6 12.2 4.6C13.6 4.6 14.6 5.6 14.6 6.9C14.6 8.1 13.7 8.8 12 9.8"
            stroke="#1B1714"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M12 10L4.2 15.8C3.5 16.3 3.9 17.5 4.8 17.5H19.2C20.1 17.5 20.5 16.3 19.8 15.8L12 10Z"
            stroke="#1B1714"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <line
            x1="8.2"
            y1="20.4"
            x2="15.8"
            y2="20.4"
            stroke="#1B1714"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </span>

      <span
        className={`font-display font-extrabold tracking-[-0.035em] leading-none ${textClass} ${wordColor} ${wordmarkVisibilityClass}`}
      >
        THRIFTED
      </span>
    </span>
  );
}
