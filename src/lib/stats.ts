import { TIME_ZONE } from './format'
import { supabase } from './supabase'
import type { BookingStatus, PaymentStatus, ReturnMode } from '../types/domain'

/**
 * Auswertung für Admins (seit 0.53.0): Kennzahlen je Woche oder Monat wie auf der Mitarbeiterseite
 * des Rechners (checkin.html), aber über alle Kanäle (Rechner, Parkos, Telefon, Import).
 *
 * Regeln wie im Rechner:
 *  - Anreise/Abholung zählt am Kalendertag in Europe/Berlin
 *  - Umsatz = bezahlte Buchungen mit Anreise im Zeitraum (Parkos: Auszahlung laut Portal, sonst Gesamtpreis)
 *  - Belegung eines Tages = Buchungen mit Anreise ≤ Tag ≤ Abholung (An- und Abreisetag zählen voll)
 *  - Stornierte Buchungen zählen nicht
 *  - Zusatzleistungen (seit 0.76.0): bezahlte zählen zum Umsatz, offene zu den offenen Zahlungen,
 *    jeweils beim Anreisetag der Buchung; eine Buchung mit offener Zusatzleistung gilt als nicht bezahlt
 */

export interface StatsBooking {
  id: string
  source: string
  start_at: string
  end_at: string
  status: BookingStatus
  payment_status: PaymentStatus
  price_total: number | null
  portal_payout: number | null
  /** Parkos-Nummer einer Rechner-Buchung: zählt im Kanal „Parkos“ */
  portal_ref?: string | null
  tariff_code: string | null
  return_mode: ReturnMode
  /** Buchung hat eine (nicht stornierte) Ladeaufgabe */
  charging: boolean
  /** Nachgebuchte Zusatzleistungen: bezahlt bzw. noch offen (seit 0.76.0) */
  extras_paid?: number
  extras_open?: number
}

export interface StatsGroupRow {
  key: string
  label: string
  arrivals: number
  revenue: number
}

export interface StatsDayRow {
  day: string
  arrivals: number
  pickups: number
  onSite: number
}

export interface Stats {
  from: string
  to: string
  arrivals: number
  arrivalsUnpaid: number
  pickups: number
  revenue: number
  /** Davon bezahlte Zusatzleistungen (seit 0.76.0) */
  extrasRevenue: number
  /** Ø Preis je bezahlter Anreise, null ohne bezahlte Anreise */
  avgPrice: number | null
  openAmount: number
  parkingDays: number
  avgOnSite: number
  peak: number
  peakDay: string | null
  charging: number
  byTariff: StatsGroupRow[]
  byService: StatsGroupRow[]
  bySource: StatsGroupRow[]
  days: StatsDayRow[]
}

export const TARIFF_LABEL: Record<string, string> = {
  economy: 'Economy',
  space: 'Economy +',
  business: 'Business',
  premium: 'Premium',
}

export const SERVICE_LABEL: Record<ReturnMode, string> = {
  shuttle: 'Shuttle',
  self: 'Selbst bringen/abholen',
  pickup_delivery: 'Hol-/Bring-Service',
}

export const SOURCE_LABEL: Record<string, string> = {
  carhandling: 'Rechner',
  parkos: 'Parkos',
  manual: 'Telefon',
  landing: 'Website',
  website: 'Website',
  excel: 'Import',
  csv: 'Import',
  demo: 'Demo',
}

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

/** Kalendertag in Europe/Berlin als JJJJ-MM-TT */
export function berlinDate(iso: string | Date): string {
  return dayFmt.format(typeof iso === 'string' ? new Date(iso) : iso)
}

const D = (s: string) => new Date(s + 'T00:00:00Z')
const iso = (d: Date) => d.toISOString().slice(0, 10)

/** Tage auf JJJJ-MM-TT addieren (UTC, unabhängig von Sommerzeit) */
export function addDays(day: string, n: number): string {
  const d = D(day)
  d.setUTCDate(d.getUTCDate() + n)
  return iso(d)
}

/** Montag der Woche */
export function mondayOf(day: string): string {
  return addDays(day, -((D(day).getUTCDay() + 6) % 7))
}

