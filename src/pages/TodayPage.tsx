import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { isAdminProfile, useAuth } from '../lib/auth'
import { formatDate, formatTime } from '../lib/format'
import { berlinDate } from '../lib/stats'
import { subscribeBoard } from '../lib/siteplan'
import { subscribeTasks } from '../lib/tasks'
import { loadToday, type DashboardPeriod, type DayEvent, type EventState, type TodayData } from '../lib/today'

/** Hauptansicht: heute (wieder seit 0.78.0; 0.56.0–0.77.x die nächsten 7 Tage) */
const DEFAULT_PERIOD: DashboardPeriod = { view: 'tag', offset: 0 }

/** Umschalter Heute / 7 Tage / Morgen / Woche mit Vor- und Zurück-Navigation */
function PeriodBar({ period, onChange, label }: { period: DashboardPeriod; onChange: (p: DashboardPeriod) => void; label: string }) {
  const step = period.view === 'woche' ? 'Woche' : period.view === 'tage7' ? 'Zeitraum' : 'Tag'
  const chip = (active: boolean) =>
    `touch-target rounded-full px-4 text-sm font-semibold ${active ? 'bg-ink text-white' : 'bg-chip text-subtle hover:bg-line'}`
  const isToday = period.view === 'tag' && period.offset === 0
  const isTomorrow = period.view === 'tag' && period.offset === 1
  const isWeek = period.view === 'woche' && period.offset === 0
  const isNext7 = period.view === 'tage7' && period.offset === 0
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex gap-1.5" role="group" aria-label="Zeitraum">
        <button type="button" className={chip(isToday)} aria-pressed={isToday} onClick={() => onChange({ view: 'tag', offset: 0 })}>Heute</button>
        <button type="button" className={chip(isNext7)} aria-pressed={isNext7} onClick={() => onChange({ view: 'tage7', offset: 0 })}>7 Tage</button>
        <button type="button" className={chip(isTomorrow)} aria-pressed={isTomorrow} onClick={() => onChange({ view: 'tag', offset: 1 })}>Morgen</button>
        <button type="button" className={chip(isWeek)} aria-pressed={isWeek} onClick={() => onChange({ view: 'woche', offset: 0 })}>Woche</button>
      </div>
      <div className="flex items-center gap-1">
        <button type="button" className="touch-target flex size-11 items-center justify-center rounded-full bg-chip text-lg hover:bg-line"
          aria-label={`${step === 'Woche' ? 'Vorherige' : 'Vorheriger'} ${step}`} onClick={() => onChange({ ...period, offset: period.offset - 1 })}>‹</button>
        <span className="min-w-40 px-2 text-center text-sm font-medium tabular-nums">{label}</span>
        <button type="button" className="touch-target flex size-11 items-center justify-center rounded-full bg-chip text-lg hover:bg-line"
          aria-label={`${step === 'Woche' ? 'Nächste' : 'Nächster'} ${step}`} onClick={() => onChange({ ...period, offset: period.offset + 1 })}>›</button>
      </div>
    </div>
  )
}

const STATE_STYLE: Record<EventState, { badge: string; dot: string; row: string }> = {
  done: { badge: 'bg-chip text-subtle', dot: 'bg-muted', row: 'opacity-60' },
  ready: { badge: 'bg-ok-soft text-ok-ink', dot: 'bg-ok', row: '' },
  open: { badge: 'bg-warn-soft text-warn-ink', dot: 'bg-warn', row: 'bg-warn-soft/40' },
  expected: { badge: 'bg-accent-soft text-accent-dark', dot: 'bg-accent', row: '' },
  overdue: { badge: 'bg-danger-soft text-danger-ink', dot: 'bg-danger', row: '' },
}

/** Kachel; mit `total` als Zähler „erledigt/gesamt“ samt Fortschrittsbalken (seit 0.78.0) */
function Kpi({ label, value, total, sub, to, alert }: { label: string; value: number; total?: number; sub: string; to: string; alert?: boolean }) {
  const counter = total !== undefined
  const complete = counter && total > 0 && value >= total
  return (
    <Link to={to}
      className={`flex flex-col gap-0.5 rounded-2xl border bg-surface p-4 shadow-sm hover:bg-ground ${alert ? 'border-danger/40' : 'border-line'}`}>
      <span className="text-sm text-subtle">{label}</span>
      <span className={`text-3xl font-bold tabular-nums ${alert ? 'text-danger' : complete ? 'text-ok' : ''}`}
        aria-label={counter ? `${value} von ${total}` : undefined}>
        {value}
        {counter && <span className="text-xl font-semibold text-muted">/{total}</span>}
      </span>
      {counter && (
        <span className="mt-1 h-1.5 overflow-hidden rounded-full bg-chip" aria-hidden="true">
          <span className={`block h-full rounded-full ${complete ? 'bg-ok' : 'bg-accent'}`} style={{ width: `${total ? Math.min(100, (value / total) * 100) : 0}%` }} />
        </span>
      )}
      <span className="hidden text-xs text-muted sm:block">{sub}</span>
    </Link>
  )
}

