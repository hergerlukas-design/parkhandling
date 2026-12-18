import { describe, expect, it } from 'vitest'
import { paymentBreakdown, paymentDue } from './PaymentInfo'

const base = { source: 'manual', payment_status: 'paid', price_total: 122, paid_amount: null, extras_open_amount: 0, charging_kwh: null, charging_amount: null, charging_paid_at: null } as unknown as Parameters<typeof paymentBreakdown>[0]

describe('Zahlung aufgeschlüsselt', () => {
  it('Teilweise ohne Betrag + Strom offen (DEMO-0014)', () => {
    const p = paymentBreakdown({ ...base, payment_status: 'partial', extras_open_amount: '69.69', charging_kwh: '101', charging_amount: '69.69' })
    expect(p).toMatchObject({ total: 122, paid: null, bookingOpen: null, extrasOpen: 0, openTotal: 69.69 })
    expect(p.charging).toEqual({ kwh: 101, amount: 69.69, paid: false })
  })
  it('Teilweise mit Betrag: Rest der Buchung, Zusatzleistung und Strom getrennt', () => {
    const p = paymentBreakdown({ ...base, payment_status: 'partial', paid_amount: 50, extras_open_amount: '59.69', charging_kwh: '14.5', charging_amount: '10.00' })
    expect(p).toMatchObject({ paid: 50, bookingOpen: 72, extrasOpen: 49.69, openTotal: 131.69 })
  })
  it('Bezahlt, Strom bezahlt: nichts offen', () => {
    const p = paymentBreakdown({ ...base, charging_amount: '16.15', charging_kwh: '23.4', charging_paid_at: '2026-12-18T10:00:00Z' })
    expect(p).toMatchObject({ paid: 122, bookingOpen: 0, extrasOpen: 0, openTotal: 0 })
  })
  it('Parkos: Buchung läuft über das Portal', () => {
    expect(paymentBreakdown({ ...base, source: 'parkos', payment_status: 'open' }).bookingOpen).toBe(0)
  })
})

describe('eine Zahlung für alles', () => {
  it('Buchung offen + Zusatzleistungen: beides in einem Dialog', () => {
    expect(paymentDue({ ...base, id: 'x', payment_status: 'open', price_total: 240, extras_open_amount: 75.2 })).toEqual({ booking: true, extras: 75.2 })
  })
  it('Buchung bezahlt, nur Strom offen', () => {
    expect(paymentDue({ ...base, id: 'x', extras_open_amount: 16.15, charging_amount: 16.15 })).toEqual({ booking: false, extras: 16.15 })
  })
  it('Parkos: Buchung nie kassieren', () => {
    expect(paymentDue({ ...base, id: 'x', source: 'parkos', payment_status: 'open' })).toEqual({ booking: false, extras: 0 })
  })
})

describe('Tanken', () => {
  it('Tankbeleg und Strom offen: beides in der Zahlung, getrennt aufgeführt', () => {
    const b = { ...base, id: 'x', extras_open_amount: 65.3, charging_kwh: 10, charging_amount: 6.9, fuel_amount: 58.4 }
    expect(paymentBreakdown(b)).toMatchObject({ extrasOpen: 0, openTotal: 65.3, fuel: { amount: 58.4, paid: false } })
    expect(paymentDue(b)).toEqual({ booking: false, extras: 65.3 })
  })
})
