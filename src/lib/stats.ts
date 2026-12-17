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
    if (b.payment_status === 'paid') row.revenue += bookingRevenue(b)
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
  const paid = arrivals.filter((x) => x.b.payment_status === 'paid')
  const unpaid = arrivals.filter((x) => x.b.payment_status !== 'paid')
  const revenue = paid.reduce((n, x) => n + bookingRevenue(x.b), 0)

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
    avgPrice: paid.length ? revenue / paid.length : null,
    openAmount: unpaid.reduce((n, x) => n + bookingRevenue(x.b), 0),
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

interface StatsRow extends Omit<StatsBooking, 'charging'> {
  tasks: { type: string; status: string }[] | null
}

/** Buchungen laden, die den Zeitraum berühren (Anreise bis Ende des Zeitraums, Abholung ab Beginn) */
export async function loadStatsBookings(from: string, to: string): Promise<StatsBooking[]> {
  if (!supabase) throw new Error('Supabase ist nicht konfiguriert')
  // Großzügig um einen Tag erweitern (Zeitzone); die genaue Zuordnung macht computeStats
  const start = new Date(addDays(from, -1) + 'T00:00:00Z').toISOString()
  const end = new Date(addDays(to, 2) + 'T00:00:00Z').toISOString()
  const { data, error } = await supabase
    .from('bookings')
    .select('id, source, start_at, end_at, status, payment_status, price_total, portal_payout, portal_ref, tariff_code, return_mode, tasks!tasks_booking_id_fkey(type, status)')
    .neq('status', 'cancelled')
    .lt('start_at', end)
    .gte('end_at', start)
    .limit(5000)
  if (error) throw new Error(error.message)
  return ((data ?? []) as unknown as StatsRow[]).map(({ tasks, ...b }) => ({
    ...b,
    price_total: b.price_total == null ? null : Number(b.price_total),
    portal_payout: b.portal_payout == null ? null : Number(b.portal_payout),
    charging: (tasks ?? []).some((t) => t.type === 'charge' && t.status !== 'cancelled'),
  }))
}
