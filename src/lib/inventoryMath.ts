/**
 * Pure integer-pesewa inventory cost, profit, margin, and metrics helpers.
 * All database monetary values are stored in integer pesewas (1 GHS = 100 pesewas)
 * to avoid IEEE-754 floating-point drift.
 */

export interface ListingFinancialsPesewas {
  acquisitionCostPesewas: number;
  cleaningRepairCostPesewas: number;
  totalCostPesewas: number;
  sellingPricePesewas: number;
  grossProfitPesewas: number;
  /** Rounded to 2 decimal places (e.g. 52.94 for 52.94%), or null when sellingPricePesewas <= 0 */
  grossMarginPercent: number | null;
}

export interface InventorySummaryMetrics {
  totalListings: number;
  publishedCount: number;
  draftOrUnpublishedCount: number;
  archivedCount: number;
  outOfStockCount: number;
  totalUnitsInStock: number;
  totalAcquisitionCostPesewas: number;
  totalCleaningRepairCostPesewas: number;
  totalInventoryCostPesewas: number;
  totalPotentialRevenuePesewas: number;
  totalPotentialGrossProfitPesewas: number;
}

export interface InventoryMetricRow {
  status: string;
  stock: number;
  pricePesewas: number;
  acquisitionCostPesewas: number;
  cleaningRepairCostPesewas: number;
}

/**
 * Safely parses a GHS currency text/number input (e.g. "85", "85.5", "85.50")
 * into non-negative integer pesewas using string decimal scaling (no float multiply drift).
 * Returns null if the input is invalid or negative.
 */
export function parseGhsToPesewas(raw: string | number): number | null {
  const str = typeof raw === 'number' ? String(raw) : raw.trim();
  if (!str) return 0;
  const cleaned = str.replace(/,/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) {
    return null;
  }
  const [wholePart, fracPart = ''] = cleaned.split('.');
  const whole = Number(wholePart);
  const frac = Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(frac)) {
    return null;
  }
  const total = whole * 100 + frac;
  return Number.isSafeInteger(total) ? total : null;
}

/**
 * Converts integer pesewas into a plain decimal string suitable for numeric inputs (e.g. 8550 -> "85.50").
 */
export function pesewasToInputString(pesewas: number): string {
  const safe = Math.trunc(pesewas);
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const sign = safe < 0 ? '-' : '';
  return frac === 0 ? `${sign}${whole}` : `${sign}${whole}.${String(frac).padStart(2, '0')}`;
}

/**
 * Formats integer pesewas as Ghana Cedis (e.g. 8500 -> "GH₵ 85.00", -500 -> "-GH₵ 5.00").
 */
export function formatPesewasAsGhs(pesewas: number, alwaysShowDecimals = true): string {
  const safe = Math.trunc(pesewas);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100).toLocaleString('en-GH');
  const frac = abs % 100;
  if (!alwaysShowDecimals && frac === 0) {
    return `${sign}GH₵ ${whole}`;
  }
  return `${sign}GH₵ ${whole}.${String(frac).padStart(2, '0')}`;
}

/**
 * Calculates unit cost, gross profit, and gross margin strictly from integer pesewas.
 *
 * Example:
 * - Acquisition: 3500 (GHS 35.00)
 * - Cleaning/repair: 500 (GHS 5.00)
 * - Total cost: 4000 (GHS 40.00)
 * - Selling price: 8500 (GHS 85.00)
 * - Gross profit: 4500 (GHS 45.00)
 * - Gross margin: 52.94%
 */
export function calculateListingFinancials(input: {
  acquisitionCostPesewas: number;
  cleaningRepairCostPesewas: number;
  sellingPricePesewas: number;
}): ListingFinancialsPesewas {
  const acquisitionCostPesewas = Math.max(0, Math.trunc(input.acquisitionCostPesewas));
  const cleaningRepairCostPesewas = Math.max(0, Math.trunc(input.cleaningRepairCostPesewas));
  const sellingPricePesewas = Math.max(0, Math.trunc(input.sellingPricePesewas));

  const totalCostPesewas = acquisitionCostPesewas + cleaningRepairCostPesewas;
  const grossProfitPesewas = sellingPricePesewas - totalCostPesewas;

  if (sellingPricePesewas <= 0) {
    return {
      acquisitionCostPesewas,
      cleaningRepairCostPesewas,
      totalCostPesewas,
      sellingPricePesewas,
      grossProfitPesewas,
      grossMarginPercent: null,
    };
  }

  // Integer basis-point rounding: round((grossProfit * 10000) / sellingPrice) / 100
  const scaled = grossProfitPesewas * 10000;
  const roundedBasisPoints =
    scaled >= 0
      ? Math.floor((scaled + Math.floor(sellingPricePesewas / 2)) / sellingPricePesewas)
      : -Math.floor((-scaled + Math.floor(sellingPricePesewas / 2)) / sellingPricePesewas);

  return {
    acquisitionCostPesewas,
    cleaningRepairCostPesewas,
    totalCostPesewas,
    sellingPricePesewas,
    grossProfitPesewas,
    grossMarginPercent: roundedBasisPoints / 100,
  };
}

/**
 * Formats gross margin percent cleanly (e.g. 52.94 -> "52.94%", null -> "—").
 */
export function formatMarginPercent(margin: number | null): string {
  if (margin === null || !Number.isFinite(margin)) return '—';
  return `${margin.toFixed(2)}%`;
}

/**
 * Computes real-time inventory metrics exclusively from database listing records.
 * Archived (`removed`) listings are counted in `archivedCount` and excluded from
 * active in-stock acquisition cost / potential profit totals.
 */
export function computeInventorySummaryMetrics(
  rows: readonly InventoryMetricRow[]
): InventorySummaryMetrics {
  let publishedCount = 0;
  let draftOrUnpublishedCount = 0;
  let archivedCount = 0;
  let outOfStockCount = 0;
  let totalUnitsInStock = 0;
  let totalAcquisitionCostPesewas = 0;
  let totalCleaningRepairCostPesewas = 0;
  let totalPotentialRevenuePesewas = 0;

  for (const row of rows) {
    const qty = Math.max(0, Math.trunc(row.stock));
    if (row.status === 'removed') {
      archivedCount += 1;
      continue;
    }

    if (row.status === 'published') {
      publishedCount += 1;
    } else {
      draftOrUnpublishedCount += 1;
    }

    if (qty === 0) {
      outOfStockCount += 1;
    } else {
      totalUnitsInStock += qty;
      totalAcquisitionCostPesewas += Math.max(0, Math.trunc(row.acquisitionCostPesewas)) * qty;
      totalCleaningRepairCostPesewas +=
        Math.max(0, Math.trunc(row.cleaningRepairCostPesewas)) * qty;
      totalPotentialRevenuePesewas += Math.max(0, Math.trunc(row.pricePesewas)) * qty;
    }
  }

  const totalInventoryCostPesewas =
    totalAcquisitionCostPesewas + totalCleaningRepairCostPesewas;
  const totalPotentialGrossProfitPesewas =
    totalPotentialRevenuePesewas - totalInventoryCostPesewas;

  return {
    totalListings: rows.length - archivedCount,
    publishedCount,
    draftOrUnpublishedCount,
    archivedCount,
    outOfStockCount,
    totalUnitsInStock,
    totalAcquisitionCostPesewas,
    totalCleaningRepairCostPesewas,
    totalInventoryCostPesewas,
    totalPotentialRevenuePesewas,
    totalPotentialGrossProfitPesewas,
  };
}
