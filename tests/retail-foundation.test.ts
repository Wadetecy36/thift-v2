import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import {
  calculateGrossMarginPesewas,
  computeSettlementSummary,
  formatPesewasGhs,
  getNextIntendedDropDate,
  normalizeSizeStockEntries,
  parseGhsInputToPesewas,
  totalSizeStock,
  validateClothingDropInput,
  validateInventoryBatchInput,
  validateListingTypeAndStock,
  validateSettlementInput,
  validateSettlementPaymentInput,
  validateSupplierInput,
} from '../src/lib/supabase/retail'
import { mapPublicListingToProduct } from '../src/lib/supabase/inventory'
import { buildCodOrderItems } from '../src/lib/supabase/orders'

const MIGRATION_PATH = 'supabase/migrations/20261230200000_retail_suppliers_intake_drops.sql'
const PGTAP_PATH = 'supabase/tests/database/retail_foundation_rls.test.sql'

const migrationSql = readFileSync(MIGRATION_PATH, 'utf8')
const pgTapSql = readFileSync(PGTAP_PATH, 'utf8')

test('retail migration enforces RLS, force RLS, and least-privilege grants on every new table', () => {
  const newTables = [
    'suppliers',
    'inventory_batches',
    'listing_inventory_links',
    'listing_size_stock',
    'supplier_settlements',
    'supplier_settlement_payments',
    'clothing_drops',
    'drop_products',
  ]

  for (const table of newTables) {
    assert.match(
      migrationSql,
      new RegExp(`alter table public\\.${table} enable row level security;`, 'i'),
      `Missing ENABLE ROW LEVEL SECURITY on ${table}`,
    )
    assert.match(
      migrationSql,
      new RegExp(`alter table public\\.${table} force row level security;`, 'i'),
      `Missing FORCE ROW LEVEL SECURITY on ${table}`,
    )
    assert.match(
      migrationSql,
      new RegExp(`revoke all on table public\\.${table} from public, anon, authenticated;`, 'i'),
      `Missing REVOKE ALL on ${table}`,
    )
  }
})

test('retail migration separates private supplier/cost data from public.listings and avoids email auth', () => {
  const listingAlterBlock = migrationSql.slice(
    migrationSql.indexOf('alter table public.listings'),
    migrationSql.indexOf('-- 2. Extend `public.listing_costs`'),
  )
  assert.doesNotMatch(listingAlterBlock, /supplier_id|batch_id|acquisition_cost|margin|settlement/i)
  assert.doesNotMatch(migrationSql, /email_verified|auth\.jwt\(\)->>'email'/i)
  assert.match(migrationSql, /create table if not exists public\.listing_inventory_links/i)
  assert.match(migrationSql, /grant select on table public\.supplier_settlement_payments to anon, authenticated;/i)
  assert.doesNotMatch(
    migrationSql,
    /grant (select, )?(insert|update|delete)[^;]*on table public\.supplier_settlement_payments/i,
  )
})

test('every SECURITY DEFINER function in retail migration sets an empty search_path', () => {
  const blocks = migrationSql.split(/create or replace function /i).slice(1)
  assert.ok(blocks.length >= 6, 'Expected at least 6 functions in retail migration')
  for (const block of blocks) {
    const fnName = block.split('(')[0]?.trim()
    if (/security definer/i.test(block.split('as $$')[0] ?? '')) {
      assert.match(
        block.split('as $$')[0] ?? '',
        /set search_path = ''/i,
        `Function ${fnName} uses SECURITY DEFINER without empty search_path`,
      )
    }
  }
})

test('retail migration restricts mutations to authorized Store Owners while keeping Super Admin read oversight', () => {
  assert.match(migrationSql, /create policy "store owners and admins read suppliers"[^;]*is_thrifted_authorized_seller\(\)[^;]*is_thrifted_admin\(\)/i)
  assert.match(migrationSql, /create policy "store owners insert suppliers"[^;]*is_thrifted_authorized_seller\(\)/i)
  assert.match(migrationSql, /create policy "store owners update suppliers"[^;]*is_thrifted_authorized_seller\(\)/i)
  assert.doesNotMatch(migrationSql, /create policy "store owners insert suppliers"[^;]*is_thrifted_admin\(\)/i)
  assert.doesNotMatch(migrationSql, /create policy "store owners insert inventory batches"[^;]*is_thrifted_admin\(\)/i)
  assert.doesNotMatch(migrationSql, /create policy "store owners insert supplier settlements"[^;]*is_thrifted_admin\(\)/i)
  assert.doesNotMatch(migrationSql, /create policy "store owners insert clothing drops"[^;]*is_thrifted_admin\(\)/i)
  assert.match(migrationSql, /guard_supplier_settlement_ledger/i)
  assert.match(migrationSql, /Single-piece items have a fixed quantity of 1\./i)
  assert.match(migrationSql, /Please select a size for multi-stock items\./i)
})

