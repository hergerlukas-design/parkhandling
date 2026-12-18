import type { BookingStatus, FuelType, LocationArea, LocationStatus, PaymentStatus, ReturnMode } from '../types/domain'
import { supabase } from './supabase'

function db() {
  if (!supabase) throw new Error('Supabase ist nicht konfiguriert')
  return supabase
}

/** Ein Ort mit aktueller Belegung (View location_board). */
export interface BoardSlot {
  id: string
  code: string
  name: string | null
  area: LocationArea
  rack: number | null
  rack_column: number | null
  level: number | null
  row: string | null
  number: number | null
  has_cover: boolean
  capacity: number
  status: LocationStatus
  qr_code: string | null
  sort_order: number
  occupancy: number
  booking_id: string | null
  plate: string | null
  vehicle_model: string | null
  end_at: string | null
  booking_status: BookingStatus | null
  return_mode: ReturnMode | null
  fuel_type: FuelType | null
  open_task_count: number
  /** von Hand gesperrt (Longpress in „Parkplätze“); frei → status 'blocked' */
  locked: boolean
  /** optionaler Grund der Sperre (z. B. „Wasserschaden“) */
  locked_reason?: string | null
  /** alle Fahrzeuge auf Orten mit mehreren Plätzen (z. B. Übergabezone); das Board liefert sonst nur eines */
  vehicles?: BoardVehicle[]
}

/** Ein Fahrzeug auf einem Ort mit mehreren Plätzen */
export type BoardVehicle = Pick<BoardSlot, 'booking_id' | 'plate' | 'vehicle_model' | 'end_at' | 'booking_status' | 'return_mode' | 'fuel_type'>

/** Platz aus Sicht eines bestimmten Fahrzeugs (Übergabezone: angetipptes Fahrzeug statt des zuletzt geänderten) */
export function slotForVehicle(slot: BoardSlot, bookingId: string | null | undefined): BoardSlot {
  const v = bookingId ? slot.vehicles?.find((x) => x.booking_id === bookingId) : undefined
  return v ? { ...slot, ...v } : slot
}

/** Fahrzeuge eines Ortes: alle (mehrere Plätze) oder das eine */
export function vehiclesAt(slot: BoardSlot): BoardVehicle[] {
  if (slot.vehicles?.length) return slot.vehicles
  return slot.booking_id ? [slot] : []
}

/** „R1-E2 ist gesperrt (Wasserschaden).“ */
export function lockedMessage(slot: Pick<BoardSlot, 'code' | 'locked_reason'>): string {
  return `${slot.code} ist gesperrt${slot.locked_reason ? ` (${slot.locked_reason})` : ''}.`
}

/** Platz sperren (Grund optional) oder entsperren (nur Admin und Personal) */
export async function setLocationLocked(locationId: string, locked: boolean, reason?: string): Promise<void> {
  const { error } = await db().rpc('set_location_locked', {
    p_location_id: locationId,
    p_locked: locked,
    p_reason: locked ? reason?.trim() || null : null,
  })
  if (error) throw new Error(error.message)
}

export async function loadBoard(): Promise<BoardSlot[]> {
  const { data, error } = await db().from('location_board').select('*').order('sort_order')
  if (error) throw new Error(error.message)
  const slots = (data ?? []) as BoardSlot[]
  // Orte mit mehreren Fahrzeugen (Übergabezone, Puffer): alle Fahrzeuge nachladen, nach Abholung sortiert
  const multi = slots.filter((s) => s.occupancy > 1)
  if (multi.length === 0) return slots
  const { data: cars, error: carsError } = await db()
    .from('bookings')
    .select('id, plate, vehicle_model, end_at, status, return_mode, fuel_type, current_location_id')
    .in('current_location_id', multi.map((s) => s.id))
    .not('status', 'in', '(completed,cancelled)')
    .order('end_at')
  if (carsError) throw new Error(carsError.message)
  type Car = { id: string; plate: string; vehicle_model: string | null; end_at: string; status: BoardSlot['booking_status']; return_mode: BoardSlot['return_mode']; fuel_type: BoardSlot['fuel_type']; current_location_id: string }
  const byPlace = new Map<string, BoardVehicle[]>()
  for (const c of (cars ?? []) as Car[]) {
    const list = byPlace.get(c.current_location_id) ?? []
    list.push({ booking_id: c.id, plate: c.plate, vehicle_model: c.vehicle_model, end_at: c.end_at, booking_status: c.status, return_mode: c.return_mode, fuel_type: c.fuel_type })
    byPlace.set(c.current_location_id, list)
  }
  return slots.map((s) => (byPlace.has(s.id) ? { ...s, vehicles: byPlace.get(s.id) } : s))
}