function KindBadge({ kind }: { kind: DayEvent['kind'] }) {
  return (
    <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${kind === 'in' ? 'bg-accent-soft text-accent-dark' : 'bg-ink text-white'}`}>
      {kind === 'in' ? 'Ankunft' : 'Abholung'}
    </span>
  )
}

interface DayGroup {
  key: string
  /** „Donnerstag“ */
  weekday: string
  /** „08.10.“ */
  date: string
  /** „heute“ / „morgen“ */
  rel: string | null
  ins: number
  outs: number
  events: DayEvent[]
}

/** Mehrere Tage: Ereignisse je Tag (Europe/Berlin), Kopf mit Wochentag, Datum und Anzahl (seit 0.72.1 deutlicher abgesetzt) */
function groupByDay(events: DayEvent[]): DayGroup[] {
  const todayKey = formatDate(new Date())
  const tomorrowKey = formatDate(new Date(Date.now() + 86_400_000))
  const groups = new Map<string, DayEvent[]>()
  for (const e of events) {
    const key = formatDate(e.at)
    groups.set(key, [...(groups.get(key) ?? []), e])
  }
  return [...groups.entries()].map(([key, list]) => {
    const weekday = new Date(list[0].at).toLocaleDateString('de-DE', { weekday: 'long', timeZone: 'Europe/Berlin' })
    const ins = list.filter((e) => e.kind === 'in').length
    return {
      key, weekday, date: key.slice(0, 6), events: list, ins, outs: list.length - ins,
      rel: key === todayKey ? 'heute' : key === tomorrowKey ? 'morgen' : null,
    }
  })
}

function DayHeader({ g }: { g: DayGroup }) {
  return (
    <h3 className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-y px-4 py-2.5 ${g.rel === 'heute' ? 'border-accent/40 bg-accent-soft' : 'border-line-strong bg-chip'}`}>
      <span className="text-base font-bold">{g.weekday}</span>
      <span className="font-mono text-sm font-semibold tabular-nums text-subtle">{g.date}</span>
      {g.rel && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-white">{g.rel}</span>}
      <span className="ml-auto flex gap-1.5 text-xs font-semibold">
        {g.ins > 0 && <span className="rounded-full bg-surface px-2 py-0.5">{g.ins} {g.ins === 1 ? 'Ankunft' : 'Ankünfte'}</span>}
        {g.outs > 0 && <span className="rounded-full bg-surface px-2 py-0.5">{g.outs} {g.outs === 1 ? 'Abholung' : 'Abholungen'}</span>}
      </span>
    </h3>
  )
}

/** Tag der Fahrt relativ zu heute (Europe/Berlin), für /shuttle?tag=… */
function dayOffset(iso: string): number {
  return Math.round((Date.parse(berlinDate(iso)) - Date.parse(berlinDate(new Date()))) / 86_400_000)
}

interface MenuItem {
  to: string
  label: string
  hint?: string
  primary?: boolean
}

/**
 * Aktionen einer Zeile als Dropdown (seit 0.73.0). Fest positioniert, damit es nicht von der Karte
 * abgeschnitten wird; schließt bei Klick daneben, Escape, Scrollen und Größenänderung.
 */
