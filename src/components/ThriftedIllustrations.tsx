import { Category } from '../types/marketplace';

export interface CategoryVisualTheme {
  tileBg: string;
  tileHover: string;
  activeRing: string;
  accentText: string;
}

export const CATEGORY_THEMES: Record<Category | 'All', CategoryVisualTheme> = {
  All: {
    tileBg: 'bg-[#E3F5EA] dark:bg-[#133124]',
    tileHover: 'group-hover:bg-[#CCEAD9] dark:group-hover:bg-[#1A4231]',
    activeRing: 'ring-2 ring-brand-green',
    accentText: 'text-[#064E3B] dark:text-[#86E0B4]',
  },
  "Women's Clothing": {
    tileBg: 'bg-[#FCE8E6] dark:bg-[#3A1C1A]',
    tileHover: 'group-hover:bg-[#F9D5D2] dark:group-hover:bg-[#4C2422]',
    activeRing: 'ring-2 ring-brand-terracotta',
    accentText: 'text-[#9B2C16] dark:text-[#FCA895]',
  },
  "Men's Clothing": {
    tileBg: 'bg-[#E1EFF9] dark:bg-[#142A3A]',
    tileHover: 'group-hover:bg-[#CBE3F4] dark:group-hover:bg-[#1B394F]',
    activeRing: 'ring-2 ring-brand-blue',
    accentText: 'text-[#075985] dark:text-[#7DD3FC]',
  },
  Shoes: {
    tileBg: 'bg-[#EFE9F9] dark:bg-[#2A203E]',
    tileHover: 'group-hover:bg-[#E1D6F5] dark:group-hover:bg-[#372A52]',
    activeRing: 'ring-2 ring-brand-violet',
    accentText: 'text-[#5B21B6] dark:text-[#C4B5FD]',
  },
  Bags: {
    tileBg: 'bg-[#FDECD8] dark:bg-[#3A2413]',
    tileHover: 'group-hover:bg-[#FADCC0] dark:group-hover:bg-[#4D301A]',
    activeRing: 'ring-2 ring-brand-tangerine',
    accentText: 'text-[#9A3412] dark:text-[#FDBA74]',
  },
  Accessories: {
    tileBg: 'bg-[#DBF4F0] dark:bg-[#12322F]',
    tileHover: 'group-hover:bg-[#C0ECE5] dark:group-hover:bg-[#194440]',
    activeRing: 'ring-2 ring-brand-teal',
    accentText: 'text-[#0F766E] dark:text-[#5EEAD4]',
  },
  Streetwear: {
    tileBg: 'bg-[#F3E8FB] dark:bg-[#2E1E3F]',
    tileHover: 'group-hover:bg-[#E8D5F8] dark:group-hover:bg-[#3D2854]',
    activeRing: 'ring-2 ring-brand-violet',
    accentText: 'text-[#5B21B6] dark:text-[#D8B4FE]',
  },
  Vintage: {
    tileBg: 'bg-[#FEF3C7] dark:bg-[#382809]',
    tileHover: 'group-hover:bg-[#FDE68A] dark:group-hover:bg-[#4A350C]',
    activeRing: 'ring-2 ring-brand-mustard',
    accentText: 'text-[#78350F] dark:text-[#FDE68A]',
  },
  Sportswear: {
    tileBg: 'bg-[#FBEAE5] dark:bg-[#3B1A12]',
    tileHover: 'group-hover:bg-[#F6D5CB] dark:group-hover:bg-[#4E2318]',
    activeRing: 'ring-2 ring-brand-terracotta',
    accentText: 'text-[#9B2C16] dark:text-[#FCA895]',
  },
};

/**
 * Unified, custom multi-colour SVG category illustrations.
 * Crisp flat-layered vector style with warm highlights — no emoji, no monochrome clones.
 */
