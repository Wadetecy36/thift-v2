export interface GarmentSwatch {
  id: string;
  name: string;
  hex: string;
  secondaryHex: string;
  accentHex: string;
}

export const GARMENT_SWATCHES: GarmentSwatch[] = [
  {
    id: 'black',
    name: 'Washed Black',
    hex: '#2C2E2B',
    secondaryHex: '#454843',
    accentHex: '#E5DEC9',
  },
  {
    id: 'cream',
    name: 'Cream / Stone',
    hex: '#EAE4D3',
    secondaryHex: '#CBB799',
    accentHex: '#694F35',
  },
  {
    id: 'indigo',
    name: 'Indigo Denim',
    hex: '#3B5C82',
    secondaryHex: '#29405B',
    accentHex: '#C58B47',
  },
  {
    id: 'navy',
    name: 'Midnight Navy',
    hex: '#1E3A5F',
    secondaryHex: '#152842',
    accentHex: '#FACC15',
  },
  {
    id: 'forest',
    name: 'Botanical Green',
    hex: '#237A4B',
    secondaryHex: '#185A38',
    accentHex: '#E5DEC9',
  },
  {
    id: 'olive',
    name: 'Olive Cargo',
    hex: '#525E44',
    secondaryHex: '#3B4530',
    accentHex: '#CBB799',
  },
  {
    id: 'violet',
    name: 'Electric Violet',
    hex: '#6D28D9',
    secondaryHex: '#2E1065',
    accentHex: '#FACC15',
  },
  {
    id: 'coral',
    name: 'Coral Rose',
    hex: '#E11D48',
    secondaryHex: '#881337',
    accentHex: '#FFF1F2',
  },
  {
    id: 'terracotta',
    name: 'Terracotta Rust',
    hex: '#C2613D',
    secondaryHex: '#8B3E22',
    accentHex: '#F8F7F2',
  },
  {
    id: 'mustard',
    name: 'Sunburst Gold',
    hex: '#EAB308',
    secondaryHex: '#A16207',
    accentHex: '#1E1B2E',
  },
  {
    id: 'espresso',
    name: 'Espresso Leather',
    hex: '#693E23',
    secondaryHex: '#482915',
    accentHex: '#C8A14D',
  },
  {
    id: 'sky',
    name: 'Sky Oxford',
    hex: '#8FB5D9',
    secondaryHex: '#6C94BC',
    accentHex: '#F7F7F5',
  },
];

function hexToRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return [r, g, b];
  }
  if (cleaned.length !== 6) return null;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return null;
  return [r, g, b];
}

export function isLightSwatch(hex: string): boolean {
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  const [r, g, b] = rgb;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.68;
}

export function findClosestSwatch(hex?: string): GarmentSwatch {
  if (!hex) return GARMENT_SWATCHES[0];
  const normalized = hex.trim().toLowerCase();
  const exact = GARMENT_SWATCHES.find((s) => s.hex.toLowerCase() === normalized);
  if (exact) return exact;

  const targetRgb = hexToRgb(normalized);
  if (!targetRgb) return GARMENT_SWATCHES[0];

  let best = GARMENT_SWATCHES[0];
  let bestDist = Infinity;

  for (const swatch of GARMENT_SWATCHES) {
    const rgb = hexToRgb(swatch.hex);
    if (!rgb) continue;
    const dist =
      (targetRgb[0] - rgb[0]) ** 2 +
      (targetRgb[1] - rgb[1]) ** 2 +
      (targetRgb[2] - rgb[2]) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      best = swatch;
    }
  }

  return best;
}

export function getSwatchLabel(hex?: string): string {
  return findClosestSwatch(hex).name;
}
