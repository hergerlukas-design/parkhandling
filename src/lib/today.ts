import { berlinDayStart, type BookingListItem } from './bookings'
import { formatDate, formatTime } from './format'
import { loadBoard, type BoardSlot } from './siteplan'
import { loadTaskBoard, type BoardTask } from './tasks'
import { supabase } from './supabase'
import { capacityState, DIRECTION_LABEL, isValet, loadTransportBoard, type TransportJob } from './transport'
import { extrasOpenAmount } from './warnings'
import { PARKING_TYPE_LABEL, RETURN_MODE_LABEL } from '../types/domain'

function db() {
  if (!supabase) throw new Error('Supabase ist nicht konfiguriert')
  return supabase
}

export type EventState = 'done' | 'ready' | 'open' | 'expected' | 'overdue'

export interface DayEvent {
  bookingId: string
  at: string
  kind: 'in' | 'out'
  plate: string
  model: string | null
  info: string
  state: EventState
  stateLabel: string
  unpaid: boolean
  /** Shuttle- bzw. Hol-/Bring-Fahrt zu diesem Ereignis (Hinfahrt bei Ankunft, Rückfahrt bei Abholung), seit 0.65.0 */
  shuttle?: { jobId: string; at: string } | null
}

export interface Alert {
  tone: 'danger' | 'warn'
  title: string
  text: string
  href: string
}

export interface Capacity {
  label: string
  used: number
  total: number
}

export interface TodayData {
  kpis: {
    arrivals: number
    /** davon schon angekommen (Zähler „x/y“, seit 0.78.0) */
    arrivalsDone: number
    arrivalsHall: number
    pickups: number
    /** davon schon übergeben */
    pickupsDone: number
    pickupsHall: number
    openTasks: number
    /** heute erledigte Aufgaben (ohne Umparken) */
    doneTasksToday: number
    dueToday: number
    relocate: number
    relocateText: string
  }
  events: DayEvent[]
  alerts: Alert[]
  capacity: Capacity[]
  /** Zeitraum-Angabe für Überschriften, z. B. „heute“, „morgen“, „am 12.10.2026“, „diese Woche“ */
  periodWord: string
  /** Woche: Ereignisse über mehrere Tage, daher mit Datum anzeigen */
  multiDay: boolean
  /** gewählter Zeitraum [from, to) – Kachel „Abholungen“ verlinkt genau diesen (seit 0.64.1) */
  from: string
  to: string
}

/**
 * Ansicht des Dashboards: die nächsten 7 Tage ab heute (offset in 7-Tage-Schritten, Standard seit 0.56.0),
 * ein Tag (offset in Tagen ab heute) oder eine Kalenderwoche (offset in Wochen ab heute)
 */
export type DashboardPeriod = { view: 'tage7' | 'tag' | 'woche'; offset: number }

export interface PeriodRange {
  /** Heute, morgen, übermorgen (Mitternacht Europe/Berlin) – für Warnungen unabhängig von der Auswahl */
  today: string
  tomorrow: string
  dayAfter: string
  /** Gewählter Zeitraum [from, to) */
  from: string
  to: string
  periodWord: string
  multiDay: boolean
}

const WEEKDAYS: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 }

/** Berlin-Wochentag, 0 = Montag */
function berlinWeekdayIndex(now: Date): number {
  const short = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Berlin', weekday: 'short' }).format(now)
  return WEEKDAYS[short] ?? 0
}