export function CategoryIllustration({
  category,
  className = 'w-9 h-9',
}: {
  category: Category | 'All' | 'Deals' | 'Offers';
  className?: string;
}) {
  switch (category) {
    case "Women's Clothing":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M18 8L15 17L24 22L33 17L30 8H27L24 12.5L21 8H18Z" fill="#E11D48" />
          <path d="M15 17L10 38C10 39.7 11.3 41 13 41H35C36.7 41 38 39.7 38 38L33 17H15Z" fill="#FB7185" />
          <path d="M24 22L21 41H27L24 22Z" fill="#FDA4AF" opacity="0.65" />
          <rect x="14.5" y="19.5" width="19" height="3.5" rx="1.75" fill="#FACC15" />
          <circle cx="24" cy="21.25" r="2.2" fill="#9F1239" />
          <circle cx="17" cy="31" r="1.6" fill="#FFF1F2" opacity="0.9" />
          <circle cx="30" cy="34" r="1.6" fill="#FFF1F2" opacity="0.9" />
          <circle cx="26" cy="28" r="1.2" fill="#FEF08A" />
        </svg>
      );

    case "Men's Clothing":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M16 10L7 17L11 26L15 23V39C15 40.1 15.9 41 17 41H31C32.1 41 33 40.1 33 39V23L37 26L41 17L32 10H16Z" fill="#0284C7" />
          <path d="M16 10L24 17.5L32 10L28.5 7H19.5L16 10Z" fill="#BAE6FD" />
          <path d="M24 17.5V41" stroke="#0369A1" strokeWidth="1.8" />
          <rect x="26.5" y="21" width="4.8" height="5.5" rx="1.2" fill="#38BDF8" />
          <circle cx="24" cy="22" r="1.2" fill="#FACC15" />
          <circle cx="24" cy="28" r="1.2" fill="#FACC15" />
          <circle cx="24" cy="34" r="1.2" fill="#FACC15" />
        </svg>
      );

    case 'Shoes':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M6 31C6 29 7.2 27.2 9 26.5L17 22L22 14L27 17.5C29.5 19.3 32.5 21 36.5 22L40.5 23C42.6 23.5 44 25.4 44 27.6V32H6V31Z" fill="#7C3AED" />
          <path d="M14 23.8L22 14L25.5 16.5L19.5 27.5L14 23.8Z" fill="#FACC15" />
          <rect x="5" y="31.5" width="39" height="5.5" rx="2.75" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.2" />
          <path d="M9 34.25H39" stroke="#E11D48" strokeWidth="2" strokeLinecap="round" />
          <path d="M26 20L30 18M28.5 22.5L32.5 20.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'Bags':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M17 18V14C17 10.1 20.1 7 24 7C27.9 7 31 10.1 31 14V18" stroke="#9A3412" strokeWidth="3.2" strokeLinecap="round" />
          <rect x="9" y="16" width="30" height="24" rx="5" fill="#EA580C" />
          <path d="M9 21C9 18.2 11.2 16 14 16H34C36.8 16 39 18.2 39 21V23.5C39 25.5 31 28.5 24 28.5C17 28.5 9 25.5 9 23.5V21Z" fill="#FB923C" />
          <rect x="20.5" y="24.5" width="7" height="7" rx="2" fill="#FACC15" />
          <circle cx="24" cy="28" r="1.4" fill="#7C2D12" />
        </svg>
      );

    case 'Accessories':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          {/* Cap */}
          <path d="M12 20C12 13 17.5 8 24 8C30.5 8 36 13 36 20H12Z" fill="#0D9488" />
          <path d="M10 20C18 18 32 19 41 22.5C34 25 18 24 10 20Z" fill="#FACC15" />
          <circle cx="24" cy="8.5" r="2" fill="#FACC15" />
          {/* Sunglasses */}
          <rect x="7" y="28" width="14" height="10" rx="4.5" fill="#18181B" />
          <rect x="27" y="28" width="14" height="10" rx="4.5" fill="#18181B" />
          <rect x="9.5" y="30.2" width="9" height="5.6" rx="2.8" fill="#38BDF8" />
          <rect x="29.5" y="30.2" width="9" height="5.6" rx="2.8" fill="#38BDF8" />
          <path d="M21 32C22.8 30.2 25.2 30.2 27 32" stroke="#18181B" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );

    case 'Streetwear':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M16 13L7 21L10.5 32L15 30V39C15 40.1 15.9 41 17 41H31C32.1 41 33 40.1 33 39V30L37.5 32L41 21L32 13H16Z" fill="#6D28D9" />
          <path d="M17.5 13C17.5 8.2 20.5 6 24 6C27.5 6 30.5 8.2 30.5 13C28.5 16 19.5 16 17.5 13Z" fill="#4C1D95" />
          <path d="M21.5 15V22M26.5 15V22" stroke="#FACC15" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M18.5 31H29.5L31 37H17L18.5 31Z" fill="#A78BFA" />
          <path d="M24 22.5L25.5 25.5L28.5 26L26.2 28L26.8 31L24 29.5L21.2 31L21.8 28L19.5 26L22.5 25.5L24 22.5Z" fill="#FACC15" />
        </svg>
      );

    case 'Vintage':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M16 11L7 19L10.5 32L15 30.5V39C15 40.1 15.9 41 17 41H31C32.1 41 33 40.1 33 39V30.5L37.5 32L41 19L32 11H16Z" fill="#059669" />
          <path d="M15 21L24 27L33 21V26L24 32L15 26V21Z" fill="#FACC15" />
          <path d="M7 19L15 17.5L15 22.5L8.2 24L7 19Z" fill="#E11D48" />
          <path d="M41 19L33 17.5L33 22.5L39.8 24L41 19Z" fill="#E11D48" />
          <path d="M18 11L24 16L30 11L28 8H20L18 11Z" fill="#064E3B" />
          <line x1="24" y1="16" x2="24" y2="41" stroke="#ECFDF5" strokeWidth="1.6" />
        </svg>
      );

    case 'Sportswear':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M16 9L7 16L11 24L15 21.5V39C15 40.1 15.9 41 17 41H31C32.1 41 33 40.1 33 39V21.5L37 24L41 16L32 9H28L24 14L20 9H16Z" fill="#DC2626" />
          <rect x="19" y="9" width="3" height="32" fill="#FEF08A" opacity="0.85" />
          <rect x="26" y="9" width="3" height="32" fill="#FEF08A" opacity="0.85" />
          <path d="M20 9L24 14L28 9" stroke="#FFFFFF" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="24" cy="25" r="5" fill="#18181B" />
          <text x="24" y="27.8" textAnchor="middle" fill="#FACC15" fontSize="7.5" fontWeight="800" fontFamily="sans-serif">10</text>
        </svg>
      );

    case 'Deals':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M25.5 7H37C39.2 7 41 8.8 41 11V22.5C41 23.8 40.5 25 39.5 26L25 40.5C23.2 42.3 20.3 42.3 18.5 40.5L7.5 29.5C5.7 27.7 5.7 24.8 7.5 23L22 8.5C23 7.5 24.2 7 25.5 7Z" fill="#F59E0B" />
          <circle cx="33.5" cy="14.5" r="3" fill="#FFFBEB" />
          <path d="M17 28L27 18" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="18" cy="20" r="2.1" fill="#FFFFFF" />
          <circle cx="26" cy="28" r="2.1" fill="#FFFFFF" />
        </svg>
      );

    case 'Offers':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="6" y="12" width="36" height="24" rx="8" fill="#6D28D9" />
          <path d="M14 24L20 19L26 24L34 18" stroke="#FACC15" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="14" cy="24" r="3" fill="#34D399" />
          <circle cx="34" cy="18" r="3" fill="#FB7185" />
          <path d="M17 30H31" stroke="#EDE9FE" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'All':
    default:
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="8" y="8" width="14" height="14" rx="4" fill="#6D28D9" />
          <rect x="26" y="8" width="14" height="14" rx="4" fill="#FACC15" />
          <rect x="8" y="26" width="14" height="14" rx="4" fill="#E11D48" />
          <rect x="26" y="26" width="14" height="14" rx="4" fill="#059669" />
        </svg>
      );
  }
}