function ActionsMenu({ items }: { items: MenuItem[] }) {
  const [pos, setPos] = useState<{ top: number; right: number; up: boolean } | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!pos) return
    const close = () => setPos(null)
    const onDown = (ev: PointerEvent) => {
      const t = ev.target as Node
      if (!menu.current?.contains(t) && !button.current?.contains(t)) close()
    }
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        close()
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [pos])

  function toggle() {
    if (pos) return setPos(null)
    const r = button.current!.getBoundingClientRect()
    const up = r.bottom + 140 > window.innerHeight
    setPos({ top: up ? r.top - 4 : r.bottom + 4, right: window.innerWidth - r.right, up })
  }

  return (
    <>
      <button ref={button} type="button" onClick={toggle} aria-haspopup="menu" aria-expanded={!!pos}
        className="touch-target inline-flex shrink-0 items-center gap-1 rounded-lg border border-accent bg-accent px-3 text-xs font-semibold text-white">
        Aktionen <span aria-hidden="true">▾</span>
      </button>
      {pos && (
        <div ref={menu} role="menu"
          style={{ position: 'fixed', right: pos.right, ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }) }}
          className="z-50 flex min-w-48 flex-col overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-lg">
          {items.map((it) => (
            <Link key={it.to} to={it.to} role="menuitem" onClick={() => setPos(null)}
              className={`touch-target flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-ground ${it.primary ? 'font-semibold text-accent-dark' : ''}`}>
              {it.label}
              {it.hint && <span className="font-mono text-xs text-subtle tabular-nums">{it.hint}</span>}
            </Link>
          ))}
        </div>
      )}
    </>
  )
}

function EventRow({ e }: { e: DayEvent }) {
  const st = STATE_STYLE[e.state]
  // Knöpfe (seit 0.65.0): Annehmen/Abgeben öffnet das Protokoll, Shuttle springt zur Fahrt
  const protocolPath = e.kind === 'in' ? `/protokoll/annahme/${e.bookingId}` : `/protokoll/uebergabe/${e.bookingId}`
  const shuttlePath = e.shuttle
    ? `/shuttle?${new URLSearchParams({ ...(dayOffset(e.shuttle.at) ? { tag: String(dayOffset(e.shuttle.at)) } : {}), fahrt: e.shuttle.jobId })}`
    : null
  const items: MenuItem[] = [
    ...(e.state !== 'done' ? [{ to: protocolPath, label: e.kind === 'in' ? 'Annehmen' : 'Abgeben', primary: true }] : []),
    ...(shuttlePath ? [{ to: shuttlePath, label: 'Shuttle' }] : []),
  ]
  return (
    <li className={`flex items-center gap-2 border-b border-line pr-3 last:border-b-0 ${st.row}`}>
      <Link to={`/fahrzeuge/${e.bookingId}`}
        className="touch-target flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 hover:bg-ground">
        <span className="w-12 shrink-0 font-mono text-sm font-semibold tabular-nums">
          {formatTime(e.at)}
        </span>
        <span className={`size-2.5 shrink-0 rounded-full md:hidden ${st.dot}`} aria-hidden="true" />
        <span className="hidden w-20 shrink-0 md:block"><KindBadge kind={e.kind} /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm">
            <span className="font-mono font-semibold">{e.plate}</span>
            {e.model && <span className="hidden text-subtle sm:inline"> · {e.model}</span>}
            <span className="ml-1 text-xs text-muted md:hidden">{e.kind === 'in' ? '↓ Ankunft' : '↑ Abholung'}</span>
          </span>
          <span className="block truncate text-xs text-subtle">{e.info}</span>
        </span>
        {e.unpaid && <span className="hidden rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger-ink sm:inline">Zahlung offen</span>}
        <span className={`hidden shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold md:inline ${st.badge}`}>{e.stateLabel}</span>
      </Link>
      {items.length > 0 && <ActionsMenu items={items} />}
    </li>
  )
}

