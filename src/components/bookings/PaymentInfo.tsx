import { useState } from 'react'
import { recordExtraPayment, recordPayment } from '../../lib/bookings'
import { formatDate, formatDateTime, formatMoney } from '../../lib/format'
import { formatKwh } from '../../lib/tasks'
import { displayPaymentStatus } from '../../lib/warnings'
import { MANUAL_PAYMENT_METHODS, PAYMENT_METHOD_LABEL, type Booking } from '../../types/domain'
import { Button, Dialog, ErrorList, Field, PaymentBadge, Select, TextInput } from '../ui'

type PaymentBooking = Pick<
  Booking,
  'id' | 'source' | 'status' | 'payment_status' | 'price_total' | 'payment_method' | 'paid_amount' | 'paid_at' | 'confirmation_sent_at' | 'confirmation_error' | 'extras_open_amount'
  | 'charging_kwh' | 'charging_amount' | 'charging_paid_at' | 'fuel_amount' | 'fuel_paid_at'
>

const num = (v: Amount) => (v == null || v === '' ? null : Number(v))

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
  /** Tanken laut Tankbeleg */
  fuel: { amount: number; paid: boolean } | null
  /** alles, was noch offen ist (ohne unbekannten Rest) */
  openTotal: number
}

type Amount = number | string | null | undefined

/** Was Aufstellung und Zahlungsdialog über die Buchung wissen müssen (Fahrzeug-Detail und Rückgabeprotokoll) */
export interface PayableBooking {
  id: string
  source?: string | null
  payment_status?: string | null
  price_total?: Amount
  paid_amount?: Amount
  extras_open_amount?: Amount
  charging_kwh?: Amount
  charging_amount?: Amount
  charging_paid_at?: string | null
  fuel_amount?: Amount
  fuel_paid_at?: string | null
}

/** Aufstellung der Zahlung: Buchung, Zusatzleistungen, Strom (seit 0.78.0) */
export function paymentBreakdown(b: Omit<PayableBooking, 'id'>): PaymentBreakdown {
  const total = num(b.price_total)
  const chargingAmount = num(b.charging_amount) ?? 0
  const charging = b.charging_amount != null ? { kwh: num(b.charging_kwh), amount: chargingAmount, paid: !!b.charging_paid_at } : null
  const chargingOpen = charging && !charging.paid ? chargingAmount : 0
  const fuel = b.fuel_amount != null ? { amount: num(b.fuel_amount) ?? 0, paid: !!b.fuel_paid_at } : null
  const fuelOpen = fuel && !fuel.paid ? fuel.amount : 0
  const extrasOpen = Math.max(0, Math.round(((num(b.extras_open_amount) ?? 0) - chargingOpen - fuelOpen) * 100) / 100)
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
  const openTotal = Math.round(((bookingOpen ?? 0) + extrasOpen + chargingOpen + fuelOpen) * 100) / 100
  return { total, paid, bookingOpen, extrasOpen, charging, fuel, openTotal }
}

/** „64,00 € per Karte am 20.11.2026“ */
export function paymentText(b: Pick<PaymentBooking, 'payment_method' | 'paid_amount' | 'paid_at'>): string {
  return [
    b.paid_amount != null ? formatMoney(Number(b.paid_amount)) : null,
    b.payment_method ? `per ${PAYMENT_METHOD_LABEL[b.payment_method] ?? b.payment_method}` : null,
    b.paid_at ? `am ${formatDate(b.paid_at)}` : null,
  ].filter(Boolean).join(' ')
}

/** Was der Zahlungsdialog über die Buchung wissen muss */


/** Ist an der Buchung etwas zu kassieren? (Buchung selbst, Zusatzleistungen, Strom) */
export function paymentDue(b: PayableBooking): { booking: boolean; extras: number } {
  const p = paymentBreakdown(b)
  const bookingDue = b.payment_status !== 'paid' && b.payment_status !== 'refunded' && b.source !== 'parkos'
  const extras = p.extrasOpen + (p.charging && !p.charging.paid ? p.charging.amount : 0) + (p.fuel && !p.fuel.paid ? p.fuel.amount : 0)
  return { booking: bookingDue && p.bookingOpen !== 0, extras: Math.round(extras * 100) / 100 }
}

