import type { BookingInput } from '../booking-adapters'
import type { Booking, BookingService, BookingStatus, PaymentStatus, Service, Task } from '../types/domain'
import { supabase } from './supabase'

function db() {
  if (!supabase) throw new Error('Supabase ist nicht konfiguriert')
  return supabase
}

export interface UpsertResult {
  id: string
  action: 'created' | 'updated' | 'unchanged'
  unknown_services: string[]
}

/** Einziger Schreibweg für Buchungen aus Adaptern (idempotent über source + external_ref). */
export async function upsertBooking(input: BookingInput, source: string): Promise<UpsertResult> {
  const { data, error } = await db().rpc('upsert_booking', { p_booking: input, p_source: source })
  if (error) throw new Error(error.message)
  return data as UpsertResult
}

/**
 * Buchungsnummer für Telefonbuchungen bei CarHandling abholen (Edge Function booking-ref).
 * Ohne Ergebnis, wenn CarHandling nicht erreichbar ist – dann im nächsten Durchlauf ({ pending }).
 * Gibt die Anzahl neu vergebener Nummern zurück.
 */
export async function requestBookingRefs(target: { bookingId: string } | { pending: true }): Promise<number> {
  const body = 'bookingId' in target ? { booking_id: target.bookingId } : { pending: true }
  const { data, error } = await db().functions.invoke<{ results?: { booking_ref?: string }[] }>('booking-ref', { body })
  if (error) return 0
  return (data?.results ?? []).filter((r) => r.booking_ref).length
}

let pendingRefsRequested = false

/** Fehlende Nummern einmal je Sitzung nachholen (z. B. CarHandling war beim Speichern nicht erreichbar). */
export async function requestPendingBookingRefsOnce(): Promise<number> {
  if (pendingRefsRequested) return 0
  pendingRefsRequested = true
  return requestBookingRefs({ pending: true }).catch(() => 0)
}

/** Filter-Chips der Fahrzeugliste (wie im Klick-Prototyp) */
export type ListChip =
  | 'all'
  | 'overdue'
  | 'hall'
  | 'outdoor'
  | 'pickup_today'
  | 'open_services'
  | 'charge_fuel'
  | 'shuttle'
  | 'expected'
  | 'cancelled'

export const LIST_CHIPS: [ListChip, string][] = [
  ['all', 'Alle'],
  ['overdue', 'Rückgabe offen'],
  ['hall', 'Halle'],
  ['outdoor', 'Außen'],
  ['pickup_today', 'Heute raus'],
  ['open_services', 'Offene Leistungen'],
  ['charge_fuel', 'Laden/Tanken'],
  ['shuttle', 'Shuttle'],
  ['expected', 'Gebucht'],
  ['cancelled', 'Storniert'],
]

export interface BookingFilter {
  search?: string
  chip?: ListChip
  status?: BookingStatus | ''
  paymentStatus?: PaymentStatus | ''
  /**
   * Abschnitte der Liste „Alle“:
   * overdue = Fahrzeug ist da, Abholung laut Buchung vorbei, aber noch nicht übergeben
   *           (kein Rückgabe-Protokoll, Status nicht „Abgeschlossen“), sortiert nach Abholung;
   * on_site = Fahrzeug ist da, Abholung steht noch bevor, sortiert nach Abholung;
   * expected = nur „Gebucht“ (noch nicht angekommen), sortiert nach Ankunft.
   */
  arrival?: ArrivalGroup
  /**
   * Zeitraum aus den Kacheln der Übersicht (ersetzt den Chip): Ankünfte (start_at) oder Abholungen
   * (end_at) in [from, to). done=false: noch zu erledigen (nicht angekommen bzw. nicht übergeben),
   * done=true: schon erledigt – damit Erledigtes unten in einem eigenen Abschnitt steht (seit 0.78.0).
   */
  period?: BookingPeriod
}

export interface BookingPeriod {
  kind: 'arrival' | 'pickup'
  from: string
  to: string
  done: boolean
}

/** Zeitraum-Filter der Übersichtskacheln (Ankünfte/Abholungen), getrennt nach offen und erledigt. */
export function applyPeriod(q: Query, p: BookingPeriod): Query {
  if (p.kind === 'arrival') {
    q = q.gte('start_at', p.from).lt('start_at', p.to)
    return p.done ? q.not('status', 'in', '(booked,cancelled)') : q.eq('status', 'booked')
  }
  q = q.gte('end_at', p.from).lt('end_at', p.to)
  return p.done ? q.eq('status', 'completed') : q.not('status', 'in', '(completed,cancelled)')
}

