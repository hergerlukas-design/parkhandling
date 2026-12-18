import { useState } from 'react'
import { recordPayment } from '../../lib/bookings'
import { formatDate, formatDateTime, formatMoney } from '../../lib/format'
import { formatKwh } from '../../lib/tasks'
import { displayPaymentStatus } from '../../lib/warnings'
import { RecordExtraPaymentDialog } from './ExtraServices'
import { MANUAL_PAYMENT_METHODS, PAYMENT_METHOD_LABEL, type Booking } from '../../types/domain'
import { Button, Dialog, ErrorList, Field, PaymentBadge, Select, TextInput } from '../ui'

type PaymentBooking = Pick<
  Booking,
  'id' | 'source' | 'status' | 'payment_status' | 'price_total' | 'payment_method' | 'paid_amount' | 'paid_at' | 'confirmation_sent_at' | 'confirmation_error' | 'extras_open_amount'
  | 'charging_kwh' | 'charging_amount' | 'charging_paid_at'
>

const num = (v: number | string | null | undefined) => (v == null || v === '' ? null : Number(v))

export interface PaymentBreakdown {
  /** Buchungspreis */
  total: number | null
  /** davon bezahlt (null = unbekannt, z. B. „teilweise“ ohne Betrag) */
  paid: number | null
  /** Rest der Buchung (null = unbekannt); Parkos zahlt über das Portal → 0 */
  bookingOpen: number | null
  /** nachgebuchte Zusatzleistungen, unbezahlt */
  extrasOpen: number
  /** Strom aus erledigten Lade-Aufgaben */
  charging: { kwh: number | null; amount: number; paid: boolean } | null
  /** alles, was noch offen ist (ohne unbekannten Rest) */
  openTotal: number
}

/** Aufstellung der Zahlung: Buchung, Zusatzleistungen, Strom (seit 0.78.0) */
export function paymentBreakdown(b: Omit<PaymentBooking, 'id' | 'status' | 'confirmation_sent_at' | 'confirmation_error' | 'payment_method' | 'paid_at'>): PaymentBreakdown {
  const total = num(b.price_total)
  const chargingAmount = num(b.charging_amount) ?? 0
  const charging = b.charging_amount != null ? { kwh: num(b.charging_kwh), amount: chargingAmount, paid: !!b.charging_paid_at } : null
  const chargingOpen = charging && !charging.paid ? chargingAmount : 0
  const extrasOpen = Math.max(0, Math.round(((num(b.extras_open_amount) ?? 0) - chargingOpen) * 100) / 100)
  let paid: number | null
  let bookingOpen: number | null
  if (b.payment_status === 'paid' || b.payment_status === 'refunded' || b.source === 'parkos') {
    paid = num(b.paid_amount) ?? total
    bookingOpen = 0
  } else if (b.payment_status === 'partial') {
    paid = num(b.paid_amount)
    bookingOpen = paid != null && total != null ? Math.max(0, Math.round((total - paid) * 100) / 100) : null
  } else {
    paid = 0
    bookingOpen = total
  }
  const openTotal = Math.round(((bookingOpen ?? 0) + extrasOpen + chargingOpen) * 100) / 100
  return { total, paid, bookingOpen, extrasOpen, charging, openTotal }
}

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
  booking: { id: string; source?: string | null; price_total?: number | string | null; payment_status?: string | null; paid_amount?: number | string | null }
  onClose: () => void
  onSaved: (payment: { method: string; amount: number | null }) => void
}) {
  // Teilweise bezahlt mit bekanntem Betrag: nur den Rest kassieren, gespeichert wird die Summe
  const before = b.payment_status === 'partial' ? num(b.paid_amount) : null
  const total = num(b.price_total)
  const rest = before != null && total != null ? Math.max(0, total - before) : total
  const [method, setMethod] = useState<string>(b.source === 'carhandling' ? 'paypal' : 'cash')
  const [amount, setAmount] = useState(rest != null ? rest.toFixed(2).replace('.', ',') : '')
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
      const sum = value != null && before != null ? Math.round((before + value) * 100) / 100 : value
      await recordPayment(b.id, { method, amount: sum })
      onSaved({ method, amount: sum })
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
          Die Buchung steht danach auf „Bezahlt“. Zusatzleistungen und Strom werden extra kassiert.
        </p>
        {total != null && (
          <p className="text-sm">
            Buchung {formatMoney(total)}
            {before != null && <> · bereits bezahlt {formatMoney(before)} · <strong>offen {formatMoney(rest ?? 0)}</strong></>}
          </p>
        )}
        <Field label="Zahlungsart">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {MANUAL_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</option>)}
          </Select>
        </Field>
        <Field label={before != null ? 'Jetzt bezahlt in €' : 'Betrag in €'}>
          <TextInput inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="z. B. 64,00" />
        </Field>
        <ErrorList errors={error ? [error] : []} />
      </div>
    </Dialog>
  )
}

