import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Banknote, CheckCircle2, Clock, Plus, ReceiptText } from 'lucide-react'

import {
  computeSettlementSummary,
  createSupplierSettlement,
  fetchInventoryBatches,
  fetchSettlementPayments,
  fetchSuppliers,
  fetchSupplierSettlements,
  formatPesewasGhs,
  parseGhsInputToPesewas,
  recordSupplierSettlementPayment,
  updateSupplierSettlementStatus,
  type InventoryBatchRecord,
  type SettlementPaymentMethod,
  type SettlementRecordModel,
  type SettlementStatus,
  type SupplierRecord,
  type SupplierSettlementPaymentRecord,
  type SupplierSettlementRecord,
} from '@/lib/supabase/retail'
import { formatDateTime } from '@/v0/lib/format'
import { useToast } from '@/v0/components/providers/toast-provider'
import { PageHeading } from '@/v0/components/dashboard/page-heading'
import { StatCard } from '@/v0/components/dashboard/stat-card'
import { Pill } from '@/v0/components/ui-kit/badge'
import { Button } from '@/v0/components/ui-kit/button'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { Field, SelectShell, inputClass, selectClass, textareaClass } from '@/v0/components/ui-kit/field'
import { cn } from '@/v0/lib/utils'

const STATUS_LABELS: Record<SettlementStatus, string> = {
  pending: 'Pending',
  partially_paid: 'Partially paid',
  paid: 'Paid',
  on_hold: 'On hold',
  cancelled: 'Cancelled',
}

const STATUS_STYLES: Record<SettlementStatus, string> = {
  pending: 'border-line bg-gold text-ink',
  partially_paid: 'border-line bg-surface-raised text-foreground',
  paid: 'border-line bg-green text-green-foreground',
  on_hold: 'border-line/40 bg-muted text-muted-foreground',
  cancelled: 'border-line/25 bg-muted text-muted-foreground',
}

const METHOD_LABELS: Record<SettlementPaymentMethod, string> = {
  cash: 'Cash',
  mobile_money: 'Mobile Money',
  bank_transfer: 'Bank transfer',
  other: 'Other',
}