/**
 * Colourful custom SVG illustration for the Seller Promotional Banner.
 */
export function SellPromoIllustration({ className = 'w-20 h-18' }: { className?: string }) {
  return (
    <svg viewBox="0 0 112 96" fill="none" className={className} aria-hidden="true">
      <circle cx="56" cy="48" r="38" fill="#FACC15" opacity="0.22" />
      {/* Hanger */}
      <path d="M51 24C51 20 54 17 58 17C62 17 64.5 19.5 64.5 22.8C64.5 25.5 62 27.2 58 29.2" stroke="#FACC15" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M58 29L30 46C28 47.2 28.9 50 31.2 50H84.8C87.1 50 88 47.2 86 46L58 29Z" stroke="#FFFFFF" strokeWidth="3.5" strokeLinejoin="round" />
      {/* Folded garment card */}
      <rect x="34" y="46" width="48" height="32" rx="8" fill="#FFFFFF" />
      <path d="M44 56H72" stroke="#6D28D9" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M44 64H62" stroke="#059669" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="38" cy="36" r="5" fill="#FB7185" />
      {/* Price tag */}
      <g transform="rotate(14 78 52)">
        <rect x="68" y="34" width="26" height="34" rx="5" fill="#F7B72B" stroke="#1B1714" strokeWidth="2" />
        <circle cx="81" cy="42" r="2.5" fill="#1B1714" />
        <text x="81" y="59" textAnchor="middle" fill="#1B1714" fontSize="10" fontWeight="800" fontFamily="sans-serif">GH₵</text>
      </g>
    </svg>
  );
}

