import { formatMoney } from './format'
import { berlinDate } from './stats'
import type { PaymentStatus } from '../types/domain'

/**
 * Warnungen beim Scannen, bei Annahme und Übergabe (seit 0.53.0), wie auf der Mitarbeiterseite des Rechners:
 *  - keine bestätigte Zahlung (Parkos ausgenommen: dort zahlt der Kunde über das Portal)
 *  - Anreise- bzw. Abholdatum laut Buchung ist nicht heute
 */
export interface WarningBooking {
  source?: string | null
  payment_status?: PaymentStatus | null
  price_total?: number | string | null
  /** Admin hat die Übergabe trotz offener Zahlung freigegeben (seit 0.63.0) */
  payment_override_reason?: string | null
  /** Offene Zusatzleistungen (seit 0.76.0) */
  extras_open_amount?: number | string | null
  start_at: string
  end_at: string
}

export interface BookingWarning {
  tone: 'danger' | 'warn'
  text: string
}

/** Quellen, bei denen der Kunde nicht bei uns bezahlt */
const PAID_ELSEWHERE = ['parkos']

/** Offener Betrag der nachgebuchten Zusatzleistungen und des geladenen Stroms (seit 0.76.0 bzw. 0.78.0) */
export function extrasOpenAmount(b: { extras_open_amount?: number | string | null }): number {
  const n = Number(b.extras_open_amount ?? 0)
  return Number.isFinite(n) ? n : 0
}

/**
 * Zahlstatus für Anzeige und Übersicht (seit 0.76.0): Sind Zusatzleistungen offen, gilt eine bezahlte
 * (oder über Parkos bezahlte) Buchung nur als „Teilweise“ bezahlt, eine offene bleibt „Offen“.
 */
export function displayPaymentStatus(b: { payment_status: PaymentStatus; extras_open_amount?: number | string | null }): PaymentStatus {
  if (extrasOpenAmount(b) > 0 && (b.payment_status === 'paid' || b.payment_status === 'refunded')) return 'partial'
  return b.payment_status
}

/** Zahlung offen für die Übersicht: Buchung selbst (außer Parkos) oder Zusatzleistungen */
export function paymentOutstanding(b: { source?: string | null; payment_status?: PaymentStatus | null; extras_open_amount?: number | string | null }): boolean {
  return ((b.payment_status === 'open' || b.payment_status === 'partial') && !PAID_ELSEWHERE.includes(b.source ?? ''))
    || extrasOpenAmount(b) > 0
}

/**
 * Übergabe gesperrt (seit 0.63.0, gleiche Regel wie in der Datenbank): Zahlung offen oder teilweise,
 * nicht Parkos, keine Freigabe durch einen Admin. „Erstattet“ ist nur eine Warnung.
 * Seit 0.76.0 sperren auch offene Zusatzleistungen, auch bei Parkos.
 */
export function handoverPaymentBlocked(
  b: Pick<WarningBooking, 'source' | 'payment_status' | 'payment_override_reason' | 'extras_open_amount'>,
): boolean {
  return paymentOutstanding(b) && !b.payment_override_reason
}

const dayMonth = (iso: string) => {
  const d = berlinDate(iso)
  return `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
}

export function bookingWarnings(b: WarningBooking, mode: 'intake' | 'handover', now: Date = new Date()): BookingWarning[] {
  const out: BookingWarning[] = []
  const today = berlinDate(now)

  const extras = extrasOpenAmount(b)
  if (mode === 'handover' && b.payment_override_reason && (b.payment_status !== 'paid' || extras > 0)) {
    out.push({ tone: 'warn', text: `Übergabe ohne Zahlung freigegeben (Admin): ${b.payment_override_reason}` })
  } else if (b.payment_status && b.payment_status !== 'paid' && !PAID_ELSEWHERE.includes(b.source ?? '')) {
    const amount = b.price_total != null && b.price_total !== '' ? ` (${formatMoney(Number(b.price_total))})` : ''
    const label = b.payment_status === 'partial' ? 'nur teilweise bezahlt' : b.payment_status === 'refunded' ? 'erstattet' : 'nicht bezahlt'
    out.push({
      tone: 'danger',
      text: `Zahlung offen: Buchung ist ${label}${amount}. ${mode === 'intake' ? 'Vor der Annahme klären.' : 'Übergabe erst nach der Zahlung möglich.'}`,
    })
  }
  if (extras > 0 && !(mode === 'handover' && b.payment_override_reason)) {
    out.push({
      tone: 'danger',
      text: `Zusatzleistungen/Strom nicht bezahlt (${formatMoney(extras)}). ${mode === 'intake' ? 'Vor der Annahme klären.' : 'Übergabe erst nach der Zahlung möglich.'}`,
    })
  }

  const planned = mode === 'intake' ? b.start_at : b.end_at
  const day = berlinDate(planned)
  if (day !== today) {
    const what = mode === 'intake' ? 'Anreise' : 'Abholung'
    const when = day < today ? 'war' : 'ist erst'
    out.push({
      tone: 'warn',
      text: `${what} laut Buchung ${when} am ${dayMonth(planned)}, nicht heute. Bitte Buchung prüfen.`,
    })
  }
  return out
}
