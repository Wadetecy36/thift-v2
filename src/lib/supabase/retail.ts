/**
 * THRIFTED retail business foundation service.
 *
 * Covers private supplier management, inventory intake batches, private
 * listing-to-supplier links, SINGLE vs MULTI-STOCK per-size stock, private
 * acquisition cost / gross margin math, flexible supplier settlements with
 * append-only payment recording, and scheduled clothing drops (Mon/Wed/Sat).
 *
 * Security notes:
 * - All supplier, batch, link, cost, margin, and settlement records are
 *   private Store Owner / Super Admin data. Never merge them into public
 *   storefront `Product` objects or customer-facing API responses.
 * - Authenticated writes derive `created_by_uid` from Firebase Auth's current
 *   user and are enforced server-side by Supabase RLS (`is_thrifted_authorized_seller()`).
 * - All monetary amounts are integer pesewas (`GHS`).
 */
import { getFirebaseAuth } from '../firebase/client'
import { getSupabaseClient } from './client'

export type ListingType = 'single' | 'multi_stock'
export type SettlementModel = 'consignment' | 'wholesale' | 'unassigned'
export type SettlementRecordModel = 'consignment' | 'wholesale' | 'custom'
export type SettlementStatus = 'pending' | 'partially_paid' | 'paid' | 'on_hold' | 'cancelled'
export type SettlementPaymentMethod = 'cash' | 'mobile_money' | 'bank_transfer' | 'other'
export type DropWeekday = 'monday' | 'wednesday' | 'saturday'
export type DropStatus = 'draft' | 'scheduled' | 'published' | 'archived'

export const MAX_MULTI_STOCK = 500
export const INTENDED_DROP_WEEKDAYS: readonly DropWeekday[] = ['monday', 'wednesday', 'saturday']

export interface SizeStockEntry {
  sizeLabel: string
  stockQuantity: number
}

export interface SupplierRecord {
  id: string
  name: string
  contactPerson: string | null
  phone: string | null
  email: string | null
  notes: string | null
  defaultSettlementModel: SettlementModel
  isActive: boolean
  createdByUid: string
  createdAt: string
  updatedAt: string
}

export interface SupplierInput {
  name: string
  contactPerson?: string
  phone?: string
  email?: string
  notes?: string
  defaultSettlementModel?: SettlementModel
  isActive?: boolean
}

export interface InventoryBatchRecord {
  id: string
  batchCode: string
  supplierId: string
  receivedDate: string
  itemCountReceived: number
  settlementModel: SettlementModel
  totalCostPesewas: number
  currency: 'GHS'
  notes: string | null
  createdByUid: string
  createdAt: string
  updatedAt: string
}

export interface InventoryBatchInput {
  batchCode: string
  supplierId: string
  receivedDate: string
  itemCountReceived: number
  settlementModel: SettlementModel
  totalCostPesewas: number
  notes?: string
}

export interface ListingInventoryLinkRecord {
  listingId: string
  supplierId: string
  batchId: string | null
  settlementModel: SettlementModel
  agreedPayoutPesewas: number | null
  currency: 'GHS'
  notes: string | null
  createdByUid: string
  createdAt: string
  updatedAt: string
}

export interface ListingCostRecord {
  listingId: string
  acquisitionCostPesewas: number
  cleaningRepairCostPesewas: number
  currency: 'GHS'
  updatedAt: string
}

export interface SupplierSettlementRecord {
  id: string
  supplierId: string
  batchId: string | null
  settlementModel: SettlementRecordModel
  amountOwedPesewas: number
  amountPaidPesewas: number
  currency: 'GHS'
  status: SettlementStatus
  agreementNotes: string | null
  createdByUid: string
  createdAt: string
  updatedAt: string
}

export interface SupplierSettlementInput {
  supplierId: string
  batchId?: string | null
  settlementModel: SettlementRecordModel
  amountOwedPesewas: number
  status?: Exclude<SettlementStatus, 'paid' | 'partially_paid'>
  agreementNotes?: string
}