test('gross margin calculator uses integer pesewas and computes retail minus acquisition', () => {
  const result = calculateGrossMarginPesewas(15000, 6000, 1500)
  assert.equal(result.grossMarginPesewas, 9000)
  assert.equal(result.totalCostPesewas, 7500)
  assert.equal(result.netMarginPesewas, 7500)
  assert.equal(result.grossMarginPercent, 60)

  const loss = calculateGrossMarginPesewas(5000, 7000, 0)
  assert.equal(loss.grossMarginPesewas, -2000)
  assert.equal(loss.grossMarginPercent, -40)

  assert.equal(parseGhsInputToPesewas('125.50'), 12550)
  assert.equal(parseGhsInputToPesewas('125'), 12500)
  assert.equal(parseGhsInputToPesewas('-5'), null)
  assert.equal(formatPesewasGhs(12550), 'GH₵ 125.50')
  assert.equal(formatPesewasGhs(-2000), '-GH₵ 20.00')
})

test('SINGLE vs MULTI-STOCK validation enforces fixed stock for single and unique sizes for multi-stock', () => {
  assert.equal(validateListingTypeAndStock({ listingType: 'single', stock: 1 }), null)
  assert.equal(validateListingTypeAndStock({ listingType: 'single', stock: 0 }), null)
  assert.ok(validateListingTypeAndStock({ listingType: 'single', stock: 2 }))

  const sizes = normalizeSizeStockEntries([
    { sizeLabel: ' M ', stockQuantity: 3 },
    { sizeLabel: 'L', stockQuantity: 2 },
  ])
  assert.equal(totalSizeStock(sizes), 5)
  assert.equal(
    validateListingTypeAndStock({ listingType: 'multi_stock', stock: 5, sizeStock: sizes }),
    null,
  )
  assert.ok(
    validateListingTypeAndStock({
      listingType: 'multi_stock',
      stock: 4,
      sizeStock: [
        { sizeLabel: 'M', stockQuantity: 2 },
        { sizeLabel: 'm', stockQuantity: 2 },
      ],
    }),
  )
})

test('supplier, intake batch, settlement payment, and clothing drop validators enforce business rules', () => {
  assert.ok(validateSupplierInput({ name: 'A' }))
  assert.equal(validateSupplierInput({ name: 'Kantamanto Hub', defaultSettlementModel: 'consignment' }), null)

  assert.ok(
    validateInventoryBatchInput({
      batchCode: 'B-1',
      supplierId: '',
      receivedDate: '2026-12-30',
      itemCountReceived: 10,
      settlementModel: 'wholesale',
      totalCostPesewas: 50000,
    }),
  )
  assert.equal(
    validateInventoryBatchInput({
      batchCode: 'B-20261230-01',
      supplierId: 'sup-1',
      receivedDate: '2026-12-30',
      itemCountReceived: 10,
      settlementModel: 'wholesale',
      totalCostPesewas: 50000,
    }),
    null,
  )

  assert.equal(
    validateSettlementInput({
      supplierId: 'sup-1',
      settlementModel: 'consignment',
      amountOwedPesewas: 20000,
    }),
    null,
  )

  const summary = computeSettlementSummary({
    amountOwedPesewas: 20000,
    amountPaidPesewas: 5000,
    status: 'partially_paid',
  })
  assert.equal(summary.remainingPesewas, 15000)
  assert.equal(summary.canRecordPayment, true)

  assert.ok(
    validateSettlementPaymentInput(
      {
        settlementId: 'set-1',
        amountPesewas: 16000,
        paymentMethod: 'mobile_money',
        paymentReference: 'MOMO-1',
      },
      summary.remainingPesewas,
    ),
  )
  assert.ok(
    validateSettlementPaymentInput(
      {
        settlementId: 'set-1',
        amountPesewas: 5000,
        paymentMethod: 'cash',
        paymentReference: '   ',
      },
      summary.remainingPesewas,
    ),
  )
  assert.equal(
    validateSettlementPaymentInput(
      {
        settlementId: 'set-1',
        amountPesewas: 15000,
        paymentMethod: 'mobile_money',
        paymentReference: 'MOMO-2026',
      },
      summary.remainingPesewas,
    ),
    null,
  )

  const nextDrop = getNextIntendedDropDate(new Date('2026-12-30T10:00:00Z'))
  assert.ok(['monday', 'wednesday', 'saturday'].includes(nextDrop.weekday))
  assert.equal(
    validateClothingDropInput({
      title: 'Saturday Vintage Edit',
      scheduledFor: nextDrop.date.toISOString(),
      intendedWeekday: nextDrop.weekday,
    }),
    null,
  )
  assert.ok(
    validateClothingDropInput({
      title: 'Invalid Day Drop',
      scheduledFor: nextDrop.date.toISOString(),
      intendedWeekday: 'tuesday' as never,
    }),
  )
})