/**
 * Colourful custom SVG illustration for empty product catalog / storefront.
 */
export function EmptyClosetIllustration({ className = 'w-28 h-24' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 96" fill="none" className={className} aria-hidden="true">
      <ellipse cx="60" cy="82" rx="44" ry="7" className="fill-[#1B1714]/10 dark:fill-[#F4EEE2]/12" />
      <line x1="18" y1="26" x2="102" y2="26" className="stroke-[#0B7D52] dark:stroke-[#4FBF8A]" strokeWidth="4" strokeLinecap="round" />
      <line x1="26" y1="26" x2="26" y2="80" className="stroke-[#5E5A54] dark:stroke-[#B3AA9C]" strokeWidth="4" strokeLinecap="round" />
      <line x1="94" y1="26" x2="94" y2="80" className="stroke-[#5E5A54] dark:stroke-[#B3AA9C]" strokeWidth="4" strokeLinecap="round" />
      {/* Hanging shirt 1 */}
      <path d="M44 26V32L34 40L38 47L41 45V66H55V45L58 47L62 40L52 32V26" fill="#C53D22" className="dark:fill-[#EF6A4D]" />
      {/* Hanging shirt 2 */}
      <path d="M74 26V32L64 40L68 47L71 45V68H85V45L88 47L92 40L82 32V26" fill="#0284C7" className="dark:fill-[#5BB9EE]" />
      <circle cx="48" cy="22" r="4" fill="#F7B72B" />
      <circle cx="78" cy="22" r="4" fill="#4FBF8A" />
    </svg>
  );
}

/**
 * Colourful custom SVG illustration for empty search results.
 */