export interface SupplierSettlementPaymentRecord {
  id: string
  settlementId: string
  amountPesewas: number
  currency: 'GHS'
  paymentMethod: SettlementPaymentMethod
  paymentReference: string
  paidAt: string
  notes: string | null
  recordedByUid: string
  createdAt: string
}

export interface RecordSettlementPaymentInput {
  settlementId: string
  amountPesewas: number
  paymentMethod: SettlementPaymentMethod
  paymentReference: string
  paidAt?: string
  notes?: string
}

export interface ClothingDropRecord {
  id: string
  title: string
  description: string | null
  scheduledFor: string
  intendedWeekday: DropWeekday | null
  status: DropStatus
  publishedAt: string | null
  createdByUid: string
  createdAt: string
  updatedAt: string
  productIds: string[]
}

export interface ClothingDropInput {
  title: string
  description?: string
  scheduledFor: string
  intendedWeekday?: DropWeekday | null
  status?: Extract<DropStatus, 'draft' | 'scheduled' | 'archived'>
  productIds?: string[]
}

export interface MarginCalculation {
  retailPricePesewas: number
  acquisitionCostPesewas: number
  cleaningRepairCostPesewas: number
  totalCostPesewas: number
  grossMarginPesewas: number
  netMarginPesewas: number
  grossMarginPercent: number | null
}

/**
 * Pure margin calculator in integer pesewas.
 * Internal gross margin = retail price - acquisition cost.
 * Net margin also subtracts cleaning/repair cost.
 */
export function calculateGrossMarginPesewas(
  retailPricePesewas: number,
  acquisitionCostPesewas: number,
  cleaningRepairCostPesewas = 0,
): MarginCalculation {
  const retail = Math.max(0, Math.round(retailPricePesewas))
  const acquisition = Math.max(0, Math.round(acquisitionCostPesewas))
  const cleaning = Math.max(0, Math.round(cleaningRepairCostPesewas))
  const grossMarginPesewas = retail - acquisition
  const totalCostPesewas = acquisition + cleaning
  const netMarginPesewas = retail - totalCostPesewas
  const grossMarginPercent =
    retail > 0 ? Math.round((grossMarginPesewas / retail) * 1000) / 10 : null

  return {
    retailPricePesewas: retail,
    acquisitionCostPesewas: acquisition,
    cleaningRepairCostPesewas: cleaning,
    totalCostPesewas,
    grossMarginPesewas,
    netMarginPesewas,
    grossMarginPercent,
  }
}

export function normalizeSizeStockEntries(entries: readonly SizeStockEntry[]): SizeStockEntry[] {
  const byLabel = new Map<string, number>()
  for (const entry of entries) {
    const label = entry.sizeLabel.trim()
    if (!label) continue
    const qty = Math.max(0, Math.floor(entry.stockQuantity))
    byLabel.set(label, qty)
  }
  return Array.from(byLabel.entries()).map(([sizeLabel, stockQuantity]) => ({
    sizeLabel,
    stockQuantity,
  }))
}

export function totalSizeStock(entries: readonly SizeStockEntry[]): number {
  return entries.reduce((sum, entry) => sum + Math.max(0, Math.floor(entry.stockQuantity)), 0)
}

export function validateListingTypeAndStock(params: {
  listingType: ListingType
  stock: number
  sizeStock?: readonly SizeStockEntry[]
}): string | null {
  if (params.listingType === 'single') {
    if (!Number.isInteger(params.stock) || (params.stock !== 0 && params.stock !== 1)) {
      return 'Single-piece listings must have stock of 0 (sold out) or 1.'
    }
    return null
  }

  if (params.sizeStock && params.sizeStock.length > 0) {
    const seen = new Set<string>()
    let total = 0
    for (const entry of params.sizeStock) {
      const label = entry.sizeLabel.trim()
      if (!label || label.length > 32) {
        return 'Each size label must be between 1 and 32 characters.'
      }
      if (seen.has(label.toLowerCase())) {
        return `Duplicate size "${label}". Combine quantities onto one row.`
      }
      seen.add(label.toLowerCase())
      if (!Number.isInteger(entry.stockQuantity) || entry.stockQuantity < 0 || entry.stockQuantity > MAX_MULTI_STOCK) {
        return `Stock for size "${label}" must be a whole number between 0 and ${MAX_MULTI_STOCK}.`
      }
      total += entry.stockQuantity
    }
    if (total > MAX_MULTI_STOCK) {
      return `Total stock across sizes cannot exceed ${MAX_MULTI_STOCK}.`
    }
    return null
  }

  if (!Number.isInteger(params.stock) || params.stock < 0 || params.stock > MAX_MULTI_STOCK) {
    return `Multi-stock quantity must be a whole number between 0 and ${MAX_MULTI_STOCK}.`
  }
  return null
}