test('mapPublicListingToProduct excludes supplier, cost, settlement, and margin fields', () => {
  const listing = {
    id: '00000000-0000-0000-0000-000000000001',
    seller_id: 'owner-uid',
    category_id: '00000000-0000-0000-0000-000000000002',
    title: 'Vintage Jacket',
    description: 'Clean vintage jacket in great condition.',
    defects: null,
    gender: 'Unisex',
    brand: 'Nike',
    price_pesewas: 18000,
    previous_price_pesewas: null,
    currency: 'GHS',
    condition: 'Slightly used',
    size: 'L',
    location: 'Accra',
    stock: 1,
    negotiable: true,
    delivery_option: 'Rider Delivery',
    garment_art: { silhouette: 'jacket', primaryColor: '#111111' },
    status: 'published',
    created_at: '2026-12-30T00:00:00Z',
    updated_at: '2026-12-30T00:00:00Z',
    // Simulate unexpected extra private properties if a caller ever passed them
    supplier_id: 'secret-supplier',
    acquisition_cost_pesewas: 4000,
    gross_margin_pesewas: 14000,
  } as unknown as Parameters<typeof mapPublicListingToProduct>[0]['listing']

  const mapped = mapPublicListingToProduct({
    listing,
    categoryName: 'Vintage',
    imageUrls: ['https://example.com/jacket.webp'],
  })

  const keys = Object.keys(mapped)
  for (const forbidden of [
    'supplier_id',
    'supplierId',
    'batch_id',
    'batchId',
    'acquisition_cost_pesewas',
    'acquisitionCostPesewas',
    'gross_margin_pesewas',
    'grossMarginPesewas',
    'settlement_model',
  ]) {
    assert.equal(keys.includes(forbidden), false, `Public Product leaked ${forbidden}`)
  }
})

test('buildCodOrderItems forwards optional selectedSize without weakening price or offer checks', () => {
  const payload = buildCodOrderItems([
    {
      listingId: '11111111-1111-4111-8111-111111111111',
      quantity: 2,
      unitPriceGhs: 120,
      selectedSize: 'XL',
    },
  ]) as Array<Record<string, unknown>>

  assert.equal(payload[0]?.selected_size, 'XL')
  assert.equal(payload[0]?.expected_unit_price_pesewas, 12000)
})