export function TodayPage() {
  const [period, setPeriod] = useState<DashboardPeriod>(DEFAULT_PERIOD)
  const [data, setData] = useState<TodayData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => new Date())
  const { profile } = useAuth()

  const reload = useCallback(() => {
    setNow(new Date())
    loadToday(period)
      .then((d) => {
        setData(d)
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }, [period])

  useEffect(() => {
    reload()
    const offBoard = subscribeBoard(reload)
    const offTasks = subscribeTasks(reload)
    const timer = setInterval(reload, 60_000)
    return () => {
      offBoard()
      offTasks()
      clearInterval(timer)
    }
  }, [reload])

  const weekday = now.toLocaleDateString('de-DE', { weekday: 'short', timeZone: 'Europe/Berlin' })

  return (
    <div className="mx-auto flex max-w-screen-2xl flex-col gap-4 p-4 md:p-6">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Übersicht</h1>
          <span className="flex items-baseline gap-3 text-sm text-subtle">
            {isAdminProfile(profile) && <Link to="/auswertung" className="font-semibold text-accent underline">Auswertung</Link>}
            <span>{weekday}, {formatDate(now)} · {formatTime(now)}</span>
          </span>
        </div>
        <PeriodBar period={period} onChange={setPeriod} label={data?.periodWord ?? ''} />
      </header>

      {error && <p className="rounded-xl bg-danger-soft px-4 py-2 text-sm text-danger-ink">{error}</p>}
      {!data && !error && <p className="text-sm text-muted">Lädt …</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label={`Ankünfte ${data.periodWord}`} value={data.kpis.arrivalsDone} total={data.kpis.arrivals} sub={`angekommen · ${data.kpis.arrivalsHall} Halle`} to={`/fahrzeuge?ankunft_von=${encodeURIComponent(data.from)}&ankunft_bis=${encodeURIComponent(data.to)}`} />
            <Kpi label={`Abholungen ${data.periodWord}`} value={data.kpis.pickupsDone} total={data.kpis.pickups} sub={`übergeben · ${data.kpis.pickupsHall} aus der Halle`} to={`/fahrzeuge?abholung_von=${encodeURIComponent(data.from)}&abholung_bis=${encodeURIComponent(data.to)}`} />
            <Kpi label="Aufgaben heute" value={data.kpis.doneTasksToday} total={data.kpis.doneTasksToday + data.kpis.openTasks} sub={`erledigt · ${data.kpis.openTasks} offen, ${data.kpis.dueToday} fällig heute`} to="/aufgaben" />
            <Kpi label="Umparken nötig" value={data.kpis.relocate} sub={data.kpis.relocateText} to="/aufgaben?filter=relocate" alert={data.kpis.relocate > 0} />
          </div>

          {/* Smartphone: wichtigster Hinweis oben */}
          {data.alerts[0] && (
            <Link to={data.alerts[0].href}
              className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm lg:hidden ${data.alerts[0].tone === 'danger' ? 'bg-danger-soft text-danger-ink' : 'bg-warn-soft text-warn-ink'}`}>
              <Icon name="warning" className="mt-0.5 size-4 shrink-0" />
              <span><strong>{data.alerts[0].title}</strong> {data.alerts[0].text}</span>
            </Link>
          )}

          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
              <div className="flex items-baseline justify-between gap-2 border-b border-line px-4 py-3">
                <h2 className="font-semibold">Ablauf {data.periodWord}</h2>
                <span className="hidden text-xs text-muted sm:inline">Ankünfte und Abholungen nach Uhrzeit</span>
              </div>
              {data.events.length === 0 ? (
                <p className="px-4 py-6 text-sm text-muted">Keine Ankünfte oder Abholungen {data.periodWord}.</p>
              ) : data.multiDay ? (
                <div>
                  {groupByDay(data.events).map((g, i) => (
                    <section key={g.key} className={i > 0 ? 'mt-3' : ''}>
                      <DayHeader g={g} />
                      <ul>
                        {g.events.map((e) => <EventRow key={`${e.kind}-${e.bookingId}`} e={e}/>)}
                      </ul>
                    </section>
                  ))}
                </div>
              ) : (
                <ul>
                  {data.events.map((e) => <EventRow key={`${e.kind}-${e.bookingId}`} e={e}/>)}
                </ul>
              )}
            </section>

            <div className="flex flex-col gap-4">
              <section className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
                <h2 className="mb-3 font-semibold">Braucht Aufmerksamkeit</h2>
                {data.alerts.length === 0 ? (
                  <p className="text-sm text-muted">Alles im grünen Bereich.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {data.alerts.slice(0, 8).map((a, i) => (
                      <li key={i}>
                        <Link to={a.href}
                          className={`block rounded-xl px-3 py-2.5 text-sm ${a.tone === 'danger' ? 'bg-danger-soft text-danger-ink' : 'bg-warn-soft text-warn-ink'}`}>
                          <strong className="block">{a.title}</strong>
                          {a.text}
                        </Link>
                      </li>
                    ))}
                    {data.alerts.length > 8 && <li className="text-xs text-muted">+ {data.alerts.length - 8} weitere</li>}
                  </ul>
                )}
              </section>

              <section className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
                <h2 className="mb-3 font-semibold">Belegung</h2>
                <ul className="flex flex-col gap-3">
                  {data.capacity.map((c) => (
                    <li key={c.label} className="text-sm">
                      <div className="mb-1 flex justify-between">
                        <span>{c.label}</span>
                        <span className="font-mono">{c.used} / {c.total}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-chip">
                        <div className={`h-full ${c.total && c.used / c.total > 0.9 ? 'bg-danger' : 'bg-accent'}`}
                          style={{ width: `${c.total ? (c.used / c.total) * 100 : 0}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
                <Link to="/lageplan" className="mt-3 inline-block text-sm text-accent underline">Zu den Parkplätzen</Link>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
