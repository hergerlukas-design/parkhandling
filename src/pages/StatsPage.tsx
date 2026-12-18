import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router'
import { isAdminProfile, useAuth } from '../lib/auth'
import { formatMoney } from '../lib/format'
import {
  berlinDate,
  computeStats,
  isoWeek,
  loadStatsBookings,
  statsRange,
  type Stats,
  type StatsGroupRow,
  type StatsView,
} from '../lib/stats'

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']

const dm = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.`
const weekday = (day: string) => WEEKDAYS[new Date(day + 'T00:00:00Z').getUTCDay()]
const num1 = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })

function rangeLabel(view: StatsView, from: string, to: string): string {
  if (view === 'woche') return `KW ${isoWeek(from)} · ${dm(from)}–${dm(to)}${to.slice(0, 4)}`
  return `${MONTHS[Number(from.slice(5, 7)) - 1]} ${from.slice(0, 4)}`
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'warn' }) {
  return (
    <div className={`flex flex-col gap-0.5 rounded-2xl border bg-surface p-4 shadow-sm ${tone === 'warn' ? 'border-warn/50' : 'border-line'}`}>
      <span className="text-sm text-subtle">{label}</span>
      <span className="text-2xl font-bold tabular-nums">{value}</span>
      {sub && <span className="text-xs text-muted">{sub}</span>}
    </div>
  )
}

function GroupTable({ title, rows }: { title: string; rows: StatsGroupRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.arrivals))
  return (
    <section className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">Keine Anreisen im Zeitraum.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-subtle">
              <th className="pb-2 font-medium" />
              <th className="pb-2 text-right font-medium">Anreisen</th>
              <th className="pb-2 text-right font-medium">Umsatz</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-line">
                <td className="py-2 pr-2">
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-12 shrink-0 overflow-hidden rounded-full bg-chip" aria-hidden="true">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round((100 * r.arrivals) / max)}%` }} />
                    </span>
                    {r.label}
                  </span>
                </td>
                <td className="py-2 text-right tabular-nums">{r.arrivals}</td>
                <td className="py-2 text-right tabular-nums">{formatMoney(r.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function DayTable({ stats, today }: { stats: Stats; today: string }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
      <h2 className="border-b border-line px-4 py-3 font-semibold">Nach Tagen</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-subtle">
              <th className="px-4 py-2 font-medium">Tag</th>
              <th className="px-4 py-2 text-right font-medium">Anreisen</th>
              <th className="px-4 py-2 text-right font-medium">Abholungen</th>
              <th className="px-4 py-2 text-right font-medium">Belegung</th>
            </tr>
          </thead>
          <tbody>
            {stats.days.map((d) => {
              const wd = new Date(d.day + 'T00:00:00Z').getUTCDay()
              return (
                <tr key={d.day}
                  className={`border-t border-line ${d.day === today ? 'bg-accent-soft' : wd === 0 || wd === 6 ? 'bg-ground' : ''}`}>
                  <td className="px-4 py-1.5 tabular-nums">{weekday(d.day)} {dm(d.day)}{d.day === today && <span className="ml-2 text-xs font-semibold">Heute</span>}</td>
                  <td className={`px-4 py-1.5 text-right tabular-nums ${d.arrivals ? '' : 'text-muted'}`}>{d.arrivals}</td>
                  <td className={`px-4 py-1.5 text-right tabular-nums ${d.pickups ? '' : 'text-muted'}`}>{d.pickups}</td>
                  <td className={`px-4 py-1.5 text-right tabular-nums ${d.onSite ? '' : 'text-muted'}`}>{d.onSite}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-line font-semibold">
              <td className="px-4 py-2">Summe</td>
              <td className="px-4 py-2 text-right tabular-nums">{stats.arrivals}</td>
              <td className="px-4 py-2 text-right tabular-nums">{stats.pickups}</td>
              <td className="px-4 py-2 text-right tabular-nums">Ø {num1(stats.avgOnSite)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}

/** Auswertung (nur Admins): Woche oder Monat, Kennzahlen über alle Buchungskanäle */
export function StatsPage() {
  const { profile } = useAuth()
  const [view, setView] = useState<StatsView>('monat')
  const [offset, setOffset] = useState(0)
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const today = berlinDate(new Date())
  const range = useMemo(() => statsRange(view, offset, today), [view, offset, today])
  const admin = isAdminProfile(profile)

  useEffect(() => {
    if (!admin) return
    let cancelled = false
    setStats(null)
    loadStatsBookings(range.from, range.to)
      .then((list) => {
        if (cancelled) return
        setStats(computeStats(list, range.from, range.to))
        setError(null)
      })
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [admin, range.from, range.to])

  if (profile && !admin) return <Navigate to="/" replace />

  const chip = (active: boolean) =>
    `touch-target rounded-full px-4 text-sm font-semibold ${active ? 'bg-ink text-white' : 'bg-chip text-subtle hover:bg-line'}`
  const step = view === 'woche' ? 'Woche' : 'Monat'

  return (
    <div className="mx-auto flex max-w-screen-xl flex-col gap-4 p-4 md:p-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Auswertung</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1.5" role="group" aria-label="Zeitraum">
            <button type="button" className={chip(view === 'woche')} aria-pressed={view === 'woche'}
              onClick={() => { setView('woche'); setOffset(0) }}>Woche</button>
            <button type="button" className={chip(view === 'monat')} aria-pressed={view === 'monat'}
              onClick={() => { setView('monat'); setOffset(0) }}>Monat</button>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" className="touch-target flex size-11 items-center justify-center rounded-full bg-chip text-lg hover:bg-line"
              aria-label={`Vorheriger ${step}`} onClick={() => setOffset((o) => o - 1)}>‹</button>
            <span className="min-w-48 px-2 text-center text-sm font-medium tabular-nums">{rangeLabel(view, range.from, range.to)}</span>
            <button type="button" className="touch-target flex size-11 items-center justify-center rounded-full bg-chip text-lg hover:bg-line"
              aria-label={`Nächster ${step}`} onClick={() => setOffset((o) => o + 1)}>›</button>
            {offset !== 0 && (
              <button type="button" className="touch-target ml-1 rounded-full bg-chip px-3 text-sm hover:bg-line" onClick={() => setOffset(0)}>
                Aktuell
              </button>
            )}
          </div>
        </div>
        <p className="text-xs text-muted">
          Alle Kanäle (Rechner, Parkos, Telefon, Import), ohne Stornos. Umsatz = bezahlte Buchungen mit Anreise im Zeitraum,
          bei Parkos die Auszahlung laut Portal, plus bezahlte Zusatzleistungen (offene zählen zu den offenen Zahlungen).
        </p>
      </header>

      {error && <p className="rounded-xl bg-danger-soft px-4 py-2 text-sm text-danger-ink">{error}</p>}
      {!stats && !error && <p className="text-sm text-muted">Lädt …</p>}

      {stats && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi label="Anreisen" value={String(stats.arrivals)}
              sub={stats.arrivalsUnpaid ? `${stats.arrivalsUnpaid} ohne Zahlung` : stats.arrivals ? 'alle bezahlt' : undefined} />
            <Kpi label="Abholungen" value={String(stats.pickups)} />
            <Kpi label="Umsatz" value={formatMoney(stats.revenue)}
              sub={stats.extrasRevenue ? `davon ${formatMoney(stats.extrasRevenue)} Zusatzleistungen` : 'bezahlte Anreisen'} />
            <Kpi label="Ø Preis" value={stats.avgPrice == null ? '–' : formatMoney(stats.avgPrice)} sub="je bezahlter Buchung" />
            <Kpi label="Offene Zahlungen" value={formatMoney(stats.openAmount)}
              sub={`${stats.arrivalsUnpaid} Anreise${stats.arrivalsUnpaid === 1 ? '' : 'n'}`} tone={stats.arrivalsUnpaid ? 'warn' : undefined} />
            <Kpi label="Belegung" value={`Ø ${num1(stats.avgOnSite)}`}
              sub={stats.peakDay ? `Spitze ${stats.peak} am ${weekday(stats.peakDay)} ${dm(stats.peakDay)}` : undefined} />
            <Kpi label="Parktage" value={String(stats.parkingDays)} sub="im Zeitraum" />
            <Kpi label="E-Auto laden" value={String(stats.charging)} sub="Anreisen mit Laden" />
          </div>

          <div className="grid gap-4 lg:grid-cols-3 [&>*]:min-w-0">
            <GroupTable title="Nach Tarif" rows={stats.byTariff} />
            <GroupTable title="Nach Service" rows={stats.byService} />
            <GroupTable title="Nach Kanal" rows={stats.bySource} />
          </div>

          <DayTable stats={stats} today={today} />
        </>
      )}
    </div>
  )
}
