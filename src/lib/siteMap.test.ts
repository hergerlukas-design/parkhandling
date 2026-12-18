import { describe, expect, it } from 'vitest'
import { HIDDEN_ZONES, MAP_ZONES, WORK_ZONES, mapCrop, SITE_MAP_IMAGE, zoneOfSlot, zoneSummary, type MapZone } from './siteMap'
import type { BoardSlot } from './siteplan'

function slot(p: Partial<BoardSlot>): BoardSlot {
  return {
    id: Math.random().toString(36), code: 'X', name: null, area: 'hall', rack: null, rack_column: null, level: null,
    row: null, number: null, has_cover: false, capacity: 1, status: 'free', qr_code: null, sort_order: 0, occupancy: 0,
    booking_id: null, plate: null, vehicle_model: null, end_at: null, booking_status: null, return_mode: null,
    fuel_type: null, open_task_count: 0, locked: false, ...p,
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
    expect(zoneSummary(zone('halle2'), slots, now).total).toBe(1)
  })

  it('alle Hallenplätze gehören zu Halle 2', () => {
    const slots = [slot({ area: 'hall', rack: 1, level: 1, booking_id: 'b' }), slot({ area: 'hall', rack: 5, level: 1 })]
    expect(zoneSummary(zone('halle2'), slots, now)).toMatchObject({ total: 2, used: 1 })
    expect(zoneOfSlot(slots[1], slots)?.id).toBe('halle2')
  })
})

describe('Zonen', () => {
  it('auf der Karte nur Halle 2; Halle 1 und 3 ausgeblendet, von rechts nach links 1–3', () => {
    expect(MAP_ZONES.filter((z) => z.view === 'hall').map((z) => z.label)).toEqual(['Halle 2'])
    const halls = [...MAP_ZONES, ...HIDDEN_ZONES].filter((z) => z.view === 'hall').sort((a, b) => b.labelAt[0] - a.labelAt[0])
    expect(halls.map((z) => z.label)).toEqual(['Halle 1', 'Halle 2', 'Halle 3'])
    expect(MAP_ZONES.some((z) => z.areas.includes('work'))).toBe(false)
  })

  it('Umrisse und Beschriftungen liegen im Bild', () => {
    for (const z of [...MAP_ZONES, ...HIDDEN_ZONES]) {
      for (const [x, y] of [...z.points, z.labelAt]) {
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x).toBeLessThanOrEqual(SITE_MAP_IMAGE.width)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y).toBeLessThanOrEqual(SITE_MAP_IMAGE.height)
      }
    }
  })
})

describe('Kartenausschnitt', () => {
  const narrow = [{ points: [[600, 100], [1200, 100], [1200, 500]] }] as unknown as MapZone[]

  it('lässt links und rechts 10 Bildschirm-Pixel neben den Zonen', () => {
    for (const shown of [358, 520, 1316]) {
      const { x, width } = mapCrop(shown, 10, narrow)
      const scale = shown / width
      expect((600 - x) * scale).toBeCloseTo(10, 5)
      expect((x + width - 1200) * scale).toBeCloseTo(10, 5)
    }
  })

  it('bleibt im Bild, wenn neben den Zonen weniger als 10 px übrig sind', () => {
    for (const shown of [358, 520, 1316]) {
      const { x, width } = mapCrop(shown)
      const xs = MAP_ZONES.flatMap((z) => z.points.map((p) => p[0]))
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x + width).toBeLessThanOrEqual(SITE_MAP_IMAGE.width + 1e-9)
      expect(x).toBeLessThanOrEqual(Math.min(...xs))
      expect(x + width).toBeGreaterThanOrEqual(Math.max(...xs))
    }
  })
})

describe('Arbeitsorte als eigene Zonen', () => {
  const now = new Date('2026-12-18T10:00:00')
  const ueb = { id: 'u', code: 'W-UEB', area: 'work', capacity: 6, occupancy: 3, status: 'occupied', booking_id: 'b1', end_at: '2026-12-18T13:00:00',
    vehicles: [
      { booking_id: 'b1', plate: 'A', end_at: '2026-12-18T13:00:00' },
      { booking_id: 'b2', plate: 'B', end_at: '2026-12-18T15:00:00' },
      { booking_id: 'b3', plate: 'C', end_at: '2026-12-26T15:00:00' },
    ] } as unknown as BoardSlot
  const lad = { id: 'l', code: 'W-LAD1', area: 'work', capacity: 1, occupancy: 0, status: 'free', booking_id: null, end_at: null } as unknown as BoardSlot
  const work = (id: string) => WORK_ZONES.find((z) => z.id === id)!

  it('trennt Laden, Aufbereitung und Übergabe nach Platzcode', () => {
    expect(zoneSummary(work('uebergabe'), [ueb, lad], now)).toEqual({ total: 6, used: 3, dueToday: 2 })
    expect(zoneSummary(work('laden'), [ueb, lad], now)).toEqual({ total: 1, used: 0, dueToday: 0 })
    expect(zoneOfSlot(ueb, [ueb, lad])?.id).toBe('uebergabe')
  })
})
