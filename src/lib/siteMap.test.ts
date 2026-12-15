import { describe, expect, it } from 'vitest'
import { MAP_ZONES, SITE_MAP_IMAGE, zoneOfArea, zoneSummary } from './siteMap'
import type { BoardSlot } from './siteplan'

function slot(p: Partial<BoardSlot>): BoardSlot {
  return {
    id: Math.random().toString(36), code: 'X', name: null, area: 'hall', rack: null, rack_column: null, level: null,
    row: null, number: null, has_cover: false, capacity: 1, status: 'free', qr_code: null, sort_order: 0, occupancy: 0,
    booking_id: null, plate: null, vehicle_model: null, end_at: null, booking_status: null, return_mode: null,
    fuel_type: null, open_task_count: 0, ...p,
  }
}

const zone = (id: string) => MAP_ZONES.find((z) => z.id === id)!

describe('zoneSummary', () => {
  const now = new Date('2026-12-15T10:00:00')

  it('zählt Plätze und Belegung nur aus den Bereichen der Zone', () => {
    const slots = [
      slot({ area: 'outdoor_a', booking_id: 'b1', end_at: '2026-12-20T10:00:00' }),
      slot({ area: 'outdoor_a' }),
      slot({ area: 'outdoor_b', booking_id: 'b2', end_at: '2026-12-15T18:00:00' }),
    ]
    expect(zoneSummary(zone('vorne'), slots, now)).toEqual({ total: 2, used: 1, dueToday: 0 })
    expect(zoneSummary(zone('rechts'), slots, now)).toEqual({ total: 1, used: 1, dueToday: 1 })
  })

  it('gesperrte Plätze zählen nicht zur Kapazität', () => {
    const slots = [slot({ area: 'hall', status: 'blocked' }), slot({ area: 'hall' })]
    expect(zoneSummary(zone('halle1'), slots, now).total).toBe(1)
  })

  it('Arbeitsorte mit mehreren Plätzen zählen nach Belegung', () => {
    const slots = [slot({ area: 'work', capacity: 3, occupancy: 2, booking_id: 'b1' })]
    expect(zoneSummary(zone('halle2'), slots, now)).toMatchObject({ total: 3, used: 2 })
  })
})

describe('Zonen', () => {
  it('jeder Bereich gehört zu höchstens einer Zone', () => {
    const areas = MAP_ZONES.flatMap((z) => z.areas)
    expect(new Set(areas).size).toBe(areas.length)
    expect(zoneOfArea('outdoor_b')?.id).toBe('rechts')
    expect(zoneOfArea('transit')).toBeUndefined()
  })

  it('Umrisse und Beschriftungen liegen im Bild', () => {
    for (const z of MAP_ZONES) {
      for (const [x, y] of [...z.points, z.labelAt]) {
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x).toBeLessThanOrEqual(SITE_MAP_IMAGE.width)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y).toBeLessThanOrEqual(SITE_MAP_IMAGE.height)
      }
    }
  })
})