export function SettlementsManager() {
  const { toast } = useToast()
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([])
  const [batches, setBatches] = useState<InventoryBatchRecord[]>([])
  const [settlements, setSettlements] = useState<SupplierSettlementRecord[]>([])
  const [paymentsById, setPaymentsById] = useState<Record<string, SupplierSettlementPaymentRecord[]>>({})
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [supplierId, setSupplierId] = useState('')
  const [batchId, setBatchId] = useState('')
  const [model, setModel] = useState<SettlementRecordModel>('consignment')
  const [amountOwedGhs, setAmountOwedGhs] = useState('')
  const [agreementNotes, setAgreementNotes] = useState('')
  const [savingCreate, setSavingCreate] = useState(false)

  const [payTarget, setPayTarget] = useState<SupplierSettlementRecord | null>(null)
  const [payAmountGhs, setPayAmountGhs] = useState('')
  const [payMethod, setPayMethod] = useState<SettlementPaymentMethod>('mobile_money')
  const [payReference, setPayReference] = useState('')
  const [payNotes, setPayNotes] = useState('')
  const [savingPay, setSavingPay] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [supList, batchList, settlementList] = await Promise.all([
        fetchSuppliers(),
        fetchInventoryBatches(),
        fetchSupplierSettlements(),
      ])
      setSuppliers(supList)
      setBatches(batchList)
      setSettlements(settlementList)
      if (!supplierId && supList.length > 0) {
        setSupplierId(supList[0]!.id)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load supplier settlements.')
    } finally {
      setLoading(false)
    }
  }, [supplierId])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const supplierMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers])
  const batchMap = useMemo(() => new Map(batches.map((b) => [b.id, b])), [batches])
  const availableBatches = useMemo(
    () => batches.filter((b) => !supplierId || b.supplierId === supplierId),
    [batches, supplierId],
  )

  const totals = useMemo(() => {
    let owed = 0
    let paid = 0
    let openCount = 0
    for (const s of settlements) {
      if (s.status === 'cancelled') continue
      owed += s.amountOwedPesewas
      paid += s.amountPaidPesewas
      if (s.status !== 'paid') openCount += 1
    }
    return { owed, paid, outstanding: Math.max(0, owed - paid), openCount }
  }, [settlements])

  async function togglePayments(settlementId: string) {
    if (expandedId === settlementId) {
      setExpandedId(null)
      return
    }
    setExpandedId(settlementId)
    try {
      const rows = await fetchSettlementPayments(settlementId)
      setPaymentsById((prev) => ({ ...prev, [settlementId]: rows }))
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not load payment history.', 'error')
    }
  }

  async function handleCreateSettlement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingCreate) return
    const owedPesewas = parseGhsInputToPesewas(amountOwedGhs)
    if (owedPesewas === null) {
      toast('Enter a valid amount owed in GH₵.', 'error')
      return
    }
    setSavingCreate(true)
    try {
      await createSupplierSettlement({
        supplierId,
        batchId: batchId || null,
        settlementModel: model,
        amountOwedPesewas: owedPesewas,
        agreementNotes,
      })
      toast('Created supplier settlement record')
      setCreateOpen(false)
      setAmountOwedGhs('')
      setAgreementNotes('')
      setBatchId('')
      await loadData()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not create settlement.', 'error')
    } finally {
      setSavingCreate(false)
    }
  }

  async function handleRecordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!payTarget || savingPay) return
    const amountPesewas = parseGhsInputToPesewas(payAmountGhs)
    if (amountPesewas === null) {
      toast('Enter a valid payment amount in GH₵.', 'error')
      return
    }
    const summary = computeSettlementSummary(payTarget)
    setSavingPay(true)
    try {
      await recordSupplierSettlementPayment(
        {
          settlementId: payTarget.id,
          amountPesewas,
          paymentMethod: payMethod,
          paymentReference: payReference,
          notes: payNotes,
        },
        summary.remainingPesewas,
      )
      toast(`Recorded payment of ${formatPesewasGhs(amountPesewas)}`)
      const targetId = payTarget.id
      setPayTarget(null)
      setPayAmountGhs('')
      setPayReference('')
      setPayNotes('')
      await loadData()
      const rows = await fetchSettlementPayments(targetId)
      setPaymentsById((prev) => ({ ...prev, [targetId]: rows }))
      setExpandedId(targetId)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not record payment.', 'error')
    } finally {
      setSavingPay(false)
    }
  }

  async function handleStatusChange(
    settlement: SupplierSettlementRecord,
    nextStatus: Extract<SettlementStatus, 'pending' | 'on_hold' | 'cancelled'>,
  ) {
    try {
      await updateSupplierSettlementStatus(settlement.id, nextStatus)
      toast(`Updated settlement status to ${STATUS_LABELS[nextStatus]}`)
      await loadData()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update settlement status.', 'error')
    }
  }

  return (
    <div>
      <PageHeading
        eyebrow="Retail operations"
        title="Supplier settlements"
        description="Track consignment, wholesale or custom amounts owed to suppliers and record manual payments with references. No automatic payouts or universal commission rates are applied."
        actions={
          <Button onClick={() => setCreateOpen(true)} disabled={suppliers.length === 0}>
            <Plus className="size-4" aria-hidden="true" />
            New settlement
          </Button>
        }
      />

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total owed" value={formatPesewasGhs(totals.owed)} icon={ReceiptText} />
        <StatCard label="Total paid" value={formatPesewasGhs(totals.paid)} icon={CheckCircle2} tone="green" />
        <StatCard
          label="Outstanding balance"
          value={formatPesewasGhs(totals.outstanding)}
          icon={Banknote}
          tone={totals.outstanding > 0 ? 'gold' : 'default'}
        />
        <StatCard label="Open settlements" value={totals.openCount} icon={Clock} />
      </div>

      {createOpen && (
        <form
          onSubmit={handleCreateSettlement}
          className="mt-5 rounded-xl border-2 border-line bg-surface p-4 sm:p-5"
        >
          <h2 className="font-display text-xl font-extrabold tracking-[-0.01em]">
            New supplier settlement
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Supplier" htmlFor="settlement-supplier">
              <SelectShell>
                <select
                  id="settlement-supplier"
                  value={supplierId}
                  onChange={(e) => {
                    setSupplierId(e.target.value)
                    setBatchId('')
                  }}
                  className={selectClass}
                  required
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </SelectShell>
            </Field>
            <Field label="Linked intake batch" htmlFor="settlement-batch" optional>
              <SelectShell>
                <select
                  id="settlement-batch"
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">No specific batch</option>
                  {availableBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchCode}
                    </option>
                  ))}
                </select>
              </SelectShell>
            </Field>
            <Field label="Settlement model" htmlFor="settlement-model">
              <SelectShell>
                <select
                  id="settlement-model"
                  value={model}
                  onChange={(e) => setModel(e.target.value as SettlementRecordModel)}
                  className={selectClass}
                >
                  <option value="consignment">Consignment</option>
                  <option value="wholesale">Wholesale</option>
                  <option value="custom">Custom agreement</option>
                </select>
              </SelectShell>
            </Field>
            <Field label="Amount owed (GH₵)" htmlFor="settlement-owed">
              <input
                id="settlement-owed"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={amountOwedGhs}
                onChange={(e) => setAmountOwedGhs(e.target.value)}
                placeholder="e.g. 450.00"
                className={inputClass}
                required
              />
            </Field>
            <Field label="Agreement notes" htmlFor="settlement-notes" optional className="sm:col-span-2">
              <textarea
                id="settlement-notes"
                value={agreementNotes}
                onChange={(e) => setAgreementNotes(e.target.value)}
                placeholder="Record the agreed payout terms for this supplier or batch…"
                className={textareaClass}
              />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="submit" disabled={savingCreate}>
              {savingCreate ? 'Saving…' : 'Create settlement'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {payTarget && (
        <form
          onSubmit={handleRecordPayment}
          className="mt-5 rounded-xl border-2 border-line bg-surface-raised p-4 sm:p-5"
        >
          <h2 className="font-display text-xl font-extrabold tracking-[-0.01em]">
            Record manual payment
          </h2>
          <p className="mt-1 text-sm font-semibold text-muted-foreground">
            {supplierMap.get(payTarget.supplierId)?.name ?? 'Supplier'} · Remaining balance{' '}
            {formatPesewasGhs(computeSettlementSummary(payTarget).remainingPesewas)}
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Field label="Amount paid (GH₵)" htmlFor="pay-amount">
              <input
                id="pay-amount"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                value={payAmountGhs}
                onChange={(e) => setPayAmountGhs(e.target.value)}
                className={inputClass}
                required
              />
            </Field>
            <Field label="Method" htmlFor="pay-method">
              <SelectShell>
                <select
                  id="pay-method"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as SettlementPaymentMethod)}
                  className={selectClass}
                >
                  <option value="mobile_money">Mobile Money</option>
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank transfer</option>
                  <option value="other">Other</option>
                </select>
              </SelectShell>
            </Field>
            <Field label="Payment reference" htmlFor="pay-ref">
              <input
                id="pay-ref"
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
                placeholder="e.g. MOMO-983241"
                className={inputClass}
                required
              />
            </Field>
            <Field label="Notes" htmlFor="pay-notes" optional className="sm:col-span-3">
              <input
                id="pay-notes"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Recipient name or receipt note…"
                className={inputClass}
              />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="submit" disabled={savingPay}>
              {savingPay ? 'Recording…' : 'Record payment'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setPayTarget(null)}>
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
        <p className="mt-6 text-sm font-semibold text-muted-foreground">Loading settlements…</p>
      ) : settlements.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title="No settlements recorded yet"
          description="Create a settlement whenever you owe a supplier under a consignment, wholesale or custom agreement."
          className="mt-5"
        />
      ) : (
        <ul className="mt-5 space-y-3">
          {settlements.map((settlement) => {
            const supplier = supplierMap.get(settlement.supplierId)
            const batch = settlement.batchId ? batchMap.get(settlement.batchId) : undefined
            const summary = computeSettlementSummary(settlement)
            const payments = paymentsById[settlement.id] ?? []
            const isExpanded = expandedId === settlement.id

            return (
              <li
                key={settlement.id}
                className="rounded-xl border-2 border-line/20 bg-surface p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-lg font-extrabold">
                        {supplier?.name ?? 'Supplier'}
                      </p>
                      <Pill className={cn('uppercase tracking-[0.06em]', STATUS_STYLES[settlement.status])}>
                        {STATUS_LABELS[settlement.status]}
                      </Pill>
                      <Pill className="border-line/30 bg-surface-raised capitalize">
                        {settlement.settlementModel}
                      </Pill>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-muted-foreground">
                      {batch ? `Batch ${batch.batchCode} · ` : ''}
                      Owed {formatPesewasGhs(settlement.amountOwedPesewas)} · Paid{' '}
                      {formatPesewasGhs(settlement.amountPaidPesewas)} · Remaining{' '}
                      {formatPesewasGhs(summary.remainingPesewas)}
                    </p>
                    {settlement.agreementNotes && (
                      <p className="mt-1.5 text-sm font-medium text-muted-foreground">
                        {settlement.agreementNotes}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {summary.canRecordPayment && (
                      <Button
                        size="sm"
                        onClick={() => {
                          setPayTarget(settlement)
                          setPayAmountGhs((summary.remainingPesewas / 100).toFixed(2))
                        }}
                      >
                        <Banknote className="size-3.5" aria-hidden="true" />
                        Record payment
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => void togglePayments(settlement.id)}>
                      {isExpanded ? 'Hide history' : 'Payments'}
                    </Button>
                    {settlement.status === 'pending' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleStatusChange(settlement, 'on_hold')}
                      >
                        Hold
                      </Button>
                    )}
                    {settlement.status === 'on_hold' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleStatusChange(settlement, 'pending')}
                      >
                        Resume
                      </Button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3 border-t-2 border-line/10 pt-3">
                    {payments.length === 0 ? (
                      <p className="text-xs font-semibold text-muted-foreground">
                        No manual payments recorded yet for this settlement.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {payments.map((payment) => (
                          <li
                            key={payment.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/15 bg-surface-raised px-3 py-2 text-xs"
                          >
                            <span className="font-bold">
                              {formatPesewasGhs(payment.amountPesewas)} ·{' '}
                              {METHOD_LABELS[payment.paymentMethod]} · Ref {payment.paymentReference}
                            </span>
                            <span className="font-medium text-muted-foreground">
                              {formatDateTime(payment.paidAt)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