test('retail pgTAP test plan matches its assertion count', () => {
  const planMatch = pgTapSql.match(/select plan\((\d+)\);/i)
  assert.ok(planMatch, 'Missing pgTAP plan() declaration')
  const declared = Number(planMatch[1])
  const assertions = (
    pgTapSql.match(/\bselect\s+(ok|is|isnt|throws_ok|lives_ok|results_eq|is_empty)\(/gi) ?? []
  ).length
  assert.equal(assertions, declared, `pgTAP plan(${declared}) != ${assertions} assertions`)
})

test('retail migration includes audited security and data-integrity hardening', () => {
  // Single-piece listing cannot hold size_stock rows
  assert.match(migrationSql, /create or replace function public\.prevent_single_listing_with_size_stock\(\)/i)
  assert.match(migrationSql, /create unique index if not exists listing_size_stock_listing_lower_size_idx/i)
  assert.match(
    migrationSql,
    /create policy "public reads available sizes of published listings"[\s\S]*?listing\.listing_type = 'multi_stock'/i,
  )

  // Settlement ledger GUC bypass requires trusted DB role + column-level UPDATE excludes ledger-managed columns
  assert.match(
    migrationSql,
    /current_setting\('thrifted\.allow_settlement_payment_update', true\) = 'true'\s+and current_user not in \('anon', 'authenticated'\)/i,
  )
  const settlementUpdateGrant = migrationSql.match(
    /grant update \(([\s\S]*?)\) on table public\.supplier_settlements to anon, authenticated;/i,
  )
  assert.ok(settlementUpdateGrant, 'Expected column-level UPDATE grant on public.supplier_settlements')
  for (const forbidden of ['amount_paid_pesewas', 'created_by_uid', 'currency', 'id', 'created_at']) {
    assert.doesNotMatch(
      settlementUpdateGrant[1] ?? '',
      new RegExp(`\\b${forbidden}\\b`, 'i'),
      `supplier_settlements UPDATE grant must exclude ${forbidden}`,
    )
  }

  // Clothing drop direct publish bypass blocked by trigger
  assert.match(migrationSql, /create or replace function public\.guard_clothing_drop_publication\(\)/i)

  // Order item selected_size is immutable once recorded
  const snapshotTrigger = migrationSql.match(
    /create or replace function public\.prevent_order_item_snapshot_changes\(\)[\s\S]*?\$\$;/i,
  )
  assert.ok(snapshotTrigger, 'Expected prevent_order_item_snapshot_changes() replacement')
  assert.match(snapshotTrigger[0], /new\.selected_size/i)
  assert.match(snapshotTrigger[0], /old\.selected_size/i)

  // Pre-migration idempotency fingerprint omits null selected_size; single listings ignore client selected_size
  assert.match(
    migrationSql,
    /when nullif\(btrim\(coalesce\(requested\.value->>'selected_size', ''\)\), ''\) is not null/i,
  )
  assert.match(
    migrationSql,
    /when listing\.listing_type = 'single' then listing\.size/i,
  )

  // Cancellation restore matches size_label case-insensitively like the unique index
  assert.match(
    migrationSql,
    /and lower\(size_label\) = lower\(item_row\.selected_size\)/i,
  )
})

test('every pgTAP test file loads pgtap and uses the canonical Firebase project ID', () => {
  const dir = 'supabase/tests/database'
  const files = readdirSync(dir).filter((name) => name.endsWith('.sql'))
  assert.ok(files.length >= 1, 'Expected pgTAP files in supabase/tests/database')

  for (const file of files) {
    const sql = readFileSync(`${dir}/${file}`, 'utf8')
    assert.doesNotMatch(sql, /thrifted-dfad2/i, `${file} references wrong Firebase project ID thrifted-dfad2`)
    assert.match(
      sql,
      /create extension if not exists pgtap with schema extensions;/i,
      `${file} must load pgtap extension`,
    )
  }
})

test('multi-size checkout and atomic metadata/drop RPCs enforce authorization and integrity', () => {
  // Multi-size checkout enforces (listing_id, lower(selected_size)) and single-piece uniqueness
  assert.match(migrationSql, /Each listing and size combination may appear only once in an order\./i)
  assert.match(migrationSql, /Each accepted offer may appear only once in an order\./i)
  assert.match(migrationSql, /Single-piece listings may appear only once in an order\./i)
  assert.match(
    migrationSql,
    /order by item\.listing_id, lower\(coalesce\(item\.selected_size, ''\)\)/i,
  )

  // Atomic RPCs exist with SECURITY DEFINER, empty search_path, and Store Owner authorization
  assert.match(
    migrationSql,
    /create or replace function public\.save_listing_retail_metadata\([\s\S]*?security definer[\s\S]*?set search_path = ''[\s\S]*?is_thrifted_authorized_seller\(\)/i,
  )
  assert.match(
    migrationSql,
    /create or replace function public\.set_drop_products\([\s\S]*?security definer[\s\S]*?set search_path = ''[\s\S]*?is_thrifted_authorized_seller\(\)/i,
  )
  assert.match(
    migrationSql,
    /revoke all on function public\.save_listing_retail_metadata\([\s\S]*?\) from public;/i,
  )
  assert.match(
    migrationSql,
    /revoke all on function public\.set_drop_products\(uuid, uuid\[\]\) from public;/i,
  )

  // Client service delegates to atomic RPCs rather than sequential multi-table writes
  const retailService = readFileSync('src/lib/supabase/retail.ts', 'utf8')
  assert.match(retailService, /\.rpc\('save_listing_retail_metadata',/)
  assert.match(retailService, /\.rpc\('set_drop_products',/)
})