export function validateSupplierInput(input: SupplierInput): string | null {
  const name = input.name.trim()
  if (name.length < 2 || name.length > 120) {
    return 'Supplier name must be between 2 and 120 characters.'
  }
  if (input.contactPerson && input.contactPerson.trim().length > 120) {
    return 'Contact person must be 120 characters or fewer.'
  }
  if (input.phone && input.phone.trim().length > 40) {
    return 'Phone number must be 40 characters or fewer.'
  }
  if (input.email && input.email.trim().length > 160) {
    return 'Email must be 160 characters or fewer.'
  }
  if (input.notes && input.notes.length > 2000) {
    return 'Notes must be 2,000 characters or fewer.'
  }
  return null
}

export function validateInventoryBatchInput(input: InventoryBatchInput): string | null {
  const code = input.batchCode.trim()
  if (code.length < 2 || code.length > 40) {
    return 'Batch code must be between 2 and 40 characters.'
  }
  if (!input.supplierId.trim()) {
    return 'Select a supplier for this intake batch.'
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.receivedDate)) {
    return 'Choose a valid received date (YYYY-MM-DD).'
  }
  if (!Number.isInteger(input.itemCountReceived) || input.itemCountReceived < 0 || input.itemCountReceived > 10000) {
    return 'Item count received must be a whole number between 0 and 10,000.'
  }
  if (!Number.isInteger(input.totalCostPesewas) || input.totalCostPesewas < 0) {
    return 'Total batch cost cannot be negative.'
  }
  if (input.notes && input.notes.length > 2000) {
    return 'Batch notes must be 2,000 characters or fewer.'
  }
  return null
}

export function validateSettlementInput(input: SupplierSettlementInput): string | null {
  if (!input.supplierId.trim()) {
    return 'Select a supplier for this settlement.'
  }
  if (!Number.isInteger(input.amountOwedPesewas) || input.amountOwedPesewas < 0) {
    return 'Amount owed must be zero or a positive whole number of pesewas.'
  }
  if (input.agreementNotes && input.agreementNotes.length > 2000) {
    return 'Agreement notes must be 2,000 characters or fewer.'
  }
  return null
}

export function computeSettlementSummary(
  settlement: Pick<SupplierSettlementRecord, 'amountOwedPesewas' | 'amountPaidPesewas' | 'status'>,
) {
  const remainingPesewas = Math.max(0, settlement.amountOwedPesewas - settlement.amountPaidPesewas)
  const canRecordPayment =
    settlement.status !== 'cancelled' && settlement.status !== 'paid' && remainingPesewas > 0
  return { remainingPesewas, canRecordPayment }
}

export function validateSettlementPaymentInput(
  input: RecordSettlementPaymentInput,
  remainingBalancePesewas: number,
): string | null {
  if (!input.settlementId.trim()) {
    return 'Missing settlement ID.'
  }
  if (!Number.isInteger(input.amountPesewas) || input.amountPesewas <= 0) {
    return 'Payment amount must be greater than GH₵ 0.00.'
  }
  if (input.amountPesewas > remainingBalancePesewas) {
    return 'Payment amount cannot exceed the remaining balance owed.'
  }
  const ref = input.paymentReference.trim()
  if (ref.length < 1 || ref.length > 120) {
    return 'Enter a payment reference (1–120 characters).'
  }
  if (input.notes && input.notes.length > 1000) {
    return 'Notes must be 1,000 characters or fewer.'
  }
  return null
}