/** Kalenderwoche nach ISO 8601 */
export function isoWeek(day: string): number {
  const d = D(day)
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7)))
  const jan4 = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4))
  return 1 + Math.round(((thursday.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7)
}

export type StatsView = 'woche' | 'monat'

/** Zeitraum [from, to] (beide inklusive) für Woche/Monat mit Versatz ab dem Tag `today` */
export function statsRange(view: StatsView, offset: number, today: string): { from: string; to: string } {
  if (view === 'woche') {
    const from = addDays(mondayOf(today), offset * 7)
    return { from, to: addDays(from, 6) }
  }
  const d = D(today.slice(0, 7) + '-01')
  d.setUTCMonth(d.getUTCMonth() + offset)
  const from = iso(d)
  d.setUTCMonth(d.getUTCMonth() + 1)
  d.setUTCDate(0)
  return { from, to: iso(d) }
}

/** Buchung gilt als bezahlt: Zahlstatus bezahlt und keine offene Zusatzleistung */
function isPaid(b: Pick<StatsBooking, 'payment_status' | 'extras_open'>): boolean {
  return b.payment_status === 'paid' && !(b.extras_open ?? 0)
}

/** Umsatz einer Buchung: Parken (nur wenn bezahlt) plus bezahlte Zusatzleistungen */
function paidRevenue(b: StatsBooking): number {
  return (b.payment_status === 'paid' ? bookingRevenue(b) : 0) + (b.extras_paid ?? 0)
}

/** Offener Betrag einer Buchung: Parken (wenn nicht bezahlt) plus offene Zusatzleistungen */
function openRevenue(b: StatsBooking): number {
  return (b.payment_status === 'paid' ? 0 : bookingRevenue(b)) + (b.extras_open ?? 0)
}

/** Betrag, der bei uns ankommt: Parkos = Auszahlung laut Portal, sonst Gesamtpreis */
export function bookingRevenue(b: Pick<StatsBooking, 'source' | 'price_total' | 'portal_payout'>): number {
  // Auszahlung gibt es nur bei Parkos-Buchungen (aus der Mail, auch wenn die Buchung über den Rechner kam)
  const v = b.portal_payout != null ? b.portal_payout : b.price_total
  return Number(v ?? 0)
}

function groupRows<K extends string>(
  list: StatsBooking[],
  keyOf: (b: StatsBooking) => K | null,
  labels: Record<string, string>,
): StatsGroupRow[] {
  const order = Object.keys(labels)
  const map = new Map<string, StatsGroupRow>()
  for (const b of list) {
    const key = keyOf(b) ?? ''
    const label = labels[key] ?? (key || 'Ohne Angabe')
    // Gleiche Bezeichnung (z. B. excel/csv → Import) in eine Zeile
    const row = map.get(label) ?? { key, label, arrivals: 0, revenue: 0 }
    row.arrivals++
    row.revenue += paidRevenue(b)
    map.set(label, row)
  }
  const rank = (r: StatsGroupRow) => (order.includes(r.key) ? order.indexOf(r.key) : order.length)
  return [...map.values()].sort((a, b) => rank(a) - rank(b) || b.arrivals - a.arrivals)
}

/** Kennzahlen für den Zeitraum [from, to] (JJJJ-MM-TT, beide inklusive) */
export function computeStats(all: StatsBooking[], from: string, to: string): Stats {
  const list = all
    .filter((b) => b.status !== 'cancelled')
    .map((b) => ({ b, a: berlinDate(b.start_at), e: berlinDate(b.end_at) }))
  const arrivals = list.filter((x) => x.a >= from && x.a <= to)
  const pickups = list.filter((x) => x.e >= from && x.e <= to)
  const paid = arrivals.filter((x) => isPaid(x.b))
  const unpaid = arrivals.filter((x) => !isPaid(x.b))
  const revenue = arrivals.reduce((n, x) => n + paidRevenue(x.b), 0)
  const extrasRevenue = arrivals.reduce((n, x) => n + (x.b.extras_paid ?? 0), 0)

  const days: StatsDayRow[] = []
  let peak = 0
  let peakDay: string | null = null
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const onSite = list.filter((x) => x.a <= day && x.e >= day).length
    if (onSite > peak) {
      peak = onSite
      peakDay = day
    }
    days.push({
      day,
      arrivals: arrivals.filter((x) => x.a === day).length,
      pickups: pickups.filter((x) => x.e === day).length,
      onSite,
    })
  }
  const parkingDays = days.reduce((n, d) => n + d.onSite, 0)
  const arrivalBookings = arrivals.map((x) => x.b)

  return {
    from,
    to,
    arrivals: arrivals.length,
    arrivalsUnpaid: unpaid.length,
    pickups: pickups.length,
    revenue,
    extrasRevenue,
    avgPrice: paid.length ? paid.reduce((n, x) => n + paidRevenue(x.b), 0) / paid.length : null,
    openAmount: arrivals.reduce((n, x) => n + openRevenue(x.b), 0),
    parkingDays,
    avgOnSite: days.length ? parkingDays / days.length : 0,
    peak,
    peakDay,
    charging: arrivalBookings.filter((b) => b.charging).length,
    byTariff: groupRows(arrivalBookings, (b) => b.tariff_code, TARIFF_LABEL),
    byService: groupRows(arrivalBookings, (b) => b.return_mode, SERVICE_LABEL),
    bySource: groupRows(arrivalBookings, (b) => (b.portal_ref ? 'parkos' : b.source), SOURCE_LABEL),
    days,
  }
}