export function periodRange(period: DashboardPeriod, now: Date = new Date()): PeriodRange {
  const today = berlinDayStart(0)
  const tomorrow = berlinDayStart(1)
  const dayAfter = berlinDayStart(2)
  if (period.view === 'tag') {
    const n = period.offset
    const word = n === 0 ? 'heute' : n === 1 ? 'morgen' : `am ${formatDate(berlinDayStart(n))}`
    return { today, tomorrow, dayAfter, from: berlinDayStart(n), to: berlinDayStart(n + 1), periodWord: word, multiDay: false }
  }
  if (period.view === 'tage7') {
    const start = 7 * period.offset
    const from = berlinDayStart(start)
    const last = formatDate(berlinDayStart(start + 6)).slice(0, 6)
    const word = period.offset === 0 ? `bis ${last}` : `vom ${formatDate(from).slice(0, 6)} bis ${last}`
    return { today, tomorrow, dayAfter, from, to: berlinDayStart(start + 7), periodWord: word, multiDay: true }
  }
  // Woche: Montag bis Sonntag
  const monday = -berlinWeekdayIndex(now)
  const from = berlinDayStart(monday + 7 * period.offset)
  const to = berlinDayStart(monday + 7 * (period.offset + 1))
  const sunday = berlinDayStart(monday + 7 * (period.offset + 1) - 1)
  const word = period.offset === 0 ? 'diese Woche' : `vom ${formatDate(from)} bis ${formatDate(sunday)}`
  return { today, tomorrow, dayAfter, from, to, periodWord: word, multiDay: true }
}

const ACTIVE = ['booked', 'arrived', 'stored', 'in_service', 'ready', 'in_transit']
const ON_SITE = ['arrived', 'stored', 'in_service', 'ready', 'in_transit']

function openTitles(b: BookingListItem): string[] {
  return b.task_chips.filter((c) => c.status !== 'done').map((c) => c.title ?? 'Leistung')
}

