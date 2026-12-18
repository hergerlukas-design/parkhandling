import { describe, expect, it } from 'vitest'
import { berlinDate, computeStats, isoWeek, statsRange, type StatsBooking } from './stats'

let n = 0
function b(patch: Partial<StatsBooking>): StatsBooking {
  n += 1
  return {
    id: `b${n}`,
    source: 'carhandling',
    start_at: '2026-12-02T08:00:00Z',
    end_at: '2026-12-05T08:00:00Z',
    status: 'booked',
    payment_status: 'paid',
    price_total: 49,
    portal_payout: null,
    tariff_code: 'economy',
    return_mode: 'shuttle',
    charging: false,
    ...patch,
  }
}

describe('Zeiträume', () => {
  it('Woche ab Montag, Monat bis zum letzten Tag', () => {
    expect(statsRange('woche', 0, '2026-12-03')).toEqual({ from: '2026-11-30', to: '2026-12-06' })
    expect(statsRange('woche', -1, '2026-12-03')).toEqual({ from: '2026-11-23', to: '2026-11-29' })
    expect(statsRange('monat', 0, '2026-12-03')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(statsRange('monat', -10, '2026-12-03')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  })

  it('Kalenderwoche nach ISO', () => {
    expect(isoWeek('2026-12-03')).toBe(49)
    expect(isoWeek('2027-01-01')).toBe(53)
  })

  it('Kalendertag in Berlin, auch kurz vor Mitternacht UTC', () => {
    expect(berlinDate('2026-11-30T23:30:00Z')).toBe('2026-12-01')
  })
})

describe('Kennzahlen wie im Rechner, über alle Kanäle', () => {
  it('zählt Anreisen, Abholungen, Umsatz und offene Zahlungen', () => {
    const s = computeStats(
      [
        b({ price_total: 49 }),
        b({ price_total: 79, tariff_code: 'business', return_mode: 'self' }),
        b({ payment_status: 'open', price_total: 59, tariff_code: 'space', source: 'manual' }),
        b({ status: 'cancelled', price_total: 999 }),
      ],
      '2026-12-01',
      '2026-12-31',
    )
    expect(s.arrivals).toBe(3)
    expect(s.arrivalsUnpaid).toBe(1)
    expect(s.pickups).toBe(3)
    expect(s.revenue).toBe(128)
    expect(s.avgPrice).toBe(64)
    expect(s.openAmount).toBe(59)
  })

  it('Parkos zählt mit der Auszahlung laut Portal', () => {
    const s = computeStats([b({ source: 'parkos', price_total: 100, portal_payout: 80, tariff_code: null })], '2026-12-01', '2026-12-31')
    expect(s.revenue).toBe(80)
    expect(s.bySource).toEqual([{ key: 'parkos', label: 'Parkos', arrivals: 1, revenue: 80 }])
    expect(s.byTariff[0].label).toBe('Ohne Angabe')
  })

  it('Parkos-Buchung über den Rechner zählt im Kanal Parkos, mit Auszahlung', () => {
    const s = computeStats([b({ source: 'carhandling', portal_ref: 'D8543GB', price_total: 100, portal_payout: 80 })], '2026-12-01', '2026-12-31')
    expect(s.revenue).toBe(80)
    expect(s.bySource).toEqual([{ key: 'parkos', label: 'Parkos', arrivals: 1, revenue: 80 }])
  })

  it('Belegung: An- und Abreisetag zählen voll, Spitze und Parktage', () => {
    const s = computeStats(
      [
        b({ start_at: '2026-12-01T06:00:00Z', end_at: '2026-12-03T18:00:00Z' }),
        b({ start_at: '2026-12-03T06:00:00Z', end_at: '2026-12-04T18:00:00Z' }),
      ],
      '2026-11-30',
      '2026-12-06',
    )
    expect(s.days.map((d) => d.onSite)).toEqual([0, 1, 1, 2, 1, 0, 0])
    expect(s.peak).toBe(2)
    expect(s.peakDay).toBe('2026-12-03')
    expect(s.parkingDays).toBe(5)
  })

  it('Buchung über den Monatswechsel: Anreise im Vormonat zählt nicht als Anreise, aber zur Belegung', () => {
    const s = computeStats([b({ start_at: '2026-11-28T08:00:00Z', end_at: '2026-12-02T08:00:00Z' })], '2026-12-01', '2026-12-31')
    expect(s.arrivals).toBe(0)
    expect(s.revenue).toBe(0)
    expect(s.pickups).toBe(1)
    expect(s.parkingDays).toBe(2)
  })

  it('gruppiert nach Tarif und Service in fester Reihenfolge', () => {
    const s = computeStats(
      [b({ tariff_code: 'premium', return_mode: 'pickup_delivery' }), b({}), b({ charging: true })],
      '2026-12-01',
      '2026-12-31',
    )
    expect(s.byTariff.map((r) => [r.label, r.arrivals])).toEqual([['Economy', 2], ['Premium', 1]])
    expect(s.byService.map((r) => r.label)).toEqual(['Shuttle', 'Hol-/Bring-Service'])
    expect(s.charging).toBe(1)
  })
})

describe('Zusatzleistungen', () => {
  it('bezahlte zählen zum Umsatz, offene zu den offenen Zahlungen', () => {
    const s = computeStats(
      [
        b({ price_total: 49, extras_paid: 30 }),
        b({ price_total: 60, extras_open: 20, source: 'manual' }),
        b({ source: 'parkos', portal_payout: 40, price_total: 55, payment_status: 'open', extras_paid: 10 }),
      ],
      '2026-12-01',
      '2026-12-31',
    )
    expect(s.revenue).toBe(49 + 30 + 60 + 10)
    expect(s.extrasRevenue).toBe(40)
    expect(s.openAmount).toBe(20 + 40)
    expect(s.arrivalsUnpaid).toBe(2)
    expect(s.avgPrice).toBe(79)
    expect(s.bySource.find((r) => r.key === 'manual')?.revenue).toBe(60)
  })
})