export function validateClothingDropInput(input: ClothingDropInput): string | null {
  const title = input.title.trim()
  if (title.length < 2 || title.length > 120) {
    return 'Drop title must be between 2 and 120 characters.'
  }
  if (input.description && input.description.length > 2000) {
    return 'Drop description must be 2,000 characters or fewer.'
  }
  const time = new Date(input.scheduledFor).getTime()
  if (!Number.isFinite(time)) {
    return 'Choose a valid scheduled publish date and time.'
  }
  if (
    input.intendedWeekday &&
    !INTENDED_DROP_WEEKDAYS.includes(input.intendedWeekday)
  ) {
    return 'Intended drop day must be Monday, Wednesday, or Saturday.'
  }
  return null
}

/** Suggests the next intended Mon / Wed / Sat drop date from a given timestamp. */
export function getNextIntendedDropDate(from: Date = new Date()): {
  date: Date
  weekday: DropWeekday
} {
  const targets: { day: number; weekday: DropWeekday }[] = [
    { day: 1, weekday: 'monday' },
    { day: 3, weekday: 'wednesday' },
    { day: 6, weekday: 'saturday' },
  ]
  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = new Date(from)
    candidate.setDate(from.getDate() + offset)
    candidate.setHours(18, 0, 0, 0)
    const match = targets.find((t) => t.day === candidate.getDay())
    if (match && candidate.getTime() > from.getTime()) {
      return { date: candidate, weekday: match.weekday }
    }
  }
  const fallback = new Date(from)
  fallback.setDate(from.getDate() + 1)
  fallback.setHours(18, 0, 0, 0)
  return { date: fallback, weekday: 'monday' }
}

/** Formats a suggested batch code like `B-20261230-4A2F`. */
export function generateBatchCode(now: Date = new Date()): string {
  const y = now.getUTCFullYear()
  const m = String(now.getUTCMonth() + 1).padStart(2, '0')
  const d = String(now.getUTCDate()).padStart(2, '0')
  const suffix = Math.random().toString(16).slice(2, 6).toUpperCase()
  return `B-${y}${m}${d}-${suffix}`
}