/** Dashboard aus Buchungen des gewählten Zeitraums, Warnungen für heute/morgen, Aufgaben und Lageplan. */
export function buildToday(
  bookings: BookingListItem[],
  tasks: BoardTask[],
  slots: BoardSlot[],
  range: PeriodRange,
  now: Date = new Date(),
  shuttle: TransportJob[] = [],
  trips: TransportJob[] = shuttle,
): TodayData {
  // Fahrt je Buchung und Richtung (Ankunft → zum Terminal, Abholung → vom Terminal)
  const tripOf = (bookingId: string, kind: 'in' | 'out') => {
    const dir = kind === 'in' ? 'to_airport' : 'from_airport'
    const job = trips.find((j) => j.direction === dir && j.status !== 'cancelled' && j.passengers.some((p) => p.booking_id === bookingId))
    return job ? { jobId: job.id, at: job.scheduled_at } : null
  }
  const inDay = (iso: string, from: string, to: string) => iso >= from && iso < to
  const live = bookings.filter((b) => b.status !== 'cancelled')
  const arrivals = live.filter((b) => inDay(b.start_at, range.from, range.to))
  const pickups = live.filter((b) => inDay(b.end_at, range.from, range.to))
  const nowIso = now.toISOString()

  const events: DayEvent[] = []
  for (const b of arrivals) {
    const arrived = ON_SITE.includes(b.status) || b.status === 'completed'
    const late = !arrived && b.start_at < new Date(now.getTime() - 30 * 60000).toISOString()
    events.push({
      bookingId: b.id,
      at: b.start_at,
      kind: 'in',
      plate: b.plate,
      model: b.vehicle_model,
      info: arrived
        ? [RETURN_MODE_LABEL[b.return_mode], b.location_code ? `eingelagert ${b.location_code}` : 'angekommen, noch nicht eingelagert'].join(' · ')
        : [RETURN_MODE_LABEL[b.return_mode], PARKING_TYPE_LABEL[b.parking_type], openTitles(b).join(', ')].filter(Boolean).join(' · '),
      state: arrived ? 'done' : late ? 'overdue' : 'expected',
      stateLabel: arrived ? 'erledigt' : late ? 'überfällig' : 'erwartet',
      unpaid: false,
      shuttle: tripOf(b.id, 'in'),
    })
  }
  for (const b of pickups) {
    const open = b.open_task_count
    const done = b.status === 'completed'
    events.push({
      bookingId: b.id,
      at: b.end_at,
      kind: 'out',
      plate: b.plate,
      model: b.vehicle_model,
      info: [
        RETURN_MODE_LABEL[b.return_mode],
        b.location_code ?? (done ? 'übergeben' : b.status === 'booked' ? 'noch nicht angekommen' : null),
        !done && open ? `${openTitles(b).join(', ')} offen` : null,
      ].filter(Boolean).join(' · '),
      state: done ? 'done' : open ? 'open' : 'ready',
      stateLabel: done ? 'erledigt' : open ? `${open} offen` : 'bereit',
      // seit 0.76.0 auch offene Zusatzleistungen (bezahlte Buchung gilt dann nicht als bezahlt)
      unpaid: !done && (b.payment_status === 'open' || b.payment_status === 'partial' || extrasOpenAmount(b) > 0),
      shuttle: tripOf(b.id, 'out'),
    })
  }
  events.sort((a, b) => a.at.localeCompare(b.at) || a.kind.localeCompare(b.kind))

  const alerts: Alert[] = []
  // Abholung heute/morgen mit offenen Leistungen
  for (const b of live.filter((x) => ACTIVE.includes(x.status) && x.open_task_count > 0 && inDay(x.end_at, range.today, range.dayAfter))) {
    const today = b.end_at < range.tomorrow
    alerts.push({
      tone: today && b.end_at < new Date(now.getTime() + 3 * 3600000).toISOString() ? 'danger' : 'warn',
      title: `${b.plate} · Abholung ${today ? '' : 'morgen '}${formatTime(b.end_at)}`,
      text: `${openTitles(b).join(', ')} noch offen${today ? '' : ' – vor Schichtende erledigen'}.`,
      href: `/fahrzeuge/${b.id}`,
    })
  }
  // Umsetz-Aufgaben (Regal-Konflikte)
  const relocate = tasks.filter((t) => t.type === 'relocate' && t.status !== 'done')
  for (const t of relocate) {
    alerts.push({
      tone: 'danger',
      title: `${t.location_code ? `Regal ${t.location_code.split('-')[0]}` : t.plate} · Umparken`,
      text: `${t.title ?? 'Reihenfolge im Regal passt nicht'}${t.due_at ? ` – bis ${formatDate(t.due_at).slice(0, 6)} ${formatTime(t.due_at)}` : ''}.`,
      href: t.location_code ? `/lageplan?platz=${encodeURIComponent(t.location_code)}` : '/aufgaben',
    })
  }
  // Ankünfte überfällig (gestern oder früher und nicht angekommen)
  for (const b of live.filter((x) => x.status === 'booked' && x.start_at < range.today)) {
    alerts.push({
      tone: 'warn',
      title: `${b.plate} · Anreise ${formatDate(b.start_at).slice(0, 6)} ${formatTime(b.start_at)}`,
      text: 'Noch nicht angekommen – Buchung prüfen.',
      href: `/fahrzeuge/${b.id}`,
    })
  }
  // Abholung überfällig (vor heute, Fahrzeug laut App noch bei uns, nicht übergeben) – seit 0.54.1
  for (const b of live.filter((x) => ON_SITE.includes(x.status) && x.end_at < range.today)) {
    alerts.push({
      tone: 'danger',
      title: `${b.plate} · Abholung ${formatDate(b.end_at).slice(0, 6)} ${formatTime(b.end_at)}`,
      text: b.key_with_customer
        ? 'Rückgabe offen, Schlüssel beim Kunden – abgeholt? Dann Übergabe abschließen.'
        : 'Rückgabe offen – Fahrzeug noch nicht übergeben. Übergabe abschließen oder Buchung prüfen.',
      href: `/fahrzeuge/${b.id}`,
    })
  }
  // Zahlung offen bei Abholung heute (auch in der 7-Tage- und Wochenansicht nur heute)
  for (const e of events.filter((x) => x.kind === 'out' && x.unpaid && x.at >= nowIso && x.at < range.tomorrow)) {
    alerts.push({ tone: 'warn', title: `${e.plate} · Zahlung offen`, text: `Abholung ${formatTime(e.at)} – Zahlung vor Übergabe klären.`, href: `/fahrzeuge/${e.bookingId}` })
  }
  // Shuttle heute/morgen überbucht
  for (const j of shuttle.filter((x) => x.status !== 'done' && x.status !== 'cancelled' && !isValet(x) && capacityState(x) === 'over')) {
    const today = j.scheduled_at < range.tomorrow
    alerts.push({
      tone: 'danger',
      title: `Shuttle ${today ? '' : 'morgen '}${formatTime(j.scheduled_at)} überbucht`,
      text: `${DIRECTION_LABEL[j.direction]}: ${j.persons} Personen bei ${j.capacity} Plätzen – Fahrgäste umsetzen.`,
      href: today ? '/shuttle' : '/shuttle?tag=1',
    })
  }
  alerts.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === 'danger' ? -1 : 1))

  const openTasks = tasks.filter((t) => t.status !== 'done' && t.type !== 'relocate')
  const capacity = (
    [
      ['Halle (Premium)', (s: BoardSlot) => s.area === 'hall'],
      ['Hof', (s: BoardSlot) => s.area === 'outdoor_a'],
      ['Parkplatz Nord', (s: BoardSlot) => s.area === 'outdoor_b'],
    ] as const
  ).map(([label, match]) => {
    const area = slots.filter(match)
    return { label, used: area.filter((s) => s.booking_id).length, total: area.length }
  })

  const firstRelocate = relocate[0]
  return {
    periodWord: range.periodWord,
    multiDay: range.multiDay,
    from: range.from,
    to: range.to,
    kpis: {
      arrivals: arrivals.length,
      arrivalsDone: arrivals.filter((b) => ON_SITE.includes(b.status) || b.status === 'completed').length,
      arrivalsHall: arrivals.filter((b) => b.parking_type === 'indoor').length,
      pickups: pickups.length,
      pickupsDone: pickups.filter((b) => b.status === 'completed').length,
      pickupsHall: pickups.filter((b) => b.location_area === 'hall').length,
      openTasks: openTasks.length,
      doneTasksToday: tasks.filter((t) => t.status === 'done' && t.type !== 'relocate' && !!t.done_at && t.done_at >= range.today).length,
      dueToday: openTasks.filter((t) => t.due_at && t.due_at < range.tomorrow).length,
      relocate: relocate.length,
      relocateText: firstRelocate
        ? `${firstRelocate.location_code ? `Regal ${firstRelocate.location_code.split('-')[0]}` : firstRelocate.plate}${firstRelocate.due_at ? `, bis ${formatDate(firstRelocate.due_at).slice(0, 6)}` : ''}`
        : 'keine Konflikte',
    },
    events,
    alerts,
    capacity,
  }
}