export type ArrivalGroup = 'overdue' | 'on_site' | 'expected'

/** Abholung laut Buchung vorbei, Fahrzeug aber noch nicht übergeben → braucht Aufmerksamkeit. */
export function isOverdue(b: Pick<Booking, 'status' | 'end_at'>, now: number = Date.now()): boolean {
  return ON_SITE_STATUSES.includes(b.status) && Date.parse(b.end_at) < now
}

/** Status, in denen das Fahrzeug auf dem Gelände (bzw. in unserer Obhut) ist */
export const ON_SITE_STATUSES: BookingStatus[] = ['arrived', 'stored', 'in_service', 'ready', 'in_transit']

/** Keyset-Cursor: `at` ist end_at (Abholung) bzw. bei arrival=expected start_at (Ankunft). */
export interface BookingCursor {
  at: string
  id: string
}

export interface TaskChip {
  title: string | null
  status: Task['status']
  type: Task['type']
  is_default: boolean
}

export type BookingListItem = Booking & {
  location_code: string | null
  location_area: string | null
  location_level: number | null
  open_task_count: number
  open_charge_fuel_count: number
  task_chips: TaskChip[]
}

const PAGE_SIZE = 50

/** Beginn eines Tages in Europe/Berlin (offset Tage ab heute) als ISO. */
export function berlinDayStart(offsetDays: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + offsetDays * 86400000))
  const probe = new Date(`${parts}T12:00:00Z`)
  const berlinNoon = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(probe)
  const offsetHours = Number(berlinNoon) - 12
  return new Date(Date.parse(`${parts}T00:00:00Z`) - offsetHours * 3600000).toISOString()
}

// PostgREST-Builder generisch halten, damit Liste und Zähler dieselben Filter nutzen
type Query = any

function applyChip(q: Query, chip: ListChip): Query {
  if (chip === 'cancelled') return q.eq('status', 'cancelled')
  // Gebucht = noch nicht angekommen; Rückgabe offen = da, Abholung vorbei, nicht übergeben
  if (chip === 'expected') return q.eq('status', 'booked')
  if (chip === 'overdue') return q.in('status', ON_SITE_STATUSES).lt('end_at', new Date().toISOString())
  q = q.not('status', 'in', '(completed,cancelled)')
  // Außer „Alle“ zeigen alle Filter nur Fahrzeuge vor Ort; noch nicht angekommene Buchungen
  // (und ihre Reservierung) erscheinen erst nach der Ankunft, vorher nur im Fahrzeug-Detail
  // Shuttle: auch noch nicht angekommene Buchungen (Hinfahrt zum Terminal steht dann noch an)
  if (chip === 'shuttle') return q.in('return_mode', ['shuttle', 'pickup_delivery'])
  if (chip !== 'all') q = q.neq('status', 'booked')
  switch (chip) {
    case 'hall':
      return q.eq('parking_type', 'indoor')
    case 'outdoor':
      return q.in('parking_type', ['outdoor', 'outdoor_cover'])
    case 'pickup_today':
      return q.lt('end_at', berlinDayStart(1))
    case 'open_services':
      return q.gt('open_task_count', 0)
    case 'charge_fuel':
      return q.gt('open_charge_fuel_count', 0)
    default:
      return q
  }
}

/**
 * Suchfilter der Buchungsliste. Kennzeichen als Teilstück, egal wo: „5384“ findet „M-MP 5384“,
 * „MP5“ ebenso (seit 0.78.0; vorher nur vom Anfang her). null = nur Name durchsuchen.
 */