export function SearchEmptyIllustration({ className = 'w-24 h-24' }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
      <circle cx="44" cy="42" r="26" className="fill-[#F2EBDC] dark:fill-[#26211C]" />
      <circle cx="44" cy="42" r="18" className="fill-[#FFFDF8] dark:fill-[#1E1A16] stroke-[#0B7D52] dark:stroke-[#4FBF8A]" strokeWidth="4" />
      <path d="M58 56L76 74" stroke="#F7B72B" strokeWidth="8" strokeLinecap="round" />
      <path d="M58 56L76 74" className="stroke-[#1B1714] dark:stroke-[#F4EEE2]" strokeWidth="4" strokeLinecap="round" />
      <path d="M37 39H51M40 46H48" className="stroke-[#C53D22] dark:stroke-[#EF6A4D]" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Colourful custom SVG illustration for empty shopping cart.
 */
export function EmptyCartIllustration({ className = 'w-28 h-24' }: { className?: string }) {
  return (
    <svg viewBox="0 0 112 96" fill="none" className={className} aria-hidden="true">
      <ellipse cx="56" cy="82" rx="38" ry="6" className="fill-[#1B1714]/12 dark:fill-[#F4EEE2]/12" />
      <path d="M40 32V25C40 16.7 46.7 10 55 10H57C65.3 10 72 16.7 72 25V32" className="stroke-[#0B7D52] dark:stroke-[#4FBF8A]" strokeWidth="4.5" strokeLinecap="round" />
      <rect x="26" y="30" width="60" height="48" rx="12" fill="#0B7D52" className="dark:fill-[#1B7047]" />
      <rect x="34" y="38" width="44" height="32" rx="8" className="fill-[#E3F5EA] dark:fill-[#133124]" />
      <circle cx="46" cy="48" r="3" className="fill-[#064E3B] dark:fill-[#86E0B4]" />
      <circle cx="66" cy="48" r="3" className="fill-[#064E3B] dark:fill-[#86E0B4]" />
      <path d="M48 59C51.5 62.5 60.5 62.5 64 59" className="stroke-[#C53D22] dark:stroke-[#EF6A4D]" strokeWidth="3" strokeLinecap="round" />
      <circle cx="84" cy="28" r="8" fill="#F7B72B" />
      <path d="M84 24.5V31.5M80.5 28H87.5" stroke="#1B1714" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Colourful quick-action badge icon wrapper (Offers, Messages, Orders, Seller Hub).
 */
export function QuickActionSvg({
  kind,
  className = 'w-8 h-8',
}: {
  kind: 'offers' | 'messages' | 'orders' | 'seller';
  className?: string;
}) {
  if (kind === 'offers') {
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <rect width="36" height="36" rx="10" className="fill-[#FEF3C7] dark:fill-[#382809]" />
        <path d="M18 8H25C26.7 8 28 9.3 28 11V18L18.5 27.5C17.1 28.9 14.9 28.9 13.5 27.5L8.5 22.5C7.1 21.1 7.1 18.9 8.5 17.5L18 8Z" fill="#F7B72B" />
        <circle cx="22.5" cy="13.5" r="2" className="fill-[#FFFDF8] dark:fill-[#14110E]" />
      </svg>
    );
  }
  if (kind === 'messages') {
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <rect width="36" height="36" rx="10" className="fill-[#E1EFF9] dark:fill-[#142A3A]" />
        <path d="M8 12C8 9.8 9.8 8 12 8H24C26.2 8 28 9.8 28 12V20C28 22.2 26.2 24 24 24H15L9.5 28V23.2C8.6 22.4 8 21.3 8 20V12Z" fill="#0284C7" className="dark:fill-[#5BB9EE]" />
        <circle cx="14" cy="16" r="1.6" className="fill-[#FFFDF8] dark:fill-[#14110E]" />
        <circle cx="18" cy="16" r="1.6" className="fill-[#FFFDF8] dark:fill-[#14110E]" />
        <circle cx="22" cy="16" r="1.6" className="fill-[#FFFDF8] dark:fill-[#14110E]" />
      </svg>
    );
  }
  if (kind === 'orders') {
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <rect width="36" height="36" rx="10" className="fill-[#E3F5EA] dark:fill-[#133124]" />
        <path d="M18 7L28 12.2V23.8L18 29L8 23.8V12.2L18 7Z" fill="#0B7D52" className="dark:fill-[#1B7047]" />
        <path d="M18 7L28 12.2L18 17.4L8 12.2L18 7Z" fill="#4FBF8A" />
        <path d="M18 17.4V29" stroke="#E3F5EA" strokeWidth="1.6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="10" className="fill-[#FBEAE5] dark:fill-[#3B1A12]" />
      <path d="M9 15L11.5 9H24.5L27 15H9Z" fill="#C53D22" className="dark:fill-[#B63820]" />
      <rect x="10" y="15" width="16" height="12" rx="2" fill="#EF6A4D" />
      <rect x="15" y="19" width="6" height="8" rx="1" className="fill-[#FFFDF8] dark:fill-[#1E1A16]" />
    </svg>
  );
}
