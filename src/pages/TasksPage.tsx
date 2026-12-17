import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ShuttleTaskCard, shuttleColumn } from '../components/tasks/ShuttleTaskCard'
import { TaskCard } from '../components/tasks/TaskCard'
import { TaskSheet } from '../components/tasks/TaskSheet'
import { berlinDayStart } from '../lib/bookings'
import { loadTaskBoard, matchesFilter, subscribeTasks, TASK_FILTERS, type BoardTask, type TaskFilter } from '../lib/tasks'
import { dayRange, loadTransportBoard, subscribeTransport, type TransportJob } from '../lib/transport'

type Column = 'open' | 'in_progress' | 'done'
const COLUMNS: [Column, string][] = [
  ['open', 'Offen'],
  ['in_progress', 'In Arbeit'],
  ['done', 'Erledigt heute'],
]

export function TasksPage() {
  const [params, setParams] = useSearchParams()
  const [tasks, setTasks] = useState<BoardTask[]>([])
  // Shuttle-Fahrten von heute als eigene Karten (seit 0.65.0)
  const [trips, setTrips] = useState<TransportJob[]>([])
  const [filter, setFilter] = useState<TaskFilter>(() => {
    const f = params.get('filter')
    return TASK_FILTERS.some(([v]) => v === f) ? (f as TaskFilter) : 'all'
  })
  const [mobileColumn, setMobileColumn] = useState<Column>('open')
  const [error, setError] = useState<string | null>(null)
  const openId = params.get('aufgabe')

  const reload = useCallback(() => {
    loadTaskBoard().then(setTasks).catch((e: Error) => setError(e.message))
  }, [])
  const reloadTrips = useCallback(() => {
    const { from, to } = dayRange(0)
    loadTransportBoard(from, to)
      .then((jobs) => setTrips(jobs.filter((j) => j.status !== 'cancelled' && j.passengers.length > 0)))
      .catch(() => setTrips([])) // Shuttle ist Zusatz: Aufgaben trotzdem zeigen
  }, [])

  useEffect(() => {
    reload()
    return subscribeTasks(reload)
  }, [reload])
  useEffect(() => {
    reloadTrips()
    return subscribeTransport(reloadTrips)
  }, [reloadTrips])

  const endOfToday = berlinDayStart(1)
  const filtered = useMemo(() => tasks.filter((t) => matchesFilter(t, filter, endOfToday)), [tasks, filter, endOfToday])
  const byColumn = (c: Column) => filtered.filter((t) => t.status === c)
  const showTrips = filter === 'all' || filter === 'shuttle' || filter === 'due_today'
  const tripsByColumn = (c: Column) => (showTrips ? trips.filter((j) => shuttleColumn(j.status) === c) : [])
  const count = (c: Column) => byColumn(c).length + tripsByColumn(c).length
  // Aufgaben und Fahrten gemeinsam nach Zeit (Fälligkeit bzw. Abfahrt; „Erledigt“: neueste zuerst)
  type Item = { kind: 'task'; task: BoardTask; at: string } | { kind: 'trip'; job: TransportJob; at: string }
  const merged = (c: Column): Item[] => {
    const items: Item[] = [
      ...byColumn(c).map((task) => ({ kind: 'task' as const, task, at: (c === 'done' ? task.done_at : task.due_at) ?? '9999' })),
      ...tripsByColumn(c).map((job) => ({ kind: 'trip' as const, job, at: job.scheduled_at })),
    ]
    return items.sort((x, y) => (c === 'done' ? y.at.localeCompare(x.at) : x.at.localeCompare(y.at)))
  }

  const open = (t: BoardTask) => setParams({ aufgabe: t.id })
  const close = () => setParams({}, { replace: true })

  return (
    <div className="mx-auto flex h-full max-w-screen-2xl flex-col gap-3 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          {TASK_FILTERS.map(([value, label]) => (
            <button key={value} type="button" onClick={() => setFilter(value)}
              className={`touch-target shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium whitespace-nowrap ${
                filter === value ? 'border-ink bg-ink text-white' : 'border-line-strong bg-surface'
              }`}>
              {label}
            </button>
          ))}
        </div>
        <span className="hidden text-sm text-subtle md:inline">Sortiert nach Fälligkeit</span>
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      {/* Smartphone: Tabs statt Spalten */}
      <div className="inline-flex rounded-xl bg-chip p-1 md:hidden" role="tablist">
        {COLUMNS.map(([c, label]) => (
          <button key={c} type="button" role="tab" aria-selected={mobileColumn === c} onClick={() => setMobileColumn(c)}
            className={`touch-target flex-1 rounded-lg px-2 py-2 text-sm font-semibold ${mobileColumn === c ? 'bg-surface shadow-sm' : 'text-subtle'}`}>
            {label.replace(' heute', '')} {count(c)}
          </button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-3">
        {COLUMNS.map(([c, label]) => (
          <section key={c} className={`flex min-h-0 flex-col rounded-2xl bg-chip/70 p-3 ${mobileColumn === c ? '' : 'hidden md:flex'}`}>
            <header className="mb-2 hidden items-baseline justify-between px-1 md:flex">
              <h2 className="font-semibold">{label}</h2>
              <span className="text-sm text-subtle">{count(c)}</span>
            </header>
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
              {merged(c).map((x) => x.kind === 'task'
                ? <TaskCard key={x.task.id} task={x.task} onOpen={open} />
                : <ShuttleTaskCard key={x.job.id} job={x.job} />)}
              {count(c) === 0 && <p className="px-1 py-4 text-center text-sm text-muted">Keine Aufgaben</p>}
            </div>
          </section>
        ))}
      </div>

      {openId && <TaskSheet taskId={openId} onClose={close} onChanged={reload} />}
    </div>
  )
}