export function bookingListSearch(search: string): { or: string } | { name: string } | null {
  const text = search.trim()
  if (!text) return null
  const plate = text.toUpperCase().replace(/[^A-Z0-9ÄÖÜ]/g, '')
  const safe = text.replace(/[%,()"]/g, ' ')
  return plate
    ? { or: `plate_normalized.like.%${plate}%,customer_name.ilike.%${safe}%,company.ilike.%${safe}%,external_ref.ilike.%${safe}%,portal_ref.ilike.%${safe}%` }
    : { name: `%${safe}%` }
}

function applySearch(q: Query, search?: string): Query {
  const f = bookingListSearch(search ?? '')
  if (!f) return q
  return 'or' in f ? q.or(f.or) : q.ilike('customer_name', f.name)
}

/**
 * Keyset-Paginierung nach (end_at, id) bzw. (start_at, id) – kein OFFSET, damit die Liste
 * auch bei vielen Buchungen schnell bleibt.
 */
export async function listBookings(
  filter: BookingFilter,
  cursor?: BookingCursor | null,
): Promise<{ items: BookingListItem[]; next: BookingCursor | null }> {
  const key = filter.arrival === 'expected' || filter.period?.kind === 'arrival' ? 'start_at' : 'end_at'
  let q: Query = db()
    .from('booking_list')
    .select('*')
    .order(key, { ascending: true })
    .order('id', { ascending: true })
    .limit(PAGE_SIZE)
  q = filter.period ? applyPeriod(q, filter.period) : applyChip(q, filter.chip ?? 'all')
  q = applySearch(q, filter.search)
  if (filter.status) q = q.eq('status', filter.status)
  // Offene Zusatzleistungen: „Bezahlt“ heißt auch ohne offene Zusatzleistung, „Teilweise“ schließt sie ein (seit 0.76.0)
  if (filter.paymentStatus === 'paid') q = q.eq('payment_status', 'paid').lte('extras_open_amount', 0)
  else if (filter.paymentStatus === 'partial') {
    q = q.or('payment_status.eq.partial,and(payment_status.in.(paid,refunded),extras_open_amount.gt.0)')
  } else if (filter.paymentStatus === 'refunded') q = q.eq('payment_status', 'refunded').lte('extras_open_amount', 0)
  else if (filter.paymentStatus) q = q.eq('payment_status', filter.paymentStatus)
  const now = new Date().toISOString()
  if (filter.arrival === 'expected') q = q.eq('status', 'booked')
  if (filter.arrival === 'on_site') q = q.neq('status', 'booked').gte('end_at', now)
  if (filter.arrival === 'overdue') q = q.in('status', ON_SITE_STATUSES).lt('end_at', now)
  if (cursor) {
    q = q.or(`${key}.gt."${cursor.at}",and(${key}.eq."${cursor.at}",id.gt.${cursor.id})`)
  }

  const { data, error } = await q
  if (error) throw new Error(error.message)
  const items = (data ?? []) as BookingListItem[]
  const last = items[items.length - 1]
  return { items, next: items.length === PAGE_SIZE && last ? { at: last[key], id: last.id } : null }
}

/** Anzahl je Filter-Chip (für die Zahlen in den Chips), unter Berücksichtigung der Suche. */
export async function countByChip(search?: string): Promise<Record<ListChip, number>> {
  const entries = await Promise.all(
    LIST_CHIPS.map(async ([chip]) => {
      let q: Query = db().from('booking_list').select('id', { count: 'exact', head: true })
      q = applySearch(applyChip(q, chip), search)
      const { count, error } = await q
      if (error) throw new Error(error.message)
      return [chip, count ?? 0] as const
    }),
  )
  return Object.fromEntries(entries) as Record<ListChip, number>
}

export interface BookingDetail {
  booking: Booking & { location: { code: string; area: string } | null }
  services: (BookingService & { service: Pick<Service, 'code' | 'name' | 'category' | 'is_default'> })[]
  tasks: Task[]
  history: { id: string; changed_fields: Record<string, unknown>; source: string; changed_at: string }[]
  movements: {
    id: string
    moved_at: string
    reason: string | null
    from: { code: string } | null
    to: { code: string } | null
  }[]
}

export async function getBookingDetail(id: string): Promise<BookingDetail> {
  const client = db()
  const [booking, services, tasks, history, movements] = await Promise.all([
    client
      .from('bookings')
      .select('*, location:locations!bookings_current_location_id_fkey(code, area)')
      .eq('id', id)
      .single(),
    client
      .from('booking_services')
      .select('*, service:services(code, name, category, is_default)')
      .eq('booking_id', id)
      .order('created_at'),
    client.from('tasks').select('*').eq('booking_id', id).order('created_at'),
    client
      .from('booking_history')
      .select('id, changed_fields, source, changed_at')
      .eq('booking_id', id)
      .order('changed_at', { ascending: false })
      .limit(100),
    client
      .from('vehicle_movements')
      .select(
        'id, moved_at, reason, from:locations!vehicle_movements_from_location_id_fkey(code), to:locations!vehicle_movements_to_location_id_fkey(code)',
      )
      .eq('booking_id', id)
      .order('moved_at', { ascending: false })
      .limit(100),
  ])
  const failed = [booking, services, tasks, history, movements].find((r) => r.error)
  if (failed?.error) throw new Error(failed.error.message)
  return {
    booking: booking.data as BookingDetail['booking'],
    services: (services.data ?? []) as BookingDetail['services'],
    tasks: (tasks.data ?? []) as Task[],
    history: (history.data ?? []) as BookingDetail['history'],
    movements: (movements.data ?? []) as unknown as BookingDetail['movements'],
  }
}

export async function listActiveServices(): Promise<Service[]> {
  const { data, error } = await db()
    .from('services')
    .select('*')
    .eq('active', true)
    .order('sort_order')
  if (error) throw new Error(error.message)
  return (data ?? []) as Service[]
}

/** Stornieren statt löschen (Status „storniert“, offene Aufgaben werden per Trigger storniert). */
export async function cancelBooking(id: string): Promise<void> {
  const { error } = await db().rpc('upsert_booking', { p_booking: { id, cancelled: true }, p_source: 'manual' })
  if (error) throw new Error(error.message)
}

/** Import-Hinweis (z. B. „Kennzeichen prüfen“) als geprüft bestätigen; gibt die offenen Hinweise zurück. */
/** Kunde hat den Schlüssel mitgenommen (Fahrzeug bleibt auf dem Parkplatz, Schlüsselfach leer) */
export async function setKeyWithCustomer(id: string, value: boolean): Promise<void> {
  const { error } = await db().from('bookings').update({ key_with_customer: value }).eq('id', id)
  if (error) throw new Error(error.message)
}

/** Zahlung von Hand erfassen (z. B. PayPal, bar): bezahlt mit Zahlungsart, Betrag und Zeitpunkt (seit 0.54.0) */
export async function recordPayment(id: string, payment: { method: string; amount: number | null }): Promise<void> {
  // seit 0.63.0 über die Datenbank-Funktion: dürfen auch Aushilfen (z. B. bar bei der Rückgabe)
  const { error } = await db().rpc('record_booking_payment', { p_booking_id: id, p_method: payment.method, p_amount: payment.amount })
  if (error) throw new Error(error.message)
}

/** Zusatzleistung nachbuchen (Karte „Zusatzleistungen“, seit 0.76.0): wird extra bezahlt */
export async function addExtraService(bookingId: string, input: { serviceId: string; price: number; description: string }): Promise<void> {
  const { error } = await db().rpc('add_extra_service', {
    p_booking_id: bookingId,
    p_service_id: input.serviceId,
    p_price: input.price,
    p_description: input.description,
  })
  if (error) throw new Error(error.message)
}

/** Nachgebuchte Zusatzleistung stornieren (nur solange sie nicht bezahlt ist) */
export async function cancelExtraService(bookingServiceId: string): Promise<void> {
  const { error } = await db().rpc('cancel_extra_service', { p_booking_service_id: bookingServiceId })
  if (error) throw new Error(error.message)
}

/** Alle offenen Zusatzleistungen einer Buchung als bezahlt erfassen */
export async function recordExtraPayment(bookingId: string, method: string): Promise<number> {
  const { data, error } = await db().rpc('record_extra_payment', { p_booking_id: bookingId, p_method: method })
  if (error) throw new Error(error.message)
  return Number((data as { amount?: number } | null)?.amount ?? 0)
}

/** Admin: Übergabe trotz offener Zahlung freigeben (Begründung Pflicht, steht im Rückgabeprotokoll) */
export async function allowUnpaidHandover(id: string, reason: string): Promise<void> {
  const { error } = await db().rpc('allow_unpaid_handover', { p_booking_id: id, p_reason: reason })
  if (error) throw new Error(error.message)
}

export async function confirmImportFlag(id: string, flag: string): Promise<string[]> {
  const { data, error } = await db().rpc('confirm_booking_import_flag', { p_id: id, p_flag: flag })
  if (error) throw new Error(error.message)
  return (data ?? []) as string[]
}
