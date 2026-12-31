import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import Link from '@/v0/shims/link'
import { Boxes, PackagePlus, Plus } from 'lucide-react'

import {
  createInventoryBatch,
  fetchInventoryBatches,
  fetchSuppliers,
  formatPesewasGhs,
  generateBatchCode,
  parseGhsInputToPesewas,
  type InventoryBatchRecord,
  type SettlementModel,
  type SupplierRecord,
} from '@/lib/supabase/retail'
import { formatDate } from '@/v0/lib/format'
import { useToast } from '@/v0/components/providers/toast-provider'
import { PageHeading } from '@/v0/components/dashboard/page-heading'
import { StatCard } from '@/v0/components/dashboard/stat-card'
import { Pill } from '@/v0/components/ui-kit/badge'
import { Button, buttonStyles } from '@/v0/components/ui-kit/button'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { Field, SelectShell, inputClass, selectClass, textareaClass } from '@/v0/components/ui-kit/field'

const SETTLEMENT_LABELS: Record<SettlementModel, string> = {
  unassigned: 'Decide later',
  consignment: 'Consignment',
  wholesale: 'Wholesale',
}

export function IntakeManager() {
  const { toast } = useToast()
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([])
  const [batches, setBatches] = useState<InventoryBatchRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const [batchCode, setBatchCode] = useState(() => generateBatchCode())
  const [supplierId, setSupplierId] = useState('')
  const [receivedDate, setReceivedDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [itemCount, setItemCount] = useState('1')
  const [settlementModel, setSettlementModel] = useState<SettlementModel>('unassigned')
  const [totalCostGhs, setTotalCostGhs] = useState('0')
  const [notes, setNotes] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [supList, batchList] = await Promise.all([fetchSuppliers(), fetchInventoryBatches()])
      setSuppliers(supList)
      setBatches(batchList)
      if (!supplierId && supList.length > 0) {
        const firstActive = supList.find((s) => s.isActive) ?? supList[0]
        if (firstActive) {
          setSupplierId(firstActive.id)
          setSettlementModel(firstActive.defaultSettlementModel)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load intake batches.')
    } finally {
      setLoading(false)
    }
  }, [supplierId])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const supplierMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers])
  const totalItemsReceived = batches.reduce((sum, b) => sum + b.itemCountReceived, 0)
  const totalBatchCostPesewas = batches.reduce((sum, b) => sum + b.totalCostPesewas, 0)

  function handleSupplierChange(nextId: string) {
    setSupplierId(nextId)
    const supplier = supplierMap.get(nextId)
    if (supplier) setSettlementModel(supplier.defaultSettlementModel)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const costPesewas = parseGhsInputToPesewas(totalCostGhs || '0')
    if (costPesewas === null) {
      toast('Enter a valid total cost in GH₵ (up to 2 decimal places).', 'error')
      return
    }
    setSaving(true)
    try {
      const created = await createInventoryBatch({
        batchCode,
        supplierId,
        receivedDate,
        itemCountReceived: Number(itemCount),
        settlementModel,
        totalCostPesewas: costPesewas,
        notes,
      })
      toast(`Recorded intake batch ${created.batchCode}`)
      setFormOpen(false)
      setBatchCode(generateBatchCode())
      setItemCount('1')
      setTotalCostGhs('0')
      setNotes('')
      await loadData()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not record intake batch.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeading
        eyebrow="Retail operations"
        title="Inventory intake"
        description="Log received clothing batches from suppliers with private cost and settlement terms before listing individual pieces."
        actions={
          <Button
            onClick={() => {
              setBatchCode(generateBatchCode())
              setFormOpen(true)
            }}
            disabled={suppliers.length === 0}
          >
            <Plus className="size-4" aria-hidden="true" />
            Record batch
          </Button>
        }
      />

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Intake batches" value={batches.length} icon={Boxes} />
        <StatCard label="Pieces received" value={totalItemsReceived} icon={PackagePlus} />
        <StatCard
          label="Recorded batch cost"
          value={formatPesewasGhs(totalBatchCostPesewas)}
          icon={Boxes}
        />
      </div>

      {suppliers.length === 0 && !loading && (
        <div className="mt-5 rounded-xl border-2 border-dashed border-line/35 bg-surface-raised p-4 text-sm font-semibold">
          Add at least one supplier before recording an intake batch.{' '}
          <Link href="/owner/suppliers" className="underline decoration-2 underline-offset-4 hover:decoration-gold">
            Go to Suppliers
          </Link>
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-5 rounded-xl border-2 border-line bg-surface p-4 sm:p-5"
        >
          <h2 className="font-display text-xl font-extrabold tracking-[-0.01em]">
            New intake batch
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Batch code" htmlFor="batch-code">
              <input
                id="batch-code"
                value={batchCode}
                onChange={(e) => setBatchCode(e.target.value)}
                className={inputClass}
                required
              />
            </Field>
            <Field label="Supplier" htmlFor="batch-supplier">
              <SelectShell>
                <select
                  id="batch-supplier"
                  value={supplierId}
                  onChange={(e) => handleSupplierChange(e.target.value)}
                  className={selectClass}
                  required
                >
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name}
                      {!supplier.isActive ? ' (inactive)' : ''}
                    </option>
                  ))}
                </select>
              </SelectShell>
            </Field>
            <Field label="Received date" htmlFor="batch-date">
              <input
                id="batch-date"
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className={inputClass}
                required
              />
            </Field>
            <Field label="Item count received" htmlFor="batch-count">
              <input
                id="batch-count"
                type="number"
                inputMode="numeric"
                min={0}
                max={10000}
                step={1}
                value={itemCount}
                onChange={(e) => setItemCount(e.target.value)}
                className={inputClass}
                required
              />
            </Field>
            <Field label="Settlement model" htmlFor="batch-model">
              <SelectShell>
                <select
                  id="batch-model"
                  value={settlementModel}
                  onChange={(e) => setSettlementModel(e.target.value as SettlementModel)}
                  className={selectClass}
                >
                  <option value="unassigned">Decide later</option>
                  <option value="consignment">Consignment</option>
                  <option value="wholesale">Wholesale</option>
                </select>
              </SelectShell>
            </Field>
            <Field
              label="Total batch cost (GH₵)"
              htmlFor="batch-cost"
              hint="Private only — never shown to customers."
            >
              <input
                id="batch-cost"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={totalCostGhs}
                onChange={(e) => setTotalCostGhs(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Notes" htmlFor="batch-notes" optional className="sm:col-span-2">
              <textarea
                id="batch-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Bale grade, defect observations, agreed payout note…"
                className={textareaClass}
              />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save intake batch'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border-2 border-red-text/40 bg-red-text/10 p-3.5 text-sm font-bold text-red-text"
        >
          {error}
        </p>
      )}

      {loading ? (
        <p className="mt-6 text-sm font-semibold text-muted-foreground">Loading intake batches…</p>
      ) : batches.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="No intake batches yet"
          description="Record received bales or vendor lots here to link products back to their supplier and private acquisition cost."
          className="mt-5"
        />
      ) : (
        <div className="mt-5 overflow-x-auto rounded-xl border-2 border-line/20 bg-surface">
          <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
            <caption className="sr-only">Inventory intake batches</caption>
            <thead className="border-b-2 border-line/15 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-extrabold">Batch</th>
                <th scope="col" className="px-3 py-3 font-extrabold">Supplier</th>
                <th scope="col" className="px-3 py-3 font-extrabold">Received</th>
                <th scope="col" className="px-3 py-3 font-extrabold">Items</th>
                <th scope="col" className="px-3 py-3 font-extrabold">Terms</th>
                <th scope="col" className="px-3 py-3 font-extrabold">Batch cost</th>
                <th scope="col" className="px-4 py-3 text-right font-extrabold">Listing</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-line/10">
              {batches.map((batch) => {
                const supplier = supplierMap.get(batch.supplierId)
                return (
                  <tr key={batch.id}>
                    <td className="px-4 py-3">
                      <p className="font-extrabold">{batch.batchCode}</p>
                      {batch.notes && (
                        <p className="max-w-xs truncate text-xs font-medium text-muted-foreground">
                          {batch.notes}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 font-semibold">{supplier?.name ?? 'Supplier'}</td>
                    <td className="px-3 py-3 font-medium text-muted-foreground">
                      {formatDate(batch.receivedDate)}
                    </td>
                    <td className="px-3 py-3 font-bold tabular-nums">{batch.itemCountReceived}</td>
                    <td className="px-3 py-3">
                      <Pill className="border-line/30 bg-surface-raised">
                        {SETTLEMENT_LABELS[batch.settlementModel]}
                      </Pill>
                    </td>
                    <td className="px-3 py-3 font-extrabold tabular-nums">
                      {formatPesewasGhs(batch.totalCostPesewas)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/owner/inventory/new?supplierId=${encodeURIComponent(batch.supplierId)}&batchId=${encodeURIComponent(batch.id)}&settlementModel=${encodeURIComponent(batch.settlementModel)}`}
                        className={buttonStyles({ variant: 'outline', size: 'sm' })}
                      >
                        <PackagePlus className="size-3.5" aria-hidden="true" />
                        Add piece
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