export async function loadToday(period: DashboardPeriod = { view: 'tage7', offset: 0 }): Promise<TodayData> {
  const range = periodRange(period)
  const weekAgo = berlinDayStart(-7)
  const [day, overdue, pickupOverdue, tasks, slots, shuttle, trips] = await Promise.all([
    db()
      .from('booking_list')
      .select('*')
      .or(
        // Gewählter Zeitraum, dazu heute/morgen für die Warnungen
        `and(start_at.gte.${range.from},start_at.lt.${range.to}),and(end_at.gte.${range.from},end_at.lt.${range.to}),and(end_at.gte.${range.today},end_at.lt.${range.dayAfter})`,
      )
      .neq('status', 'cancelled')
      .limit(500),
    db()
      .from('booking_list')
      .select('*')
      .eq('status', 'booked')
      .gte('start_at', weekAgo)
      .lt('start_at', range.today)
      .limit(100),
    // Rückgabe offen: Abholung vor heute, Fahrzeug noch auf dem Gelände (seit 0.54.1)
    db()
      .from('booking_list')
      .select('*')
      .in('status', ON_SITE)
      .lt('end_at', range.today)
      .limit(100),
    loadTaskBoard(),
    loadBoard(),
    loadTransportBoard(range.today, range.dayAfter).catch(() => [] as TransportJob[]),
    // Fahrten im gewählten Zeitraum für den Knopf „Shuttle“ je Buchung
    loadTransportBoard(range.from, range.to).catch(() => [] as TransportJob[]),
  ])
  const failed = [day, overdue, pickupOverdue].find((r) => r.error)
  if (failed?.error) throw new Error(failed.error.message)
  const unique = new Map<string, BookingListItem>()
  for (const b of [...(day.data ?? []), ...(overdue.data ?? []), ...(pickupOverdue.data ?? [])] as BookingListItem[]) unique.set(b.id, b)
  return buildToday([...unique.values()], tasks, slots, range, new Date(), shuttle, trips)
}
