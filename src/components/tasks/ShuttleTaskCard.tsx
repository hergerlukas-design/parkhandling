import { Link } from 'react-router'
import { formatTime } from '../../lib/format'
import { isValet, meetingTerminal, tripLabel, TRANSPORT_TYPE_LABEL, type TransportJob, type TransportStatus } from '../../lib/transport'

/** Spalte im Aufgaben-Board für eine Shuttle-Fahrt (seit 0.65.0) */
export function shuttleColumn(status: TransportStatus): 'open' | 'in_progress' | 'done' {
  if (status === 'underway') return 'in_progress'
  if (status === 'done') return 'done'
  return 'open'
}

/** Shuttle- bzw. Hol-/Bring-Fahrt von heute als Karte im Aufgaben-Board; Tippen öffnet die Fahrt im Shuttle */
export function ShuttleTaskCard({ job }: { job: TransportJob }) {
  const terminal = meetingTerminal(job)
  const plates = job.passengers.map((p) => p.plate).join(', ')
  const late = job.status !== 'done' && job.status !== 'underway' && job.scheduled_at < new Date().toISOString()
  return (
    <Link
      to={`/shuttle?fahrt=${encodeURIComponent(job.id)}`}
      className="flex w-full flex-col gap-1 rounded-xl border border-transparent bg-surface p-3 text-left shadow-sm transition hover:shadow"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="rounded bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent-dark">{TRANSPORT_TYPE_LABEL[job.type]}</span>
        <span className={`text-sm font-semibold ${late ? 'text-danger' : ''}`}>{formatTime(job.scheduled_at)}</span>
      </span>
      <span className="flex items-center gap-2 font-semibold">
        {tripLabel(job)}
        {terminal && <span className="rounded-md bg-ink px-2 py-0.5 text-sm font-bold text-white">{terminal}</span>}
      </span>
      <span className="flex items-center justify-between gap-2 text-sm text-subtle">
        <span className="truncate font-mono text-ink">{plates}</span>
        <span className="shrink-0 text-xs">
          {isValet(job) ? '' : `${job.persons} ${job.persons === 1 ? 'Person' : 'Personen'}`}
          {job.driver_name ? `${isValet(job) ? '' : ' · '}${job.driver_name}` : ''}
        </span>
      </span>
    </Link>
  )
}
