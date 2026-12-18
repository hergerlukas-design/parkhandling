import { describe, expect, it } from 'vitest'
import { applyPeriod, bookingListSearch } from './bookings'

describe('Suche in der Buchungsliste', () => {
  it('findet Kennzeichen auch über Teilstücke (nur Zahlen, Mitte)', () => {
    const f = bookingListSearch('5384')
    expect(f && 'or' in f && f.or).toContain('plate_normalized.like.%5384%')
    expect(bookingListSearch('mp 53') && (bookingListSearch('mp 53') as { or: string }).or).toContain('plate_normalized.like.%MP53%')
  })
  it('Buchungsnummer ebenfalls als Teilstück', () => {
    expect((bookingListSearch('0047') as { or: string }).or).toContain('external_ref.ilike.%0047%')
  })
  it('ohne Text kein Filter, Sonderzeichen nur im Namen', () => {
    expect(bookingListSearch('  ')).toBeNull()
    expect(bookingListSearch('ü')).toEqual({ or: expect.stringContaining('customer_name.ilike.%ü%') })
    expect(bookingListSearch('-')).toEqual({ name: '%-%' })
  })
})

/** Zeichnet die PostgREST-Aufrufe auf */
function recorder() {
  const calls: string[] = []
  const q: Record<string, (...a: unknown[]) => unknown> = {}
  for (const m of ['gte', 'lt', 'eq', 'not']) q[m] = (...a: unknown[]) => (calls.push(`${m}(${a.join(',')})`), q)
  return { q, calls }
}

describe('Zeitraum aus den Kacheln der Übersicht', () => {
  const range = { from: '2026-12-17T23:00:00Z', to: '2026-12-18T23:00:00Z' }
  it('Ankünfte: offen = noch nicht angekommen, erledigt = schon da (nach Ankunft)', () => {
    const open = recorder()
    applyPeriod(open.q, { kind: 'arrival', ...range, done: false })
    expect(open.calls).toEqual([`gte(start_at,${range.from})`, `lt(start_at,${range.to})`, 'eq(status,booked)'])
    const done = recorder()
    applyPeriod(done.q, { kind: 'arrival', ...range, done: true })
    expect(done.calls).toContain('not(status,in,(booked,cancelled))')
  })
  it('Abholungen: schon übergebene getrennt, damit sie unten stehen', () => {
    const open = recorder()
    applyPeriod(open.q, { kind: 'pickup', ...range, done: false })
    expect(open.calls).toEqual([`gte(end_at,${range.from})`, `lt(end_at,${range.to})`, 'not(status,in,(completed,cancelled))'])
    const done = recorder()
    applyPeriod(done.q, { kind: 'pickup', ...range, done: true })
    expect(done.calls).toContain('eq(status,completed)')
  })
})