/** Lageplan bei Änderungen an Stellplätzen live aktualisieren (Realtime nur auf locations). */
export function subscribeBoard(onChange: () => void): () => void {
  if (!supabase) return () => undefined
  const channel = supabase
    .channel('lageplan')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'locations' }, () => onChange())
    .subscribe()
  return () => void supabase?.removeChannel(channel)
}

export interface Suggestion {
  location_id: string
  code: string
  kind: 'fits' | 'conflict' | 'relocate' | 'buffer'
  reason: string
  moves: number
  score: number
}

export async function suggestHallLocation(bookingId: string): Promise<Suggestion[]> {
  const { data, error } = await db().rpc('suggest_hall_location', { p_booking_id: bookingId })
  if (error) throw new Error(error.message)
  return (data ?? []) as Suggestion[]
}

type ParkingType = CheckinCandidate['parking_type']

/** Hallenvorschläge kürzen: bis zu 3 passende, 3 weitere, dann Puffer */
export function rankHallSuggestions(list: Suggestion[]): Suggestion[] {
  const fits = list.filter((s) => s.kind === 'fits').slice(0, 3)
  const rest = list.filter((s) => s.kind !== 'fits' && s.kind !== 'buffer').slice(0, 3)
  const buffer = list.filter((s) => s.kind === 'buffer')
  return [...fits, ...rest, ...buffer]
}

/**
 * Außen (seit 0.70.0): zuerst den Hof voll machen, erst danach Parkplatz Nord – für Outdoor und
 * Outdoor mit Car-Cover gleich. Bis zu 4 freie Plätze, dazu ein Pufferplatz.
 */
export function outdoorSuggestions(board: BoardSlot[], _parkingType: ParkingType): Suggestion[] {
  const free = board.filter((s) => s.status === 'free' && !s.booking_id && !s.locked)
  const hof = free.filter((s) => s.area === 'outdoor_a')
  const nord = free.filter((s) => s.area === 'outdoor_b')
  const places = [...hof, ...nord].slice(0, 4)
  const buffer = free.filter((s) => s.area === 'buffer').slice(0, 1)
  return [
    ...places.map((s, i) => ({
      location_id: s.id, code: s.code, kind: 'fits' as const, moves: 0, score: i,
      reason: s.area === 'outdoor_a' ? 'Freier Platz im Hof (Hof zuerst füllen).' : 'Hof ist voll: freier Platz auf Parkplatz Nord.',
    })),
    ...buffer.map((s) => ({
      location_id: s.id, code: s.code, kind: 'buffer' as const, moves: 0, score: 9999,
      reason: 'Pufferzone: kurzfristig abstellen und später einlagern.',
    })),
  ]
}

/** Platzvorschläge für eine Buchung: Halle über Regal-Logik, Außen erster freier Platz */
export async function suggestLocations(b: { id: string; parking_type: ParkingType }): Promise<Suggestion[]> {
  if (b.parking_type === 'indoor') return rankHallSuggestions(await suggestHallLocation(b.id))
  return outdoorSuggestions(await loadBoard(), b.parking_type)
}

/** Empfohlener Platz: erster passender, sonst Puffer */
export function recommendedSuggestion(list: Suggestion[]): Suggestion | null {
  return list.find((s) => s.kind === 'fits') ?? list.find((s) => s.kind === 'buffer') ?? null
}

export interface MoveResult {
  from: string | null
  to: string | null
  status: BookingStatus
  warnings: string[]
  /** Kunde hat den Schlüssel mitgenommen: kein Schlüssel umzulegen */
  key_with_customer?: boolean
}

/**
 * Die Datenbank lehnt ab, lässt sich aber mit Bestätigung überstimmen (Hallenplatz nur mit Umparken
 * erreichbar): Nachfragen und mit force erneut aufrufen. Seit 0.78.0.
 */
export class ConfirmRequiredError extends Error {
  readonly needsConfirm = true
}

function rpcError(error: { message: string; hint?: string | null }): Error {
  return error.hint === 'confirm' ? new ConfirmRequiredError(error.message) : new Error(error.message)
}

