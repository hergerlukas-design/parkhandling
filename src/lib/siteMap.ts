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
  hint?: string
  /** Umriss als Punktliste in Bildpixeln */
  points: [number, number][]
  /** Position der Beschriftung */
  labelAt: [number, number]
  view: ZoneView
  /** Bereiche aus der Datenbank, deren Plätze zu dieser Zone gehören */
  areas: LocationArea[]
}

/**
 * Zuordnung Gelände → Bereiche.
 * Die große Halle ist in drei Hallen geteilt, von rechts nach links Halle 1, 2, 3. Nur Halle 2 hat
 * Plätze (links Duplex mit 2 Ebenen, rechts Einzelplätze) und steht auf der Karte; Halle 1 und 3
 * sind ausgeblendet (`HIDDEN_ZONES`). Vorne vor der Halle liegt Außen vorne
 * (Bereich outdoor_a), rechts der Kiesplatz Außen rechts (outdoor_b). Das Wohnhaus ist keine Zone.
 * Wer anders zuordnet, ändert nur diese Liste.
 */
export const MAP_ZONES: MapZone[] = [
  {
    id: 'halle2',
    label: 'Halle 2',
    hint: 'Duplex + Einzel',
    points: [[625, 223], [810, 220], [808, 488], [619, 488]],
    labelAt: [715, 355],
    view: 'hall',
    areas: ['hall'],
  },
  {
    id: 'vorne',
    label: 'Außen vorne',
    points: [[255, 505], [905, 505], [945, 520], [945, 782], [222, 782], [240, 600]],
    labelAt: [585, 645],
    view: 'outdoor',
    areas: ['outdoor_a'],
  },
  {
    id: 'rechts',
    label: 'Außen rechts',
    points: [[1234, 206], [1524, 146], [1770, 745], [1716, 800], [1322, 800]],
    labelAt: [1500, 480],
    view: 'outdoor',
    areas: ['outdoor_b'],
  },
]

/** Plätze einer Zone */
/**
 * Waagrechter Bildausschnitt der Karte: links und rechts so weit abgeschnitten, dass auf dem
 * Bildschirm `marginPx` Pixel neben den antippbaren Zonen bleiben. Hängt von der angezeigten
 * Breite ab (Handy und Desktop sollen beide denselben Abstand in Pixeln haben).
 * Liefert Start und Breite in Bildkoordinaten.
 */
export function mapCrop(displayWidth: number, marginPx = 10, zones: MapZone[] = MAP_ZONES): { x: number; width: number } {
  const xs = zones.flatMap((z) => z.points.map((p) => p[0]))
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const inner = maxX - minX
  // Breite w mit Rand m je Seite: w = inner + 2m und m = marginPx * w / displayWidth
  const share = displayWidth > 2 * marginPx ? (2 * marginPx) / displayWidth : 0.1
  const width = Math.min(SITE_MAP_IMAGE.width, inner / (1 - share))
  const x = Math.min(Math.max(0, minX - (width - inner) / 2), SITE_MAP_IMAGE.width - width)
  return { x, width }
}

export function zoneSlots(zone: MapZone, slots: BoardSlot[]): BoardSlot[] {
  return slots.filter((s) => zone.areas.includes(s.area))
}

/**
 * Ausgeblendete Zonen: Halle 1 (rechts) und Halle 3 (links) haben noch keine Stellplätze.
 * Zum Einblenden in MAP_ZONES verschieben und `areas` setzen.
 */
export const HIDDEN_ZONES: MapZone[] = [
  {
    id: 'halle1',
    label: 'Halle 1',
    hint: 'noch keine Plätze',
    points: [[810, 220], [994, 216], [997, 382], [966, 437], [905, 440], [902, 488], [808, 488]],
    labelAt: [880, 340],
    view: 'hall',
    areas: [],
  },
  {
    id: 'halle3',
    label: 'Halle 3',
    hint: 'noch keine Plätze',
    points: [[440, 226], [625, 223], [619, 488], [425, 488]],
    labelAt: [530, 355],
    view: 'hall',
    areas: [],
  },
]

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
