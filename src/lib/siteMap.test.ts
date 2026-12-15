import { describe, expect, it } from 'vitest'
import { MAP_ZONES, SITE_MAP_IMAGE, hallRacks, rackRange, zoneOfSlot, zoneSummary } from './siteMap'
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
    const slots = [slot({ area: 'hall', rack: 1, status: 'blocked' }), slot({ area: 'hall', rack: 1 })]
    expect(zoneSummary(zone('halle1'), slots, now).total).toBe(1)
  })

  it('teilt die Halle der Regalnummer nach in drei Hallen', () => {
    const slots = Array.from({ length: 8 }, (_, i) => [1, 2, 3].map((e) =>
      slot({ id: `R${i + 1}-E${e}`, area: 'hall', rack: i + 1, level: e, booking_id: i === 0 ? 'b' : null }))).flat()
    expect(hallRacks(slots, 1)).toEqual([1, 2, 3])
    expect(hallRacks(slots, 2)).toEqual([4, 5, 6])
    expect(hallRacks(slots, 3)).toEqual([7, 8])
    expect(rackRange(slots, 3)).toBe('R7–R8')
    expect(zoneSummary(zone('halle1'), slots, now)).toMatchObject({ total: 9, used: 3 })
    expect(zoneSummary(zone('halle3'), slots, now)).toMatchObject({ total: 6, used: 0 })
    expect(zoneOfSlot(slots.find((s) => s.id === 'R5-E2')!, slots)?.id).toBe('halle2')
  })

  it('wenige Regale: leere Hallen statt Fehler', () => {
    const slots = [slot({ area: 'hall', rack: 1, level: 1 })]
    expect(hallRacks(slots, 1)).toEqual([1])
    expect(hallRacks(slots, 2)).toEqual([])
    expect(rackRange(slots, 3)).toBe('keine Regale')
  })
})

describe('Zonen', () => {
  it('Hallen von rechts nach links 1–3, Wohnhaus ist keine Zone', () => {
    const halls = MAP_ZONES.filter((z) => z.hallPart).sort((a, b) => b.labelAt[0] - a.labelAt[0])
    expect(halls.map((z) => z.label)).toEqual(['Halle 1', 'Halle 2', 'Halle 3'])
    expect(MAP_ZONES.some((z) => z.areas.includes('work'))).toBe(false)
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
