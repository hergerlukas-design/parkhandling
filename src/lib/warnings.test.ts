import { describe, expect, it } from 'vitest'
import { bookingWarnings, displayPaymentStatus, handoverPaymentBlocked } from './warnings'

// 01.12.2026, 10:00 Uhr in Berlin
const now = new Date('2026-12-01T09:00:00Z')
const base = { start_at: '2026-12-01T07:00:00Z', end_at: '2026-12-08T17:00:00Z' }

describe('Warnungen bei Annahme und Übergabe', () => {
  it('bezahlt und Anreise heute: keine Warnung', () => {
    expect(bookingWarnings({ ...base, payment_status: 'paid', source: 'carhandling' }, 'intake', now)).toEqual([])
  })

  it('Zahlung offen mit Betrag', () => {
    const w = bookingWarnings({ ...base, payment_status: 'open', price_total: '49.00', source: 'manual' }, 'intake', now)
    expect(w).toHaveLength(1)
    expect(w[0].tone).toBe('danger')
    expect(w[0].text).toContain('nicht bezahlt')
    expect(w[0].text).toContain('49,00')
    expect(w[0].text).toContain('Vor der Annahme')
  })

  it('Parkos: Zahlung läuft über das Portal, keine Zahlungswarnung', () => {
    expect(bookingWarnings({ ...base, payment_status: 'open', source: 'parkos' }, 'intake', now)).toEqual([])
  })

  it('Anreise an einem anderen Tag', () => {
    const early = bookingWarnings({ ...base, start_at: '2026-12-03T07:00:00Z', payment_status: 'paid' }, 'intake', now)
    expect(early[0].text).toBe('Anreise laut Buchung ist erst am 03.12.2026, nicht heute. Bitte Buchung prüfen.')
    const late = bookingWarnings({ ...base, start_at: '2026-11-29T07:00:00Z', payment_status: 'paid' }, 'intake', now)
    expect(late[0].text).toContain('war am 29.11.2026')
  })

  it('Übergabe prüft das Abholdatum und die Zahlung', () => {
    const w = bookingWarnings({ ...base, payment_status: 'partial', source: 'manual' }, 'handover', now)
    expect(w.map((x) => x.tone)).toEqual(['danger', 'warn'])
    expect(w[0].text).toContain('Übergabe erst nach der Zahlung möglich')
    expect(w[1].text).toContain('Abholung laut Buchung ist erst am 08.12.2026')
    expect(bookingWarnings({ ...base, end_at: '2026-12-01T15:00:00Z', payment_status: 'paid' }, 'handover', now)).toEqual([])
  })

  it('sperrt die Übergabe bei offener oder teilweiser Zahlung, außer Parkos oder Admin-Freigabe', () => {
    expect(handoverPaymentBlocked({ payment_status: 'open', source: 'manual' })).toBe(true)
    expect(handoverPaymentBlocked({ payment_status: 'partial', source: 'carhandling' })).toBe(true)
    expect(handoverPaymentBlocked({ payment_status: 'refunded', source: 'manual' })).toBe(false)
    expect(handoverPaymentBlocked({ payment_status: 'paid', source: 'manual' })).toBe(false)
    expect(handoverPaymentBlocked({ payment_status: 'open', source: 'parkos' })).toBe(false)
    expect(handoverPaymentBlocked({ payment_status: 'open', source: 'manual', payment_override_reason: 'Rechnung' })).toBe(false)
    const w = bookingWarnings({ ...base, end_at: '2026-12-01T15:00:00Z', payment_status: 'open', source: 'manual', payment_override_reason: 'Rechnung' }, 'handover', now)
    expect(w).toEqual([{ tone: 'warn', text: 'Übergabe ohne Zahlung freigegeben (Admin): Rechnung' }])
  })

  it('Tag zählt in Berlin: 00:30 Uhr am 01.12. ist heute', () => {
    expect(bookingWarnings({ ...base, start_at: '2026-11-30T23:30:00Z', payment_status: 'paid' }, 'intake', now)).toEqual([])
  })

  it('offene Zusatzleistungen: nicht bezahlt, Übergabe gesperrt, auch bei Parkos', () => {
    expect(displayPaymentStatus({ payment_status: 'paid', extras_open_amount: '49.00' })).toBe('partial')
    expect(displayPaymentStatus({ payment_status: 'open', extras_open_amount: 49 })).toBe('open')
    expect(displayPaymentStatus({ payment_status: 'paid', extras_open_amount: 0 })).toBe('paid')
    expect(handoverPaymentBlocked({ payment_status: 'paid', source: 'parkos', extras_open_amount: 49 })).toBe(true)
    expect(handoverPaymentBlocked({ payment_status: 'paid', source: 'manual', extras_open_amount: '0.00' })).toBe(false)
    expect(handoverPaymentBlocked({ payment_status: 'paid', source: 'manual', extras_open_amount: 49, payment_override_reason: 'Rechnung' })).toBe(false)
    const w = bookingWarnings({ ...base, end_at: '2026-12-01T15:00:00Z', payment_status: 'paid', source: 'parkos', extras_open_amount: 49 }, 'handover', now)
    expect(w).toHaveLength(1)
    expect(w[0].text).toMatch(/^Zusatzleistungen\/Strom nicht bezahlt \(49,00/)
  })
})