export function PaymentInfo({ booking: b, onChanged }: { booking: PaymentBooking; onChanged: () => void }) {
  const [open, setOpen] = useState<'booking' | 'extras' | null>(null)
  const details = paymentText(b)
  const canRecord = b.payment_status !== 'paid' && b.status !== 'cancelled'
  const p = paymentBreakdown(b)
  const extrasDue = p.extrasOpen + (p.charging && !p.charging.paid ? p.charging.amount : 0)
  const bookingState = b.source === 'parkos' && b.payment_status !== 'paid'
    ? 'über Parkos'
    : p.bookingOpen === 0
      ? 'bezahlt'
      : b.payment_status === 'partial'
        ? p.paid != null ? `${formatMoney(p.paid)} bezahlt · ${formatMoney(p.bookingOpen ?? 0)} offen` : 'teilweise bezahlt, Betrag nicht erfasst'
        : 'offen'
  const showLines = p.extrasOpen > 0 || p.charging || b.payment_status !== 'paid'

  return (
    <>
      <span className="flex flex-col items-end gap-1 text-right">
        <PaymentBadge status={displayPaymentStatus(b)} />
        {details && <span className="text-xs text-subtle">{details}</span>}
        {showLines && (
          <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-xs">
            <dt className="text-subtle">Buchung{p.total != null ? ` ${formatMoney(p.total)}` : ''}</dt>
            <dd className={p.bookingOpen === 0 ? 'text-ok-ink' : 'font-semibold text-danger-ink'}>{bookingState}</dd>
            {p.extrasOpen > 0 && (
              <>
                <dt className="text-subtle">Zusatzleistungen</dt>
                <dd className="font-semibold text-danger-ink">{formatMoney(p.extrasOpen)} offen</dd>
              </>
            )}
            {p.charging && (
              <>
                <dt className="text-subtle">Strom{p.charging.kwh != null ? ` (${formatKwh(p.charging.kwh)})` : ''}</dt>
                <dd className={p.charging.paid ? 'text-ok-ink' : 'font-semibold text-danger-ink'}>
                  {formatMoney(p.charging.amount)} {p.charging.paid ? 'bezahlt' : 'offen'}
                </dd>
              </>
            )}
            {p.openTotal > 0 && (
              <>
                <dt className="border-t border-line pt-0.5 font-semibold">Offen gesamt</dt>
                <dd className="border-t border-line pt-0.5 font-bold text-danger-ink">
                  {formatMoney(p.openTotal)}{p.bookingOpen == null ? ' + Rest Buchung' : ''}
                </dd>
              </>
            )}
          </dl>
        )}
        <span className="mt-1 flex flex-wrap justify-end gap-2">
          {canRecord && (
            <button type="button" onClick={() => setOpen('booking')}
              className="touch-target rounded-md border border-line-strong px-2.5 text-xs font-semibold text-accent">
              Buchung kassieren
            </button>
          )}
          {extrasDue > 0 && b.status !== 'cancelled' && (
            <button type="button" onClick={() => setOpen('extras')}
              className="touch-target rounded-md border border-line-strong px-2.5 text-xs font-semibold text-accent">
              {p.charging && !p.charging.paid ? (p.extrasOpen > 0 ? 'Zusatz + Strom' : 'Strom') : 'Zusatzleistungen'} kassieren ({formatMoney(extrasDue)})
            </button>
          )}
        </span>
        {b.source === 'carhandling' && (
          <span className={`text-xs ${b.confirmation_error ? 'text-danger' : 'text-subtle'}`}>
            Bestätigungsmail: {b.confirmation_sent_at
              ? `gesendet ${formatDateTime(b.confirmation_sent_at)}`
              : b.confirmation_error ? `Fehler (${b.confirmation_error})` : 'noch nicht gesendet'}
          </span>
        )}
      </span>

      {open === 'booking' && (
        <RecordPaymentDialog booking={b} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); onChanged() }} />
      )}
      {open === 'extras' && (
        <RecordExtraPaymentDialog bookingId={b.id} amount={extrasDue} onClose={() => setOpen(null)}
          onSaved={() => { setOpen(null); onChanged() }} />
      )}
    </>
  )
}