export function needsConfirm(e: unknown): e is ConfirmRequiredError {
  return e instanceof ConfirmRequiredError
}

/** Ein-/Auschecken, Umsetzen, Übergabe (toCode = null). Regeln prüft die Datenbank. */
export async function moveVehicle(
  bookingId: string,
  toCode: string | null,
  reason?: string,
  { force = false }: { force?: boolean } = {},
): Promise<MoveResult> {
  // Schlüsselfach = Stellplatz, die App erfasst keine Schlüssel (p_key_code entfällt)
  const { data, error } = await db().rpc('move_vehicle', {
    p_booking_id: bookingId,
    p_to_code: toCode,
    p_reason: reason ?? null,
    ...(force ? { p_force: true } : {}),
  })
  if (error) throw rpcError(error)
  const result = data as MoveResult
  // Schlüssel beim Kunden: Hinweise zum Schlüsselfach entfallen (Lesefehler → Hinweis wie bisher)
  const { data: key } = await db().from('bookings').select('key_with_customer').eq('id', bookingId).maybeSingle()
  return { ...result, key_with_customer: !!(key as { key_with_customer?: boolean } | null)?.key_with_customer }
}

export interface CheckinCandidate {
  id: string
  plate: string
  vehicle_model: string | null
  customer_name: string
  external_ref: string | null
  start_at: string
  end_at: string
  parking_type: 'indoor' | 'outdoor_cover' | 'outdoor'
  status: BookingStatus
  open_task_count: number
  task_chips: { title: string | null; status: string }[]
}

