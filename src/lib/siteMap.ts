import type { LocationArea } from '../types/domain'
import type { BoardSlot } from './siteplan'

/**
 * Geländekarte Münchner Str. 60, Neuching.
 * Grundlage: eigenes Drohnenfoto des Geländes ohne Fahrzeuge, Münchner Straße unten.
 * Koordinaten der Zonen in Bildpixeln von public/lageplan/gelaende.jpg (2000 × 1124).
 * Neues Foto mit gleichem Ausschnitt: Datei ersetzen, sonst Punkte unten neu setzen.
 */
export const SITE_MAP_IMAGE = { src: '/lageplan/gelaende.jpg', width: 2000, height: 1124 }

/** Ansicht, die sich beim Antippen einer Zone öffnet */
export type ZoneView = 'hall' | 'outdoor' | 'work'

export interface MapZone {
  id: string
  label: string
  /** kurze Erklärung unter dem Namen */
  hint: string
  /** Umriss als Punktliste in Bildpixeln */
  points: [number, number][]
  /** Position der Beschriftung */
  labelAt: [number, number]
  view: ZoneView
  /** Bereiche aus der Datenbank, deren Plätze zu dieser Zone gehören */
  areas: LocationArea[]
  /** Hallendrittel 1–3: die Regale werden der Nummer nach auf die drei Hallen verteilt */
  hallPart?: 1 | 2 | 3
}

/**
 * Zuordnung Gelände → Bereiche.
 * Die große Halle ist in drei Hallen geteilt, von rechts nach links Halle 1, 2, 3. Die Regale werden
 * der Nummer nach gedrittelt (bei 8 Regalen: Halle 1 = R1–R3, Halle 2 = R4–R6, Halle 3 = R7–R8).
 * Annahme: vorne vor der Halle stehen die Autos mit Abdeckplane (Außen A), rechts der Kiesplatz
 * ohne Plane (Außen B). Das Wohnhaus ist keine Zone. Wer anders zuordnet, ändert nur diese Liste.
 */
export const MAP_ZONES: MapZone[] = [
  {
    id: 'halle1',
    label: 'Halle 1',
    hint: 'Regale',
    points: [[810, 220], [994, 216], [997, 382], [966, 437], [905, 440], [902, 488], [808, 488]],
    labelAt: [880, 340],
    view: 'hall',
    areas: ['hall'],
    hallPart: 1,
  },
  {
    id: 'halle2',
    label: 'Halle 2',
    hint: 'Regale',
    points: [[625, 223], [810, 220], [808, 488], [619, 488]],
    labelAt: [715, 355],
    view: 'hall',
    areas: ['hall'],
    hallPart: 2,
  },
  {
    id: 'halle3',
    label: 'Halle 3',
    hint: 'Regale',
    points: [[440, 226], [625, 223], [619, 488], [425, 488]],
    labelAt: [530, 355],
    view: 'hall',
    areas: ['hall'],
    hallPart: 3,
  },
  {
    id: 'vorne',
    label: 'Außen vorne',
    hint: 'mit Plane',
    points: [[255, 505], [905, 505], [945, 520], [945, 782], [222, 782], [240, 600]],
    labelAt: [585, 645],
    view: 'outdoor',
    areas: ['outdoor_a'],
  },
  {
    id: 'rechts',
    label: 'Außen rechts',
    hint: 'ohne Plane',
    points: [[1234, 206], [1524, 146], [1770, 745], [1716, 800], [1322, 800]],
    labelAt: [1500, 480],
    view: 'outdoor',
    areas: ['outdoor_b'],
  },
]

/** Regalnummern je Hallendrittel: aufsteigend sortiert, vorne aufgerundet (8 → 3/3/2) */
export function hallRacks(slots: BoardSlot[], part: 1 | 2 | 3): number[] {
  const racks = [...new Set(slots.filter((s) => s.area === 'hall' && s.rack != null).map((s) => s.rack!))].sort((a, b) => a - b)
  const size = Math.ceil(racks.length / 3)
  return racks.slice((part - 1) * size, part * size)
}

/** Plätze einer Zone (Hallendrittel über die Regalnummer) */
export function zoneSlots(zone: MapZone, slots: BoardSlot[]): BoardSlot[] {
  const inArea = slots.filter((s) => zone.areas.includes(s.area))
  if (!zone.hallPart) return inArea
  const racks = new Set(hallRacks(slots, zone.hallPart))
  return inArea.filter((s) => s.rack != null && racks.has(s.rack))
}

/** Regalbereich als Text, z. B. „R1–R3“ */
export function rackRange(slots: BoardSlot[], part: 1 | 2 | 3): string {
  const r = hallRacks(slots, part)
  if (r.length === 0) return 'keine Regale'
  return r.length === 1 ? `R${r[0]}` : `R${r[0]}–R${r[r.length - 1]}`
}

export interface ZoneSummary {
  total: number
  used: number
  /** Plätze mit Abholung heute (für den roten Punkt) */
  dueToday: number
}

/** Belegung einer Zone; gesperrte Plätze zählen nicht als Kapazität. */
export function zoneSummary(zone: MapZone, slots: BoardSlot[], now = new Date()): ZoneSummary {
  const inZone = zoneSlots(zone, slots).filter((s) => s.status !== 'blocked')
  const total = inZone.reduce((n, s) => n + Math.max(1, s.capacity), 0)
  const used = inZone.reduce((n, s) => n + (s.capacity > 1 ? s.occupancy : s.booking_id ? 1 : 0), 0)
  const today = now.toDateString()
  const dueToday = inZone.filter((s) => s.end_at && new Date(s.end_at).toDateString() === today).length
  return { total, used, dueToday }
}

/** Zone, zu der ein Platz gehört (für die Markierung auf der Karte) */
export function zoneOfSlot(slot: BoardSlot, slots: BoardSlot[]): MapZone | undefined {
  return MAP_ZONES.find((z) => zoneSlots(z, slots).some((s) => s.id === slot.id))
}