/**
 * Dialog „Zahlung erfassen“ (Fahrzeug-Detail und Rückgabeprotokoll; auch für Aushilfen): alles, was offen ist,
 * in einem Schritt mit einer Zahlungsart – Buchung, Zusatzleistungen und Strom (zusammengefasst seit 0.78.0).
 */
/** Betrag fürs Eingabefeld: „64,00“ */
function euroInput(v: number): string {
  return v.toFixed(2).replace('.', ',')
}

/** Eingabe „1.234,50“ → 1234.5; leer → null; ungültig → undefined */
function parseEuro(text: string): number | null | undefined {
  if (text.trim() === '') return null
  const v = Number(text.trim().replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(v) ? v : undefined
}

export function PaymentDialog({ booking: b, onClose, onSaved }: {
  booking: PayableBooking
  onClose: () => void
  onSaved: () => void
}) {
  const p = paymentBreakdown(b)
  const due = paymentDue(b)
  // Teilweise bezahlt mit bekanntem Betrag: nur den Rest kassieren, gespeichert wird die Summe
  const before = b.payment_status === 'partial' ? p.paid : null
  const unknownRest = due.booking && p.bookingOpen == null
  const [method, setMethod] = useState<string>(b.source === 'carhandling' ? 'paypal' : 'cash')
  const [amount, setAmount] = useState(due.booking && p.bookingOpen != null ? euroInput(p.bookingOpen) : '')
  // Teilweise bezahlt ohne erfassten Betrag: Anzahlung eintragen, der Rest wird daraus berechnet (seit 0.78.0)
  const [prepaid, setPrepaid] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const value = parseEuro(amount)
  const prepaidValue = parseEuro(prepaid)
  const valid = value !== undefined && prepaidValue !== undefined && (value == null || value >= 0) && (prepaidValue == null || prepaidValue >= 0)
  function changePrepaid(text: string) {
    setPrepaid(text)
    const v = parseEuro(text)
    if (v != null && p.total != null) setAmount(euroInput(Math.max(0, Math.round((p.total - v) * 100) / 100)))
  }
  const total = Math.round(((due.booking && valid ? value ?? 0 : 0) + due.extras) * 100) / 100
  const chargingOpen = p.charging && !p.charging.paid ? p.charging : null
  const fuelOpen = p.fuel && !p.fuel.paid ? p.fuel : null

  async function save() {
    if (!valid) return setError('Betrag bitte als Zahl eingeben, z. B. 64,00.')
    setBusy(true)
    setError(null)
    try {
      if (due.booking) {
        // gespeichert wird, was insgesamt für die Buchung bezahlt ist (bei unbekanntem Vorbetrag: nichts erfunden)
        const prior = before ?? (unknownRest ? prepaidValue ?? null : 0)
        const paidTotal = value == null || (unknownRest && prior == null) ? null : Math.round(((prior ?? 0) + value) * 100) / 100
        await recordPayment(b.id, { method, amount: paidTotal })
      }
      if (due.extras > 0) await recordExtraPayment(b.id, method)
      onSaved()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Dialog title="Zahlung erfassen" onClose={onClose}
      footer={<>
        <Button onClick={onClose}>Abbrechen</Button>
        <Button variant="primary" disabled={busy || !valid} onClick={() => void save()}>
          {busy ? 'Speichert …' : `${formatMoney(total)} als bezahlt speichern`}
        </Button>
      </>}>
      <div className="flex flex-col gap-3">
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-xl bg-ground px-3 py-2 text-sm">
          {due.booking && (
            <>
              <dt>Buchung gesamt</dt>
              <dd className="text-right">{p.total != null ? formatMoney(p.total) : '–'}</dd>
              {before != null && (
                <>
                  <dt className="text-subtle">bereits bezahlt</dt>
                  <dd className="text-right text-subtle">− {formatMoney(before)}</dd>
                </>
              )}
              {unknownRest && (
                <>
                  <dt className="self-center text-subtle">
                    bereits bezahlt
                    <span className="block text-xs">Anzahlung nicht erfasst – bitte eintragen</span>
                  </dt>
                  <dd className="text-right">
                    <TextInput inputMode="decimal" aria-label="Bereits bezahlt in €" value={prepaid} onChange={(e) => changePrepaid(e.target.value)}
                      placeholder="0,00" className="w-28 text-right" />
                  </dd>
                </>
              )}
              <dt className="self-center font-medium">{before != null || unknownRest ? 'Restbetrag Buchung' : 'Betrag Buchung'}</dt>
              <dd className="text-right">
                <TextInput inputMode="decimal" aria-label="Betrag Buchung in €" value={amount} onChange={(e) => setAmount(e.target.value)}
                  placeholder="0,00" className="w-28 text-right" />
              </dd>
            </>
          )}
          {p.extrasOpen > 0 && (
            <>
              <dt>Zusatzleistungen</dt>
              <dd className="text-right">{formatMoney(p.extrasOpen)}</dd>
            </>
          )}
          {chargingOpen && (
            <>
              <dt>Strom{chargingOpen.kwh != null ? ` (${formatKwh(chargingOpen.kwh)})` : ''}</dt>
              <dd className="text-right">{formatMoney(chargingOpen.amount)}</dd>
            </>
          )}
          {fuelOpen && (
            <>
              <dt>Tanken (Tankbeleg)</dt>
              <dd className="text-right">{formatMoney(fuelOpen.amount)}</dd>
            </>
          )}
          <dt className="border-t border-line pt-1 font-semibold">Gesamt</dt>
          <dd className="border-t border-line pt-1 text-right font-bold">{formatMoney(total)}</dd>
        </dl>
        <Field label="Zahlungsart">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {MANUAL_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</option>)}
          </Select>
        </Field>
        <p className="text-xs text-subtle">
          Für Zahlungen, die nicht über Stripe laufen: bar, Karte vor Ort, PayPal-Link aus dem Rechner oder Überweisung.
          Danach ist alles Aufgeführte bezahlt.
        </p>
        <ErrorList errors={error ? [error] : []} />
      </div>
    </Dialog>
  )
}

export function PaymentInfo({ booking: b, onChanged }: { booking: PaymentBooking; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const details = paymentText(b)
  const p = paymentBreakdown(b)
  const due = paymentDue(b)
  // Zahlung erfassen, solange die Buchung nicht bezahlt ist (wie bisher) oder Zusatzkosten (Zusatzleistungen, Strom, Tanken) offen sind
  const canRecord = b.status !== 'cancelled' && ((b.payment_status !== 'paid' && b.payment_status !== 'refunded') || due.extras > 0)
  const bookingState = b.source === 'parkos' && b.payment_status !== 'paid'
    ? 'über Parkos'
    : p.bookingOpen === 0
      ? 'bezahlt'
      : b.payment_status === 'partial'
        ? p.paid != null ? `${formatMoney(p.paid)} bezahlt · ${formatMoney(p.bookingOpen ?? 0)} offen` : 'teilweise bezahlt, Betrag nicht erfasst'
        : 'offen'
  const showLines = p.extrasOpen > 0 || p.charging || p.fuel || b.payment_status !== 'paid'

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
            {p.fuel && (
              <>
                <dt className="text-subtle">Tanken</dt>
                <dd className={p.fuel.paid ? 'text-ok-ink' : 'font-semibold text-danger-ink'}>
                  {formatMoney(p.fuel.amount)} {p.fuel.paid ? 'bezahlt' : 'offen'}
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
        {canRecord && (
          <button type="button" onClick={() => setOpen(true)}
            className="touch-target mt-1 rounded-md border border-line-strong px-2.5 text-xs font-semibold text-accent">
            Zahlung erfassen{p.openTotal > 0 ? ` (${formatMoney(p.openTotal)})` : ''}
          </button>
        )}
        {b.source === 'carhandling' && (
          <span className={`text-xs ${b.confirmation_error ? 'text-danger' : 'text-subtle'}`}>
            Bestätigungsmail: {b.confirmation_sent_at
              ? `gesendet ${formatDateTime(b.confirmation_sent_at)}`
              : b.confirmation_error ? `Fehler (${b.confirmation_error})` : 'noch nicht gesendet'}
          </span>
        )}
      </span>

      {open && <PaymentDialog booking={b} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); onChanged() }} />}
    </>
  )
}
