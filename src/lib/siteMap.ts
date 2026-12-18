import type { LocationArea } from '../types/domain'
import type { BoardSlot } from './siteplan'

/**
 * Geländekarte Münchner Str. 60, Neuching.
 * Grundlage: eigenes Drohnenfoto des Geländes ohne Fahrzeuge, Münchner Straße unten.
 * Koordinaten der Zonen in Bildpixeln von public/lageplan/gelaende.jpg (1926 × 1003, Drohnenbild von oben).
 * Neues Foto mit gleichem Ausschnitt: Datei ersetzen, sonst Punkte unten neu setzen.
 */
export const SITE_MAP_IMAGE = { src: '/lageplan/gelaende.jpg', width: 1926, height: 1003 }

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
  /** nur Plätze, deren Code so beginnt (Arbeitsorte: W-LAD, W-AUF, W-UEB) */
  codePrefix?: string
}

/**
 * Zuordnung Gelände → Bereiche.
 * Die große Halle ist in drei Hallen geteilt, von rechts nach links Halle 1, 2, 3. Nur Halle 2 hat
 * Plätze (links Duplex mit 2 Ebenen, rechts Einzelplätze) und steht auf der Karte; Halle 1 und 3
 * sind ausgeblendet (`HIDDEN_ZONES`). Vorne vor der Halle liegt der Hof
 * (Bereich outdoor_a), rechts der Kiesplatz „Parkplatz Nord“ (outdoor_b). Das Wohnhaus ist keine Zone.
 * Wer anders zuordnet, ändert nur diese Liste.
 */
export const MAP_ZONES: MapZone[] = [
  {
    id: 'halle2',
    label: 'Halle 2',
    hint: 'Duplex + Einzel',
    points: [[433, 165], [694, 165], [694, 555], [433, 555]],
    labelAt: [563, 360],
    view: 'hall',
    areas: ['hall'],
  },
  {
    id: 'vorne',
    label: 'Hof',
    points: [[40, 568], [910, 568], [910, 905], [40, 905]],
    labelAt: [475, 736],
    view: 'outdoor',
    areas: ['outdoor_a'],
  },
  {
    id: 'rechts',
    label: 'Parkplatz Nord',
    points: [[1293, 102], [1740, 42], [1805, 105], [1845, 877], [1815, 915], [1342, 915]],
    labelAt: [1570, 500],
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
  return slots.filter((s) => zone.areas.includes(s.area) && (!zone.codePrefix || s.code.startsWith(zone.codePrefix)))
}

/**
 * Arbeitsorte unter der Karte (kein Umriss im Foto): Antippen öffnet wie bei Halle und Hof
 * eine eigene Platzansicht mit jedem Fahrzeug einzeln (seit 0.78.0).
 */
export const WORK_ZONES: MapZone[] = [
  { id: 'laden', label: 'Laden', points: [], labelAt: [0, 0], view: 'work', areas: ['work'], codePrefix: 'W-LAD' },
  { id: 'aufbereitung', label: 'Aufbereitung', points: [], labelAt: [0, 0], view: 'work', areas: ['work'], codePrefix: 'W-AUF' },
  { id: 'uebergabe', label: 'Übergabe', points: [], labelAt: [0, 0], view: 'work', areas: ['work'], codePrefix: 'W-UEB' },
]

/**
 * Ausgeblendete Zonen: Halle 1 (rechts) und Halle 3 (links) haben noch keine Stellplätze.
 * Zum Einblenden in MAP_ZONES verschieben und `areas` setzen.
 */
export const HIDDEN_ZONES: MapZone[] = [
  {
    id: 'halle1',
    label: 'Halle 1',
    hint: 'noch keine Plätze',
    points: [[694, 165], [955, 165], [955, 405], [918, 405], [918, 495], [832, 495], [832, 555], [694, 555]],
    labelAt: [800, 330],
    view: 'hall',
    areas: [],
  },
  {
    id: 'halle3',
    label: 'Halle 3',
    hint: 'noch keine Plätze',
    points: [[172, 165], [433, 165], [433, 555], [203, 555]],
    labelAt: [310, 360],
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
  // Orte mit mehreren Fahrzeugen (Übergabezone): jedes Fahrzeug zählt
  const dueToday = inZone
    .flatMap((s) => (s.vehicles?.length ? s.vehicles : [s]))
    .filter((v) => v.end_at && new Date(v.end_at).toDateString() === today).length
  return { total, used, dueToday }
}

/** Zone, zu der ein Platz gehört (für die Markierung auf der Karte) */
export function zoneOfSlot(slot: BoardSlot, slots: BoardSlot[]): MapZone | undefined {
  return [...MAP_ZONES, ...WORK_ZONES].find((z) => zoneSlots(z, slots).some((s) => s.id === slot.id))
}
