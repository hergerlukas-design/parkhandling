import { describe, expect, it } from 'vitest'
import { bookingListSearch } from './bookings'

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