interface StatsRow extends Omit<StatsBooking, 'charging' | 'extras_paid' | 'extras_open'> {
  tasks: { type: string; status: string }[] | null
  booking_services: { price_at_booking: number | string | null; is_extra: boolean; status: string; extra_paid_at: string | null }[] | null
  charging_amount: number | string | null
  charging_paid_at: string | null
  fuel_amount: number | string | null
  fuel_paid_at: string | null
}

/** Buchungen laden, die den Zeitraum berühren (Anreise bis Ende des Zeitraums, Abholung ab Beginn) */
export async function loadStatsBookings(from: string, to: string): Promise<StatsBooking[]> {
  if (!supabase) throw new Error('Supabase ist nicht konfiguriert')
  // Großzügig um einen Tag erweitern (Zeitzone); die genaue Zuordnung macht computeStats
  const start = new Date(addDays(from, -1) + 'T00:00:00Z').toISOString()
  const end = new Date(addDays(to, 2) + 'T00:00:00Z').toISOString()
  const { data, error } = await supabase
    .from('bookings')
    .select('id, source, start_at, end_at, status, payment_status, price_total, portal_payout, portal_ref, tariff_code, return_mode, tasks!tasks_booking_id_fkey(type, status), booking_services(price_at_booking, is_extra, status, extra_paid_at), charging_amount, charging_paid_at, fuel_amount, fuel_paid_at')
    .neq('status', 'cancelled')
    .lt('start_at', end)
    .gte('end_at', start)
    .limit(5000)
  if (error) throw new Error(error.message)
  return ((data ?? []) as unknown as StatsRow[]).map(({ tasks, booking_services, charging_amount, charging_paid_at, fuel_amount, fuel_paid_at, ...b }) => {
    const extras = (booking_services ?? []).filter((s) => s.is_extra && s.status === 'active')
    const sum = (list: typeof extras) => list.reduce((n, s) => n + Number(s.price_at_booking ?? 0), 0)
    return {
    ...b,
    // Strom und Tanken (seit 0.78.0) zählen wie Zusatzleistungen
    extras_paid: sum(extras.filter((s) => s.extra_paid_at)) + (charging_paid_at ? Number(charging_amount ?? 0) : 0) + (fuel_paid_at ? Number(fuel_amount ?? 0) : 0),
    extras_open: sum(extras.filter((s) => !s.extra_paid_at)) + (charging_paid_at ? 0 : Number(charging_amount ?? 0)) + (fuel_paid_at ? 0 : Number(fuel_amount ?? 0)),
    price_total: b.price_total == null ? null : Number(b.price_total),
    portal_payout: b.portal_payout == null ? null : Number(b.portal_payout),
    charging: (tasks ?? []).some((t) => t.type === 'charge' && t.status !== 'cancelled'),
    }
  })
}
