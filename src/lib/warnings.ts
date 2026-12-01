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
  start_at: string
  end_at: string
}

export interface BookingWarning {
  tone: 'danger' | 'warn'
  text: string
}

/** Quellen, bei denen der Kunde nicht bei uns bezahlt */
const PAID_ELSEWHERE = ['parkos']

const dayMonth = (iso: string) => {
  const d = berlinDate(iso)
  return `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
}

export function bookingWarnings(b: WarningBooking, mode: 'intake' | 'handover', now: Date = new Date()): BookingWarning[] {
  const out: BookingWarning[] = []
  const today = berlinDate(now)

  if (b.payment_status && b.payment_status !== 'paid' && !PAID_ELSEWHERE.includes(b.source ?? '')) {
    const amount = b.price_total != null && b.price_total !== '' ? ` (${formatMoney(Number(b.price_total))})` : ''
    const label = b.payment_status === 'partial' ? 'nur teilweise bezahlt' : b.payment_status === 'refunded' ? 'erstattet' : 'nicht bezahlt'
    out.push({
      tone: 'danger',
      text: `Zahlung offen: Buchung ist ${label}${amount}. ${mode === 'intake' ? 'Vor der Annahme klären.' : 'Vor der Übergabe kassieren.'}`,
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
