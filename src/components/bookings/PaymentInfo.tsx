import { useState } from 'react'
import { recordPayment } from '../../lib/bookings'
import { formatDate, formatDateTime, formatMoney } from '../../lib/format'
import { displayPaymentStatus, extrasOpenAmount } from '../../lib/warnings'
import { MANUAL_PAYMENT_METHODS, PAYMENT_METHOD_LABEL, type Booking } from '../../types/domain'
import { Button, Dialog, ErrorList, Field, PaymentBadge, Select, TextInput } from '../ui'

type PaymentBooking = Pick<
  Booking,
  'id' | 'source' | 'status' | 'payment_status' | 'price_total' | 'payment_method' | 'paid_amount' | 'paid_at' | 'confirmation_sent_at' | 'confirmation_error' | 'extras_open_amount'
>

/** „64,00 € per Karte am 20.11.2026“ */
export function paymentText(b: Pick<PaymentBooking, 'payment_method' | 'paid_amount' | 'paid_at'>): string {
  return [
    b.paid_amount != null ? formatMoney(Number(b.paid_amount)) : null,
    b.payment_method ? `per ${PAYMENT_METHOD_LABEL[b.payment_method] ?? b.payment_method}` : null,
    b.paid_at ? `am ${formatDate(b.paid_at)}` : null,
  ].filter(Boolean).join(' ')
}

/**
 * Zahlung an der Buchung (seit 0.54.0): Status, Zahlungsart, Betrag, Datum, bei Rechner-Buchungen der Stand der
 * Bestätigungsmail. Offene Zahlungen lassen sich von Hand erfassen (PayPal-Ausweichweg, bar, Karte vor Ort).
 */
/** Dialog „Zahlung erfassen“ (Fahrzeug-Detail und Rückgabeprotokoll; auch für Aushilfen, seit 0.63.0) */
export function RecordPaymentDialog({ booking: b, onClose, onSaved }: {
  booking: { id: string; source?: string | null; price_total?: number | string | null }
  onClose: () => void
  onSaved: (payment: { method: string; amount: number | null }) => void
}) {
  const [method, setMethod] = useState<string>(b.source === 'carhandling' ? 'paypal' : 'cash')
  const [amount, setAmount] = useState(b.price_total != null ? String(b.price_total).replace('.', ',') : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    const value = amount.trim() === '' ? null : Number(amount.replace(/\./g, '').replace(',', '.'))
    if (value !== null && (!Number.isFinite(value) || value < 0)) {
      setError('Betrag bitte als Zahl eingeben, z. B. 64,00.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await recordPayment(b.id, { method, amount: value })
      onSaved({ method, amount: value })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Dialog title="Zahlung erfassen" onClose={onClose}
      footer={<>
        <Button onClick={onClose}>Abbrechen</Button>
        <Button variant="primary" disabled={busy} onClick={() => void save()}>Als bezahlt speichern</Button>
      </>}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-subtle">
          Für Zahlungen, die nicht über Stripe laufen, z. B. PayPal-Link aus dem Rechner, bar oder Karte vor Ort.
          Die Buchung steht danach auf „Bezahlt“.
        </p>
        <Field label="Zahlungsart">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {MANUAL_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</option>)}
          </Select>
        </Field>
        <Field label="Betrag in €">
          <TextInput inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="z. B. 64,00" />
        </Field>
        <ErrorList errors={error ? [error] : []} />
      </div>
    </Dialog>
  )
}

export function PaymentInfo({ booking: b, onChanged }: { booking: PaymentBooking; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const details = paymentText(b)
  const canRecord = b.payment_status !== 'paid' && b.status !== 'cancelled'
  const extras = extrasOpenAmount(b)

  return (
    <>
      <span className="flex flex-col items-end gap-1 text-right">
        <span className="flex flex-wrap items-center justify-end gap-2">
          <PaymentBadge status={displayPaymentStatus(b)} />
          {canRecord && (
            <button type="button" onClick={() => setOpen(true)}
              className="touch-target rounded-md border border-line-strong px-2.5 text-xs font-semibold text-accent">
              Zahlung erfassen
            </button>
          )}
        </span>
        {details && <span className="text-xs text-subtle">{details}</span>}
        {extras > 0 && <span className="text-xs font-semibold text-danger-ink">Zusatzleistungen/Strom offen: {formatMoney(extras)}</span>}
        {b.source === 'carhandling' && (
          <span className={`text-xs ${b.confirmation_error ? 'text-danger' : 'text-subtle'}`}>
            Bestätigungsmail: {b.confirmation_sent_at
              ? `gesendet ${formatDateTime(b.confirmation_sent_at)}`
              : b.confirmation_error ? `Fehler (${b.confirmation_error})` : 'noch nicht gesendet'}
          </span>
        )}
      </span>

      {open && (
        <RecordPaymentDialog booking={b} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); onChanged() }} />
      )}
    </>
  )
}