/** Suchfilter für Name, Kennzeichen (auch ohne Stadtkürzel) und Buchungsnummer; null = keine Suche */
export function bookingSearchFilter(search: string): string | null {
  const text = search.trim()
  if (!text) return null
  const plate = text.toUpperCase().replace(/[^A-Z0-9ÄÖÜ]/g, '')
  const clean = text.replace(/[%,()"]/g, ' ')
  const filters = [`customer_name.ilike.%${clean}%`, `external_ref.ilike.${clean}%`]
  // Kennzeichen auch ohne Stadtkürzel finden („AB1234“ in „MAB1234“); nur Buchstaben/Ziffern
  if (plate) filters.unshift(`plate_normalized.like.%${plate}%`)
  return filters.join(',')
}

/** Buchungen, die eingecheckt werden können (gebucht/angekommen, noch ohne Stellplatz). */
export async function listCheckinCandidates(search = ''): Promise<CheckinCandidate[]> {
  let q = db()
    .from('booking_list')
    .select('id, plate, vehicle_model, customer_name, external_ref, start_at, end_at, parking_type, status, open_task_count, task_chips')
    .in('status', ['booked', 'arrived', 'in_transit'])
    .order('start_at')
    .limit(30)
  const filter = bookingSearchFilter(search)
  if (filter) q = q.or(filter)
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return (data ?? []) as CheckinCandidate[]
}

/** Geparktes Fahrzeug (für Übergeben / Umparken im Scanner) */
export interface ParkedVehicle {
  id: string
  plate: string
  customer_name: string
  external_ref: string | null
  start_at: string
  end_at: string
  status: BookingStatus
  location_code: string | null
  /** Für die Warnungen im Scanner, seit 0.53.0 */
  source?: string | null
  payment_status?: PaymentStatus | null
  price_total?: number | null
  /** Offene Zusatzleistungen (seit 0.76.0) */
  extras_open_amount?: number | string | null
}

const PARKED_COLUMNS = 'id, plate, customer_name, external_ref, start_at, end_at, status, location_code, source, payment_status, price_total, extras_open_amount'
/** Status, in denen ein Fahrzeug bei uns ist und übergeben werden kann */
const ON_SITE: BookingStatus[] = ['arrived', 'stored', 'in_service', 'ready', 'in_transit']

export async function getParkedVehicle(id: string): Promise<ParkedVehicle | null> {
  const { data, error } = await db().from('booking_list').select(PARKED_COLUMNS).eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  return data as ParkedVehicle | null
}

/** Scanner-Suche im normalen Modus: noch anzunehmende Buchungen und Fahrzeuge auf dem Gelände */
export async function listScanCandidates(search = ''): Promise<ParkedVehicle[]> {
  let q = db()
    .from('booking_list')
    .select(PARKED_COLUMNS)
    .in('status', ['booked', ...ON_SITE])
    .order('start_at')
    .limit(30)
  const filter = bookingSearchFilter(search)
  if (filter) q = q.or(filter)
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return (data ?? []) as ParkedVehicle[]
}

/** Fahrzeuge auf dem Gelände, früheste Abholung zuerst (Übergabe-Suche im Scanner) */
export async function listHandoverCandidates(search = ''): Promise<ParkedVehicle[]> {
  let q = db().from('booking_list').select(PARKED_COLUMNS).in('status', ON_SITE).order('end_at').limit(30)
  const filter = bookingSearchFilter(search)
  if (filter) q = q.or(filter)
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return (data ?? []) as ParkedVehicle[]
}

export async function getCheckinCandidate(id: string): Promise<CheckinCandidate | null> {
  const { data, error } = await db()
    .from('booking_list')
    .select('id, plate, vehicle_model, customer_name, external_ref, start_at, end_at, parking_type, status, open_task_count, task_chips')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data as CheckinCandidate | null
}

export interface ScanTarget {
  /** ticket = Kunden-QR des Rechners (code = Ticket-Code), booking_ref = Buchungsnummer PH…,
   *  booking_id = QR aus dem Fahrzeug-Detail (PF-BOOKING:<ID>, code = ID) */
  kind: 'key' | 'location' | 'ticket' | 'booking_ref' | 'booking_id' | 'unknown'
  code: string
}

/**
 * Schlüsselfächer (Issue #16): Jeder Stellplatz in Halle und Außenfläche hat genau ein Schlüsselfach,
 * Fach-Code = Stellplatz-Code (z. B. R1-E1). Die App erfasst keine Schlüssel; der Schlüssel liegt im
 * Fach des Platzes, auf dem das Fahrzeug steht. In Aufbereitung, Puffer oder unterwegs geht er mit.
 */
const KEY_SLOT_CODE = /^(R\d+-E[1-5]|[HN]\d-\d{2})$/

/** Hat dieser Platz ein Schlüsselfach (Halle, Hof H, Parkplatz Nord N)? */
export function hasKeySlot(code: string | null | undefined): code is string {
  return !!code && KEY_SLOT_CODE.test(code)
}

/** Was nach einer Bewegung mit dem Schlüssel zu tun ist (null = nichts, auch wenn der Kunde den Schlüssel hat) */
export function keyHint(from: string | null, to: string | null, keyWithCustomer = false): string | null {
  if (keyWithCustomer) return null
  const fromSlot = hasKeySlot(from) ? from : null
  const toSlot = hasKeySlot(to) ? to : null
  if (fromSlot === toSlot) return null
  if (fromSlot && toSlot) return `Schlüssel mitnehmen: Fach ${fromSlot} → Fach ${toSlot}.`
  if (toSlot) return `Schlüssel ins Fach ${toSlot} legen.`
  if (to === null) return `Schlüssel aus Fach ${fromSlot} nehmen und mit dem Fahrzeug übergeben.`
  return `Schlüssel aus Fach ${fromSlot} nehmen, er geht mit dem Fahrzeug.`
}

/** Wo Fahrzeug und Schlüssel gerade sind, für Listen und Suche */
export function whereabouts(code: string | null | undefined): string {
  if (!code) return 'nicht geparkt'
  if (KEY_SLOT_CODE.test(code)) return `Fach ${code}`
  if (code.startsWith('W-AUF')) return 'in Aufbereitung'
  if (code.startsWith('W-LAD')) return 'am Ladeplatz'
  if (code === 'W-UEB') return 'in der Übergabezone'
  if (code.startsWith('P-')) return 'im Puffer'
  if (code.startsWith('T-')) return 'unterwegs (Hol- & Bringservice)'
  return code
}

/**
 * QR-Inhalt deuten: PF-LOC:R3-E1, ein reiner Stellplatz-Code, PF-KEY:R3-E1 (Anhänger aus 0.17.0),
 * der Kunden-QR des Rechners (…/ticket.html#<32 Hex>) oder eine Buchungsnummer (PH261215-OEC-SH-002).
 */
/** Alte Außen-Codes (bis 0.70: A = Hof, B = Parkplatz Nord) auf H/N umschreiben – gedruckte Schilder bleiben gültig */
export function currentOutdoorCode(code: string): string {
  const m = /^([AB])(\d-\d{2})$/.exec(code)
  return m ? `${m[1] === 'A' ? 'H' : 'N'}${m[2]}` : code
}

export function parseScan(raw: string): ScanTarget {
  const ticket = /^(?:https?:\/\/\S*ticket\.html#)?([0-9a-f]{32})$/i.exec(raw.trim())
  if (ticket) return { kind: 'ticket', code: ticket[1].toLowerCase() }
  const bookingId = /^PF-BOOKING:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(raw.trim())
  if (bookingId) return { kind: 'booking_id', code: bookingId[1].toLowerCase() }
  const text = raw.trim().toUpperCase()
  if (/^PH\d{6}-[A-Z+]{2,3}-[A-Z]{2}-\d{3}$/.test(text)) return { kind: 'booking_ref', code: text }
  const key = /^PF-KEY:([A-Z0-9-]+)$/.exec(text)
  if (key && hasKeySlot(currentOutdoorCode(key[1]))) return { kind: 'key', code: currentOutdoorCode(key[1]) }
  const loc = /^PF-LOC:([A-Z0-9-]+)$/.exec(text)
  if (loc) return { kind: 'location', code: currentOutdoorCode(loc[1]) }
  if (/^(R\d+-E[1-5]|[ABHN]\d-\d{2}|W-[A-Z0-9]+|P-\d{2}|T-[A-Z]+)$/.test(text)) return { kind: 'location', code: currentOutdoorCode(text) }
  return { kind: 'unknown', code: raw.trim() }
}

/** Fahrzeug auf einem Stellplatz (null = Platz unbekannt) */
export async function findBookingAt(code: string): Promise<{ booking_id: string | null } | null> {
  const { data, error } = await db().from('location_board').select('booking_id').eq('code', code).maybeSingle()
  if (error) throw new Error(error.message)
  return data as { booking_id: string | null } | null
}

/** Ziele beim Auschecken/Umsetzen (Abschnitt 8) */
/**
 * Warum ein Platz als Umpark-Ziel nicht geht (null = geht). Gleiche Regeln wie move_vehicle in der
 * Datenbank, damit die Platzwahl auf der Karte sofort Bescheid gibt; die Datenbank prüft trotzdem.
 * Duplex: Einlagern nur von oben nach unten – belegt darunter ist auch das eigene Fahrzeug.
 */
export function moveTargetProblem(slot: BoardSlot, bookingId: string, slots: BoardSlot[]): string | null {
  if (slot.booking_id === bookingId) return `Das Fahrzeug steht bereits auf ${slot.code}.`
  if (slot.locked) return lockedMessage(slot)
  if (slot.area === 'transit') return '„Unterwegs“ ist kein Parkplatz.'
  if (slot.occupancy >= slot.capacity) return `${slot.code} ist belegt${slot.plate ? ` (${slot.plate})` : ''}.`
  if (slot.area === 'hall') {
    const below = slots.filter((s) => s.area === 'hall' && s.rack === slot.rack && s.rack_column === slot.rack_column
      && (s.level ?? 0) < (slot.level ?? 0) && s.booking_id)
    if (below.length) return `${slot.code} nur mit Umparken erreichbar: darunter steht ${below.map((s) => s.plate ?? s.code).join(', ')}.`
  }
  return null
}

/**
 * Hallenplatz nur über ein darunter stehendes Fahrzeug erreichbar: kein hartes Nein, sondern
 * Rückfrage („Trotzdem parken?“) – die Datenbank bucht dann mit p_force (seit 0.78.0).
 */
export function confirmableProblem(problem: string | null): boolean {
  return !!problem && (problem.includes('nur mit Umparken erreichbar') || problem.startsWith('Tausch über'))
}

/** Belegt ein anderes Fahrzeug den Platz? Dann bietet das Umparken den Tausch an. */
export function swapCandidate(slot: BoardSlot, bookingId: string): boolean {
  return !!slot.booking_id && slot.booking_id !== bookingId && slot.occupancy >= slot.capacity
}

const SWAP_AREAS: BoardSlot['area'][] = ['hall', 'outdoor_a', 'outdoor_b', 'work', 'buffer']

/**
 * Warum ein Tausch nicht geht (null = geht): Fahrzeug bookingId (steht auf from) kommt auf target,
 * das Fahrzeug von target kommt auf otherTarget (Standard: from). Gleiche Regeln wie swap_vehicles:
 * Hallenregeln nur gegenüber Fahrzeugen, die nicht am Tausch beteiligt sind.
 */
export function swapProblem(
  bookingId: string,
  from: BoardSlot | null,
  target: BoardSlot,
  otherTarget: BoardSlot | null,
  slots: BoardSlot[],
): string | null {
  const other = target.booking_id
  if (!other || other === bookingId) return null
  if (!SWAP_AREAS.includes(target.area)) return `${target.code} ist kein Parkplatz.`
  const dest = otherTarget ?? from
  if (!dest) return `Neuen Platz für ${target.plate ?? 'das andere Fahrzeug'} wählen.`
  if (dest.id === target.id) return `${target.plate ?? 'Das Fahrzeug'} steht bereits auf ${target.code}.`
  if (dest.area === 'transit') return '„Unterwegs“ ist kein Parkplatz.'
  if (dest.id !== from?.id) {
    if (dest.locked) return lockedMessage(dest)
    if (dest.occupancy >= dest.capacity) return `${dest.code} ist belegt${dest.plate ? ` (${dest.plate})` : ''}.`
  }
  if (target.locked && from) return lockedMessage(target)
  for (const place of [from, target, dest]) {
    if (!place || place.area !== 'hall') continue
    const below = slots.filter((s) => s.area === 'hall' && s.rack === place.rack && s.rack_column === place.rack_column
      && (s.level ?? 0) < (place.level ?? 0) && s.booking_id && s.booking_id !== bookingId && s.booking_id !== other)
    if (below.length) return `Tausch über ${place.code} nicht möglich: darunter steht ${below.map((s) => s.plate ?? s.code).join(', ')}.`
  }
  return null
}

export interface SwapResult extends MoveResult {
  /** das verdrängte Fahrzeug */
  other: { booking_id: string; plate: string; from: string | null; to: string | null; status: BookingStatus; key_with_customer?: boolean }
}

/**
 * Umparken mit Tausch: bookingId kommt auf den Platz von otherBookingId, das andere Fahrzeug auf
 * otherToCode (ohne Angabe: auf den frei gewordenen Platz). Beide Bewegungen speichert die Datenbank gemeinsam.
 */
export async function swapVehicles(
  bookingId: string,
  otherBookingId: string,
  otherToCode?: string | null,
  reason?: string,
  { force = false }: { force?: boolean } = {},
): Promise<SwapResult> {
  const { data, error } = await db().rpc('swap_vehicles', {
    p_booking_id: bookingId,
    p_other_booking_id: otherBookingId,
    p_other_to_code: otherToCode ?? null,
    p_reason: reason ?? null,
    ...(force ? { p_force: true } : {}),
  })
  if (error) throw rpcError(error)
  const result = data as SwapResult
  const { data: keys } = await db().from('bookings').select('id, key_with_customer').in('id', [bookingId, otherBookingId])
  const withCustomer = new Set(((keys ?? []) as { id: string; key_with_customer?: boolean }[]).filter((k) => k.key_with_customer).map((k) => k.id))
  return {
    ...result,
    key_with_customer: withCustomer.has(bookingId),
    other: { ...result.other, key_with_customer: withCustomer.has(otherBookingId) },
  }
}

export const MOVE_TARGETS: { code: string | null; label: string; reason: string }[] = [
  { code: 'W-UEB', label: 'Übergabezone', reason: 'Übergabe vorbereiten' },
  { code: 'T-VAL', label: 'Hol- & Bringservice unterwegs', reason: 'Hol- & Bringservice' },
  { code: null, label: 'Übergeben (verlässt das Gelände)', reason: 'Übergeben' },
]

/** Hallengröße aus den aktiven Hallenplätzen (Regale × Ebenen) */
export interface HallLayout {
  /** Regale mit Ebenen */
  racks: number
  levels: number
  /** Einzelplätze ohne Ebene (Bodenplätze), im Anschluss an die Duplex-Regale (Code R{n}-E1) */
  floor: number
}

/**
 * Größe der Halle aus den aktiven Plätzen. Bodenplätze sind die Regale am Ende, die nur E1 haben,
 * während andere Regale mehrere Ebenen haben. Haben alle nur eine Ebene, gelten sie als Regale.
 */
export function hallLayout(board: BoardSlot[]): HallLayout {
  const { racks, floor } = splitHall(board)
  const levels = Math.max(0, ...board.filter((s) => s.area === 'hall' && s.rack != null && racks.includes(s.rack)).map((s) => s.level ?? 0))
  return { racks: racks.length ? Math.max(...racks) : 0, levels, floor: floor.length }
}

/** Hallenplätze aufteilen: Regalnummern mit Ebenen (links) und Bodenplätze (rechts) */
export function splitHall(board: BoardSlot[]): { racks: number[]; floor: BoardSlot[] } {
  const hall = board.filter((s) => s.area === 'hall' && s.rack != null)
  const all = [...new Set(hall.map((s) => s.rack!))].sort((a, b) => a - b)
  const top = (r: number) => Math.max(...hall.filter((s) => s.rack === r).map((s) => s.level ?? 1))
  const multi = all.filter((r) => top(r) > 1)
  if (multi.length === 0) return { racks: all, floor: [] }
  const last = Math.max(...multi)
  return {
    racks: all.filter((r) => r <= last),
    floor: hall.filter((s) => s.rack! > last).sort((a, b) => a.rack! - b.rack!),
  }
}

/** Kurzname eines Einzelplatzes in der Halle: R5-E1 bei 4 Duplex → „Einzel 1“ */
export function floorLabel(slot: BoardSlot, layout: HallLayout): string {
  return `Einzel ${slot.rack! - layout.racks}`
}

export type OutdoorArea = 'outdoor_a' | 'outdoor_b'

/** Reihe „H2“ → 2 */
const rowNumber = (row: string | null) => Number(row?.slice(1) ?? 0)

/** Größe eines Außenbereichs aus den aktiven Plätzen (Reihen × Plätze je Reihe) */
export function outdoorLayout(board: BoardSlot[], area: OutdoorArea): { rows: number; places: number } {
  const inArea = board.filter((s) => s.area === area)
  return {
    rows: Math.max(0, ...inArea.map((s) => rowNumber(s.row))),
    places: Math.max(0, ...inArea.map((s) => s.number ?? 0)),
  }
}

export interface LayoutPreview {
  /** Plätze, die wegfallen (deaktiviert werden) */
  removed: BoardSlot[]
  /** davon belegt oder reserviert – solange es welche gibt, ist die Umstellung gesperrt */
  blockers: BoardSlot[]
  /** Anzahl Plätze, die neu dazukommen */
  added: number
}

function previewLayout(slots: BoardSlot[], keep: (s: BoardSlot) => boolean, total: number): LayoutPreview {
  const removed = slots.filter((s) => !keep(s))
  return {
    removed,
    blockers: removed.filter((s) => s.booking_id || s.status === 'reserved'),
    added: total - (slots.length - removed.length),
  }
}

/** Was eine Umstellung der Halle auf racks × levels bewirkt (aus Sicht der aktuell aktiven Plätze) */
export function previewHallLayout(board: BoardSlot[], racks: number, levels: number, floor = 0): LayoutPreview {
  return previewLayout(
    board.filter((s) => s.area === 'hall'),
    (s) => (s.rack! <= racks && s.level! <= levels) || (s.rack! > racks && s.rack! <= racks + floor && s.level === 1),
    racks * levels + floor,
  )
}

/** Was eine Umstellung eines Außenbereichs auf rows × places bewirkt */
export function previewOutdoorLayout(board: BoardSlot[], area: OutdoorArea, rows: number, places: number): LayoutPreview {
  return previewLayout(
    board.filter((s) => s.area === area),
    (s) => rowNumber(s.row) <= rows && s.number! <= places,
    rows * places,
  )
}

export interface LayoutResult {
  created: number
  activated: number
  deactivated: number
}

/** Admin: Halle umstellen (Regale × Ebenen plus Bodenplätze). Die Datenbank legt fehlende Plätze an und deaktiviert wegfallende. */
export async function setHallLayout(racks: number, levels: number, floor = 0): Promise<LayoutResult> {
  const { data, error } = await db().rpc('set_hall_layout', { p_racks: racks, p_levels: levels, p_floor: floor })
  if (error) throw new Error(error.message)
  return data as LayoutResult
}

/** Admin: Außenbereich umstellen (Reihen × Plätze je Reihe). */
export async function setOutdoorLayout(area: OutdoorArea, rows: number, places: number): Promise<LayoutResult> {
  const { data, error } = await db().rpc('set_outdoor_layout', { p_area: area, p_rows: rows, p_places: places })
  if (error) throw new Error(error.message)
  return data as LayoutResult
}