/** Formats an integer pesewa value for dashboard displays (`GH₵ 120.00`). */
export function formatPesewasGhs(pesewas: number): string {
  const ghs = pesewas / 100
  const sign = ghs < 0 ? '-' : ''
  return `${sign}GH₵ ${Math.abs(ghs).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/** Parses a GHS decimal string (`"45.50"`) into integer pesewas (`4550`). */
export function parseGhsInputToPesewas(value: string): number | null {
  const cleaned = value.trim().replaceAll(',', '')
  if (!cleaned) return null
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const [whole, frac = ''] = cleaned.split('.')
  const pesewas = Number(whole) * 100 + Number(frac.padEnd(2, '0'))
  return Number.isSafeInteger(pesewas) ? pesewas : null
}

function requireCurrentUid(): string {
  const user = getFirebaseAuth().currentUser
  if (!user || !user.uid.trim()) {
    throw new Error('Sign in with an authorized Store Owner account to continue.')
  }
  return user.uid
}

type AnySupabase = {
  from: (table: string) => any
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: any; error: any }>
}

function db(): AnySupabase {
  return getSupabaseClient() as unknown as AnySupabase
}

function mapSupplier(row: Record<string, any>): SupplierRecord {
  return {
    id: row.id,
    name: row.name,
    contactPerson: row.contact_person ?? null,
    phone: row.phone ?? null,
    email: row.email ?? null,
    notes: row.notes ?? null,
    defaultSettlementModel: row.default_settlement_model,
    isActive: Boolean(row.is_active),
    createdByUid: row.created_by_uid,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapBatch(row: Record<string, any>): InventoryBatchRecord {
  return {
    id: row.id,
    batchCode: row.batch_code,
    supplierId: row.supplier_id,
    receivedDate: row.received_date,
    itemCountReceived: Number(row.item_count_received ?? 0),
    settlementModel: row.settlement_model,
    totalCostPesewas: Number(row.total_cost_pesewas ?? 0),
    currency: 'GHS',
    notes: row.notes ?? null,
    createdByUid: row.created_by_uid,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapInventoryLink(row: Record<string, any>): ListingInventoryLinkRecord {
  return {
    listingId: row.listing_id,
    supplierId: row.supplier_id,
    batchId: row.batch_id ?? null,
    settlementModel: row.settlement_model,
    agreedPayoutPesewas:
      row.agreed_payout_pesewas !== null && row.agreed_payout_pesewas !== undefined
        ? Number(row.agreed_payout_pesewas)
        : null,
    currency: 'GHS',
    notes: row.notes ?? null,
    createdByUid: row.created_by_uid,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapSettlement(row: Record<string, any>): SupplierSettlementRecord {
  return {
    id: row.id,
    supplierId: row.supplier_id,
    batchId: row.batch_id ?? null,
    settlementModel: row.settlement_model,
    amountOwedPesewas: Number(row.amount_owed_pesewas ?? 0),
    amountPaidPesewas: Number(row.amount_paid_pesewas ?? 0),
    currency: 'GHS',
    status: row.status,
    agreementNotes: row.agreement_notes ?? null,
    createdByUid: row.created_by_uid,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapSettlementPayment(row: Record<string, any>): SupplierSettlementPaymentRecord {
  return {
    id: row.id,
    settlementId: row.settlement_id,
    amountPesewas: Number(row.amount_pesewas ?? 0),
    currency: 'GHS',
    paymentMethod: row.payment_method,
    paymentReference: row.payment_reference,
    paidAt: row.paid_at,
    notes: row.notes ?? null,
    recordedByUid: row.recorded_by_uid,
    createdAt: row.created_at,
  }
}

function mapDrop(row: Record<string, any>): ClothingDropRecord {
  const dropProducts = Array.isArray(row.drop_products) ? row.drop_products : []
  const productIds = [...dropProducts]
    .sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0))
    .map((dp) => String(dp.listing_id))
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? null,
    scheduledFor: row.scheduled_for,
    intendedWeekday: row.intended_weekday ?? null,
    status: row.status,
    publishedAt: row.published_at ?? null,
    createdByUid: row.created_by_uid,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    productIds,
  }
}

/* -------------------------------------------------------------------------- */
/* Suppliers (private)                                                         */
/* -------------------------------------------------------------------------- */

export async function fetchSuppliers(): Promise<SupplierRecord[]> {
  const { data, error } = await db()
    .from('suppliers')
    .select('*')
    .order('is_active', { ascending: false })
    .order('name', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []).map(mapSupplier)
}

export async function createSupplier(input: SupplierInput): Promise<SupplierRecord> {
  const validationError = validateSupplierInput(input)
  if (validationError) throw new Error(validationError)
  const uid = requireCurrentUid()
  const { data, error } = await db()
    .from('suppliers')
    .insert({
      name: input.name.trim(),
      contact_person: input.contactPerson?.trim() || null,
      phone: input.phone?.trim() || null,
      email: input.email?.trim() || null,
      notes: input.notes?.trim() || null,
      default_settlement_model: input.defaultSettlementModel ?? 'unassigned',
      is_active: input.isActive ?? true,
      created_by_uid: uid,
    })
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return mapSupplier(data)
}

export async function updateSupplier(id: string, input: SupplierInput): Promise<SupplierRecord> {
  const validationError = validateSupplierInput(input)
  if (validationError) throw new Error(validationError)
  requireCurrentUid()
  const { data, error } = await db()
    .from('suppliers')
    .update({
      name: input.name.trim(),
      contact_person: input.contactPerson?.trim() || null,
      phone: input.phone?.trim() || null,
      email: input.email?.trim() || null,
      notes: input.notes?.trim() || null,
      default_settlement_model: input.defaultSettlementModel ?? 'unassigned',
      ...(typeof input.isActive === 'boolean' ? { is_active: input.isActive } : {}),
    })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return mapSupplier(data)
}

/* -------------------------------------------------------------------------- */
/* Inventory intake batches (private)                                          */
/* -------------------------------------------------------------------------- */

export async function fetchInventoryBatches(): Promise<InventoryBatchRecord[]> {
  const { data, error } = await db()
    .from('inventory_batches')
    .select('*')
    .order('received_date', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []).map(mapBatch)
}

export async function createInventoryBatch(
  input: InventoryBatchInput,
): Promise<InventoryBatchRecord> {
  const validationError = validateInventoryBatchInput(input)
  if (validationError) throw new Error(validationError)
  const uid = requireCurrentUid()
  const { data, error } = await db()
    .from('inventory_batches')
    .insert({
      batch_code: input.batchCode.trim(),
      supplier_id: input.supplierId,
      received_date: input.receivedDate,
      item_count_received: input.itemCountReceived,
      settlement_model: input.settlementModel,
      total_cost_pesewas: input.totalCostPesewas,
      currency: 'GHS',
      notes: input.notes?.trim() || null,
      created_by_uid: uid,
    })
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return mapBatch(data)
}

/* -------------------------------------------------------------------------- */
/* Private listing metadata (supplier link, cost, listing_type, size stock)    */
/* -------------------------------------------------------------------------- */

export async function fetchListingRetailMetadata(listingId: string): Promise<{
  listingType: ListingType
  sizeStock: SizeStockEntry[]
  cost: ListingCostRecord | null
  inventoryLink: ListingInventoryLinkRecord | null
}> {
  const [listingRes, sizesRes, costRes, linkRes] = await Promise.all([
    db().from('listings').select('listing_type').eq('id', listingId).maybeSingle(),
    db()
      .from('listing_size_stock')
      .select('size_label, stock_quantity')
      .eq('listing_id', listingId)
      .order('size_label', { ascending: true }),
    db()
      .from('listing_costs')
      .select('listing_id, acquisition_cost_pesewas, cleaning_repair_cost_pesewas, currency, updated_at')
      .eq('listing_id', listingId)
      .maybeSingle(),
    db()
      .from('listing_inventory_links')
      .select('*')
      .eq('listing_id', listingId)
      .maybeSingle(),
  ])

  if (listingRes.error) throw new Error(listingRes.error.message)
  if (sizesRes.error) throw new Error(sizesRes.error.message)
  if (costRes.error) throw new Error(costRes.error.message)
  if (linkRes.error) throw new Error(linkRes.error.message)

  const listingType: ListingType =
    listingRes.data?.listing_type === 'multi_stock' ? 'multi_stock' : 'single'

  const sizeStock: SizeStockEntry[] = (sizesRes.data ?? []).map((row: Record<string, any>) => ({
    sizeLabel: String(row.size_label),
    stockQuantity: Number(row.stock_quantity ?? 0),
  }))

  const cost: ListingCostRecord | null = costRes.data
    ? {
        listingId: costRes.data.listing_id,
        acquisitionCostPesewas: Number(costRes.data.acquisition_cost_pesewas ?? 0),
        cleaningRepairCostPesewas: Number(costRes.data.cleaning_repair_cost_pesewas ?? 0),
        currency: 'GHS',
        updatedAt: costRes.data.updated_at,
      }
    : null

  const inventoryLink: ListingInventoryLinkRecord | null = linkRes.data
    ? mapInventoryLink(linkRes.data)
    : null

  return { listingType, sizeStock, cost, inventoryLink }
}

export async function saveListingRetailMetadata(params: {
  listingId: string
  listingType: ListingType
  stock: number
  sizeStock: readonly SizeStockEntry[]
  acquisitionCostPesewas: number
  cleaningRepairCostPesewas: number
  supplierId?: string | null
  batchId?: string | null
  settlementModel?: SettlementModel
  agreedPayoutPesewas?: number | null
  notes?: string | null
}): Promise<void> {
  requireCurrentUid()
  const normalizedSizes = normalizeSizeStockEntries(params.sizeStock)
  const validationError = validateListingTypeAndStock({
    listingType: params.listingType,
    stock: params.stock,
    sizeStock: params.listingType === 'multi_stock' ? normalizedSizes : undefined,
  })
  if (validationError) throw new Error(validationError)

  const resolvedStock =
    params.listingType === 'multi_stock' && normalizedSizes.length > 0
      ? totalSizeStock(normalizedSizes)
      : params.listingType === 'single'
        ? Math.min(1, Math.max(0, params.stock))
        : params.stock

  const sizeStockPayload =
    params.listingType === 'multi_stock'
      ? normalizedSizes.map((entry) => ({
          size_label: entry.sizeLabel,
          stock_quantity: entry.stockQuantity,
        }))
      : []

  const { error } = await db().rpc('save_listing_retail_metadata', {
    p_listing_id: params.listingId,
    p_listing_type: params.listingType,
    p_stock: resolvedStock,
    p_size_stock: sizeStockPayload,
    p_acquisition_cost_pesewas: Math.max(0, Math.round(params.acquisitionCostPesewas)),
    p_cleaning_repair_cost_pesewas: Math.max(0, Math.round(params.cleaningRepairCostPesewas)),
    p_supplier_id: params.supplierId?.trim() || null,
    p_batch_id: params.batchId?.trim() || null,
    p_settlement_model: params.settlementModel ?? 'unassigned',
    p_agreed_payout_pesewas:
      typeof params.agreedPayoutPesewas === 'number'
        ? Math.max(0, Math.round(params.agreedPayoutPesewas))
        : null,
    p_notes: params.notes?.trim() || null,
  })
  if (error) throw new Error(error.message)
}

export async function fetchPublicListingSizeStock(
  listingId: string,
): Promise<{ listingType: ListingType; sizeStock: SizeStockEntry[] }> {
  const [listingRes, sizesRes] = await Promise.all([
    db().from('listings').select('listing_type').eq('id', listingId).maybeSingle(),
    db()
      .from('listing_size_stock')
      .select('size_label, stock_quantity')
      .eq('listing_id', listingId)
      .gt('stock_quantity', 0)
      .order('size_label', { ascending: true }),
  ])

  if (listingRes.error) throw new Error(listingRes.error.message)
  if (sizesRes.error) throw new Error(sizesRes.error.message)

  const listingType: ListingType =
    listingRes.data?.listing_type === 'multi_stock' ? 'multi_stock' : 'single'
  const sizeStock: SizeStockEntry[] = (sizesRes.data ?? []).map((row: Record<string, any>) => ({
    sizeLabel: String(row.size_label),
    stockQuantity: Number(row.stock_quantity ?? 0),
  }))

  return { listingType, sizeStock }
}

/* -------------------------------------------------------------------------- */
/* Supplier settlements (private, append-only payments via RPC)                */
/* -------------------------------------------------------------------------- */

export async function fetchSupplierSettlements(): Promise<SupplierSettlementRecord[]> {
  const { data, error } = await db()
    .from('supplier_settlements')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []).map(mapSettlement)
}

export async function createSupplierSettlement(
  input: SupplierSettlementInput,
): Promise<SupplierSettlementRecord> {
  const validationError = validateSettlementInput(input)
  if (validationError) throw new Error(validationError)
  const uid = requireCurrentUid()
  const { data, error } = await db()
    .from('supplier_settlements')
    .insert({
      supplier_id: input.supplierId,
      batch_id: input.batchId || null,
      settlement_model: input.settlementModel,
      amount_owed_pesewas: input.amountOwedPesewas,
      amount_paid_pesewas: 0,
      currency: 'GHS',
      status: input.status ?? 'pending',
      agreement_notes: input.agreementNotes?.trim() || null,
      created_by_uid: uid,
    })
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return mapSettlement(data)
}

export async function updateSupplierSettlementStatus(
  settlementId: string,
  status: Extract<SettlementStatus, 'pending' | 'on_hold' | 'cancelled'>,
): Promise<SupplierSettlementRecord> {
  requireCurrentUid()
  const { data, error } = await db()
    .from('supplier_settlements')
    .update({ status })
    .eq('id', settlementId)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return mapSettlement(data)
}

export async function fetchSettlementPayments(
  settlementId: string,
): Promise<SupplierSettlementPaymentRecord[]> {
  const { data, error } = await db()
    .from('supplier_settlement_payments')
    .select('*')
    .eq('settlement_id', settlementId)
    .order('paid_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []).map(mapSettlementPayment)
}

export async function recordSupplierSettlementPayment(
  input: RecordSettlementPaymentInput,
  remainingBalancePesewas: number,
): Promise<SupplierSettlementRecord> {
  const validationError = validateSettlementPaymentInput(input, remainingBalancePesewas)
  if (validationError) throw new Error(validationError)
  requireCurrentUid()
  const { data, error } = await db().rpc('record_supplier_settlement_payment', {
    p_settlement_id: input.settlementId,
    p_amount_pesewas: input.amountPesewas,
    p_payment_method: input.paymentMethod,
    p_payment_reference: input.paymentReference.trim(),
    p_paid_at: input.paidAt ?? new Date().toISOString(),
    p_notes: input.notes?.trim() || null,
  })
  if (error) throw new Error(error.message)
  return mapSettlement(data)
}

/* -------------------------------------------------------------------------- */
/* Scheduled clothing drops                                                    */
/* -------------------------------------------------------------------------- */

export async function fetchClothingDrops(): Promise<ClothingDropRecord[]> {
  const { data, error } = await db()
    .from('clothing_drops')
    .select('*, drop_products ( listing_id, position )')
    .order('scheduled_for', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []).map(mapDrop)
}

export async function createClothingDrop(input: ClothingDropInput): Promise<ClothingDropRecord> {
  const validationError = validateClothingDropInput(input)
  if (validationError) throw new Error(validationError)
  const uid = requireCurrentUid()
  const { data, error } = await db()
    .from('clothing_drops')
    .insert({
      title: input.title.trim(),
      description: input.description?.trim() || null,
      scheduled_for: new Date(input.scheduledFor).toISOString(),
      intended_weekday: input.intendedWeekday ?? null,
      status: input.status ?? 'draft',
      created_by_uid: uid,
    })
    .select('*, drop_products ( listing_id, position )')
    .single()
  if (error) throw new Error(error.message)

  if (input.productIds && input.productIds.length > 0) {
    await setDropProducts(data.id, input.productIds)
  }
  const all = await fetchClothingDrops()
  return all.find((d) => d.id === data.id) ?? mapDrop(data)
}

export async function updateClothingDrop(
  dropId: string,
  input: ClothingDropInput,
): Promise<ClothingDropRecord> {
  const validationError = validateClothingDropInput(input)
  if (validationError) throw new Error(validationError)
  requireCurrentUid()
  const { error } = await db()
    .from('clothing_drops')
    .update({
      title: input.title.trim(),
      description: input.description?.trim() || null,
      scheduled_for: new Date(input.scheduledFor).toISOString(),
      intended_weekday: input.intendedWeekday ?? null,
      ...(input.status ? { status: input.status } : {}),
    })
    .eq('id', dropId)
  if (error) throw new Error(error.message)

  if (input.productIds) {
    await setDropProducts(dropId, input.productIds)
  }
  const all = await fetchClothingDrops()
  const updated = all.find((d) => d.id === dropId)
  if (!updated) throw new Error('Drop was updated, but could not be reloaded.')
  return updated
}

export async function setDropProducts(dropId: string, listingIds: readonly string[]): Promise<void> {
  requireCurrentUid()
  const uniqueIds = Array.from(new Set(listingIds.filter(Boolean)))
  const { error } = await db().rpc('set_drop_products', {
    p_drop_id: dropId,
    p_listing_ids: uniqueIds,
  })
  if (error) throw new Error(error.message)
}

export async function publishClothingDrop(
  dropId: string,
  publishListings = false,
): Promise<ClothingDropRecord> {
  requireCurrentUid()
  const { error } = await db().rpc('publish_clothing_drop', {
    p_drop_id: dropId,
    p_publish_listings: publishListings,
  })
  if (error) throw new Error(error.message)
  const all = await fetchClothingDrops()
  const updated = all.find((d) => d.id === dropId)
  if (!updated) throw new Error('Drop was published, but could not be reloaded.')
  return updated
}

export async function deleteClothingDrop(dropId: string): Promise<void> {
  requireCurrentUid()
  const { error } = await db().from('clothing_drops').delete().eq('id', dropId)
  if (error) throw new Error(error.message)
}
