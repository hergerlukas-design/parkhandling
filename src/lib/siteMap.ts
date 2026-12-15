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
}

/**
 * Zuordnung Gelände → Bereiche. Annahme: vorne vor Halle 1 stehen die Autos mit
 * Abdeckplane (Außen A), rechts der große Platz ohne Plane (Außen B), die Regale in Halle 1.
 * Wer anders zuordnet, ändert nur `areas` bzw. `view` hier.
 */
export const MAP_ZONES: MapZone[] = [
  {
    id: 'halle1',
    label: 'Halle 1',
    hint: 'Regale',
    points: [[440, 226], [994, 216], [997, 382], [966, 437], [905, 440], [902, 488], [425, 488]],
    labelAt: [700, 350],
    view: 'hall',
    areas: ['hall'],
  },
  {
    id: 'halle2',
    label: 'Halle 2',
    hint: 'Arbeitsorte',
    points: [[1004, 296], [1072, 296], [1168, 334], [1205, 690], [970, 695], [975, 385]],
    labelAt: [1088, 520],
    view: 'work',
    areas: ['work', 'buffer'],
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

export interface ZoneSummary {
  total: number
  used: number
  /** Plätze mit Abholung heute (für den roten Punkt) */
  dueToday: number
}

/** Belegung einer Zone; „unterwegs“ und gesperrte Plätze zählen nicht als Kapazität. */
export function zoneSummary(zone: MapZone, slots: BoardSlot[], now = new Date()): ZoneSummary {
  const inZone = slots.filter((s) => zone.areas.includes(s.area) && s.status !== 'blocked')
  const total = inZone.reduce((n, s) => n + Math.max(1, s.capacity), 0)
  const used = inZone.reduce((n, s) => n + (s.capacity > 1 ? s.occupancy : s.booking_id ? 1 : 0), 0)
  const today = now.toDateString()
  const dueToday = inZone.filter((s) => s.end_at && new Date(s.end_at).toDateString() === today).length
  return { total, used, dueToday }
}

/** Zone, zu der ein Platz gehört (für die Markierung auf der Karte) */
export function zoneOfArea(area: LocationArea): MapZone | undefined {
  return MAP_ZONES.find((z) => z.areas.includes(area))
}
