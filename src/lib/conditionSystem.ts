import type { ClothConditionGrade, Condition, GarmentArtSpec } from '../types/marketplace';

export const CLOTH_CONDITION_GRADES: readonly ClothConditionGrade[] = [
  'Minted',
  'Slight use',
  'Worn',
  'Thrift',
] as const;

export interface ConditionGradeMeta {
  grade: ClothConditionGrade;
  level: 1 | 2 | 3 | 4;
  stampCode: string;
  shortTag: string;
  tagline: string;
  description: string;
  dbCondition: Condition;
  badgeClass: string;
  dotColorClass: string;
  borderActiveClass: string;
  surfaceTintClass: string;
}

export const CONDITION_GRADE_META: Record<ClothConditionGrade, ConditionGradeMeta> = {
  Minted: {
    grade: 'Minted',
    level: 4,
    stampCode: 'A+',
    shortTag: 'Deadstock / Crisp',
    tagline: 'Unworn or preserved like day one',
    description:
      'Deadstock, tags still attached, or archival piece kept in immaculate, unworn condition with zero flaws.',
    dbCondition: 'New',
    badgeClass:
      'bg-[#DCECE3] text-[#1D4432] border border-[#9EC6B0] dark:bg-[#1E3B2D] dark:text-[#9BE0BC] dark:border-[#396C53]',
    dotColorClass: 'bg-[#2D6A4F] dark:bg-[#6EE7B7]',
    borderActiveClass: 'border-[#2D6A4F] dark:border-[#6EE7B7]',
    surfaceTintClass: 'bg-[#EEF6F1] dark:bg-[#192E24]',
  },
  'Slight use': {
    grade: 'Slight use',
    level: 3,
    stampCode: 'A',
    shortTag: 'Gently worn',
    tagline: 'Clean fabric, minimal signs of wear',
    description:
      'Previously owned and worn only a handful of times. Crisp shape, strong stitching, and no noticeable flaws.',
    dbCondition: 'Slightly used',
    badgeClass:
      'bg-[#DEE8F2] text-[#22435E] border border-[#A5C0D9] dark:bg-[#1B2F42] dark:text-[#9CC9EE] dark:border-[#365C7D]',
    dotColorClass: 'bg-[#3B5F7D] dark:bg-[#7DD3FC]',
    borderActiveClass: 'border-[#3B5F7D] dark:border-[#7DD3FC]',
    surfaceTintClass: 'bg-[#EDF3F9] dark:bg-[#172636]',
  },
  Worn: {
    grade: 'Worn',
    level: 2,
    stampCode: 'B',
    shortTag: 'Broken-in feel',
    tagline: 'Softened fabric with honest character',
    description:
      'Comfortably lived-in second-hand garment with natural softening, light wash fade, or gentle wear throughout.',
    dbCondition: 'Used',
    badgeClass:
      'bg-[#F5E6CC] text-[#6B4212] border border-[#DFBC82] dark:bg-[#3A2913] dark:text-[#F4CB83] dark:border-[#7A5622]',
    dotColorClass: 'bg-[#B4691E] dark:bg-[#FBBF24]',
    borderActiveClass: 'border-[#B4691E] dark:border-[#FBBF24]',
    surfaceTintClass: 'bg-[#FAF2E3] dark:bg-[#2C2011]',
  },
  Thrift: {
    grade: 'Thrift',
    level: 1,
    stampCode: 'C',
    shortTag: 'True vintage gem',
    tagline: 'Authentic patina & visible thrift wear',
    description:
      'Classic bale or vintage rack find with authentic distressing, sun-fade, patina, or minor quirks noted by the seller.',
    dbCondition: 'Used',
    badgeClass:
      'bg-[#F3DFD7] text-[#7A2D1D] border border-[#DDA996] dark:bg-[#3D1E17] dark:text-[#F2A694] dark:border-[#804031]',
    dotColorClass: 'bg-[#B84A32] dark:bg-[#F87171]',
    borderActiveClass: 'border-[#B84A32] dark:border-[#F87171]',
    surfaceTintClass: 'bg-[#FAF0EC] dark:bg-[#2E1712]',
  },
};

export function isClothConditionGrade(value: unknown): value is ClothConditionGrade {
  return (
    value === 'Minted' ||
    value === 'Slight use' ||
    value === 'Worn' ||
    value === 'Thrift'
  );
}

/**
 * Parses URL query params or user input into the 4-tier cloth condition grade.
 * Also gracefully accepts legacy condition labels ('New', 'Slightly used', 'Used').
 */
export function parseConditionGrade(value?: string | null): ClothConditionGrade | null {
  const cleaned = (value || '').trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (!cleaned) return null;
  if (cleaned === 'minted' || cleaned === 'mint' || cleaned === 'new' || cleaned === 'deadstock') {
    return 'Minted';
  }
  if (cleaned === 'slight use' || cleaned === 'slightly used' || cleaned === 'gently used') {
    return 'Slight use';
  }
  if (cleaned === 'worn' || cleaned === 'used') {
    return 'Worn';
  }
  if (cleaned === 'thrift' || cleaned === 'thrifted' || cleaned === 'vintage worn') {
    return 'Thrift';
  }
  return null;
}

/**
 * Maps a 4-tier vintage cloth condition grade to the canonical Supabase DB `listings.condition`
 * value so live writes always satisfy `CHECK (condition IN ('New', 'Slightly used', 'Used'))`.
 */
export function conditionGradeToDbCondition(grade: ClothConditionGrade): Condition {
  return CONDITION_GRADE_META[grade].dbCondition;
}

/**
 * Resolves the display ClothConditionGrade for any listing (live Supabase or local demo).
 * Prefers the explicit `garmentArt.conditionGrade` if stored; otherwise derives deterministically
 * from `condition`, `defects`, and `category`.
 */
export function resolveProductConditionGrade(item: {
  condition?: Condition | string;
  garmentArt?: Partial<GarmentArtSpec> | null;
  defects?: string | null;
  category?: string;
}): ClothConditionGrade {
  if (isClothConditionGrade(item.garmentArt?.conditionGrade)) {
    return item.garmentArt.conditionGrade;
  }
  const normalized = (item.condition || '').trim().toLowerCase();
  if (normalized === 'minted' || normalized === 'new') return 'Minted';
  if (normalized === 'slight use' || normalized === 'slightly used' || normalized === 'slightly_used') {
    return 'Slight use';
  }
  if (normalized === 'thrift') return 'Thrift';
  if (normalized === 'worn') return 'Worn';

  // Differentiate legacy 'Used' rows authentically between Worn and Thrift
  const hasDefectNote = Boolean(item.defects && item.defects.trim().length > 0);
  if (hasDefectNote || item.category === 'Vintage') {
    return 'Thrift';
  }
  return 'Worn';
}
