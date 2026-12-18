import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { formFromBooking, IMPORT_FLAG_LABEL, type ImportFlag } from '../booking-adapters'
import { BookingFormDialog } from '../components/bookings/BookingFormDialog'
import { BookingQrPanel } from '../components/bookings/BookingQrPanel'
import { ExtraServicesCard } from '../components/bookings/ExtraServices'
import { PaymentInfo } from '../components/bookings/PaymentInfo'
import { MoveDialog } from '../components/siteplan/MoveDialog'
import { TaskSheet } from '../components/tasks/TaskSheet'
import { Icon } from '../components/Icon'
import { Button, Dialog, StatusBadge, Switch } from '../components/ui'
import { cancelBooking, confirmImportFlag, getBookingDetail, setKeyWithCustomer, type BookingDetail } from '../lib/bookings'
import { listWithdrawals, tariffLabel, type Withdrawal } from '../lib/landing'
import { DUE_STYLE, dueCategory, formatPickup } from '../lib/due'
import { formatDate, formatDateTime, formatMoney, formatTime } from '../lib/format'
import { listProtocols, type ProtocolRow } from '../lib/protocols'
import { formatKwh } from '../lib/tasks'
import { hasKeySlot, whereabouts } from '../lib/siteplan'
import { loadBookingTrips, tripLabel, TRANSPORT_STATUS_LABEL, TRANSPORT_TYPE_LABEL, type BookingTrip } from '../lib/transport'
import {
  AREA_LABEL,
  BOOKING_STATUS_LABEL,
  FUEL_TYPE_LABEL,
  LANGUAGE_LABEL,
  PARKING_TYPE_LABEL,
  PAYMENT_METHOD_LABEL,
  type FuelType,
  type LocationArea,
  type Task,
} from '../types/domain'

const FIELD_LABEL: Record<string, string> = {
  customer_name: 'Kunde',
  company: 'Firma',
  customer_email: 'E-Mail',
  customer_phone: 'Telefon',
  plate: 'Kennzeichen',
  vehicle_model: 'Fahrzeug',
  fuel_type: 'Antrieb',
  persons: 'Personen',
  start_at: 'Ankunft Parkplatz',
  end_at: 'Abholung',
  parking_type: 'Parkplatz',
  return_mode: 'Rückgabe',
  status: 'Status',
  notes: 'Notizen',
  external_ref: 'Buchungs-Nr.',
  price_total: 'Preis',
  payment_status: 'Zahlung',
  flight_out: 'Flug hin',
  flight_return: 'Flug zurück',
  return_flight_at: 'Landung Rückflug',
  customer_language: 'Sprache',
  transfer_note: 'Transfer',
}

const SOURCE_LABEL: Record<string, string> = {
  manual: 'Manuell angelegt',
  excel: 'Excel-Import',
  csv: 'CSV-Import',
  demo: 'Demo-Daten',
  parkos: 'Parkos',
  landing: 'Online-Buchung (Website)',
  website: 'Website-Rechner',
  carhandling: 'Rechner (CarHandling-Backend)',
  protocol: 'Protokoll',
}

function fmtValue(key: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return '–'
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return formatDateTime(v)
  if (key === 'status') return BOOKING_STATUS_LABEL[v as keyof typeof BOOKING_STATUS_LABEL] ?? String(v)
  if (key === 'price_total') return formatMoney(Number(v))
  if (key === 'fuel_type') return FUEL_TYPE_LABEL[v as FuelType] ?? String(v)
  return String(v)
}

function describeChange(key: string, value: unknown): string {
  const v = value as { old?: unknown; new?: unknown; code?: string }
  if (key === 'service_added') return `Leistung nachgebucht: ${v.code}`
  if (key === 'service_cancelled') return `Leistung storniert: ${v.code}`
  if (key === 'extras_paid') {
    const p = value as { amount?: number; method?: string }
    return `Zusatzleistungen bezahlt: ${formatMoney(Number(p.amount ?? 0))}${p.method ? ` per ${PAYMENT_METHOD_LABEL[p.method] ?? p.method}` : ''}`
  }
  if (key === 'import_confirmed') return `Geprüft: ${IMPORT_FLAG_LABEL[v.code as ImportFlag] ?? v.code}`
  return `${FIELD_LABEL[key] ?? key}: ${fmtValue(key, v.old)} → ${fmtValue(key, v.new)}`
}

function Card({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <header className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {aside && <span className="text-sm text-muted">{aside}</span>}
      </header>
      {children}
    </section>
  )
}

/** Wie Card, aber per Tipp auf die Kopfzeile auf-/zuklappbar (standardmäßig zu). */
function CollapsibleCard({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <details className="group rounded-2xl border border-line bg-surface">
      <summary className="touch-target flex cursor-pointer list-none items-center justify-between gap-2 p-4 [&::-webkit-details-marker]:hidden">
        <h2 className="text-base font-semibold">{title}</h2>
        <span className="flex items-center gap-2 text-sm text-muted">
          {aside}
          <Icon name="back" className="size-5 -rotate-90 transition-transform group-open:rotate-90" />
        </span>
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1 text-sm">
      <dt className="shrink-0 text-subtle">{label}</dt>
      <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

function TaskRow({ task, onOpen }: { task: Task; onOpen: (id: string) => void }) {
  const done = task.status === 'done'
  const steps = task.checklist ?? []
  const stepsDone = steps.filter((s) => s.done).length
  return (
    <li>
      <button type="button" onClick={() => onOpen(task.id)}
        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${done ? 'bg-ground' : 'bg-warn-soft/50'}`}>
      <span
        className={`flex size-5 shrink-0 items-center justify-center rounded-full text-xs ${
          done ? 'text-ok' : task.status === 'in_progress' ? 'border-2 border-warn' : 'border-2 border-warn/70'
        }`}
        aria-hidden="true"
      >
        {done ? '✓' : ''}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{task.title}</span>
        <span className="block text-xs text-subtle">
          {done
            ? `erledigt ${task.done_at ? formatDate(task.done_at).slice(0, 6) : ''}${task.type === 'charge' && task.energy_kwh != null ? ` · ${formatKwh(task.energy_kwh)} geladen${(task.energy_parts?.length ?? 0) > 1 ? ` (${task.energy_parts!.length} Ladevorgänge)` : ''}` : ''}`
            : `${task.status === 'in_progress' ? 'in Arbeit' : 'offen'}${task.due_at ? ` · fällig bis ${formatPickup(task.due_at)}` : ''}`}
        </span>
      </span>
      {steps.length > 0 && <span className="text-xs text-muted">{stepsDone}/{steps.length}</span>}
      </button>
    </li>
  )
}

/** Link-Parameter für den Shuttle-Tag (Versatz in Tagen ab heute, Europe/Berlin) */
function tripDayParam(at: string): string {
  const day = (iso: string | Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
  const diff = Math.round((Date.parse(day(at)) - Date.parse(day(new Date()))) / 86400000)
  return diff === 0 ? '' : `?tag=${diff}`
}

export function VehicleDetailPage() {
  const { id } = useParams()
  const [data, setData] = useState<BookingDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [move, setMove] = useState<'checkout' | 'relocate' | null>(null)
  const [moveNotice, setMoveNotice] = useState<string | null>(null)
  const [openTask, setOpenTask] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [protocols, setProtocols] = useState<ProtocolRow[]>([])
  const [trips, setTrips] = useState<BookingTrip[]>([])
  const [tariff, setTariff] = useState<string | null>(null)
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([])

  const load = useCallback(() => {
    if (!id) return
    getBookingDetail(id).then(setData).catch((e: Error) => setError(e.message))
    listProtocols(id).then(setProtocols).catch(() => undefined)
    loadBookingTrips(id).then(setTrips).catch(() => setTrips([]))
    listWithdrawals(id).then(setWithdrawals).catch(() => setWithdrawals([]))
  }, [id])

  const tariffCode = data?.booking.tariff_code
  useEffect(() => {
    tariffLabel(tariffCode).then(setTariff).catch(() => setTariff(null))
  }, [tariffCode])

  useEffect(load, [load])

  if (error) return <p className="p-6 text-sm text-danger">{error}</p>
  if (!data) return <p className="p-6 text-sm text-muted">Lädt …</p>

  const { booking: b, services, tasks, history, movements } = data
  const keySlot = hasKeySlot(b.location?.code) ? b.location!.code : null
  const relevant = tasks.filter((t) => t.status !== 'cancelled' && t.type !== 'relocate')
  const done = relevant.filter((t) => t.status === 'done').length
  const due = dueCategory(b.end_at)
  const closed = b.status === 'cancelled' || b.status === 'completed'

  const timeline = [
    ...protocols
      .filter((p) => p.status === 'final' && p.finalized_at)
      .map((p) => ({
        at: p.finalized_at!,
        text: `${p.type === 'intake' ? 'Annahmeprotokoll' : 'Übergabeprotokoll'} unterschrieben${p.inspector_name ? ` · ${p.inspector_name}` : ''}`,
        tone: 'bg-ok',
      })),
    ...movements.map((m) => ({
      at: m.moved_at,
      text: !m.to
        ? `Übergeben (${m.from?.code ?? '–'})`
        : m.from
          ? `Umgeparkt: ${m.from.code} → ${m.to.code}${m.reason ? ` · ${m.reason}` : ''}`
          : `Eingelagert ${m.to.code}${m.reason ? ` · ${m.reason}` : ''}`,
      tone: 'bg-accent',
    })),
    ...history.flatMap((h) =>
      Object.entries(h.changed_fields).map(([k, v]) => ({
        at: h.changed_at,
        text: `${describeChange(k, v)} · ${SOURCE_LABEL[h.source] ?? h.source}`,
        tone: k === 'status' ? 'bg-ok' : 'bg-warn',
      })),
    ),
    { at: b.received_at ?? b.created_at, text: `Buchung eingegangen · ${SOURCE_LABEL[b.source] ?? b.source}`, tone: 'bg-muted' },
  ].sort((x, y) => y.at.localeCompare(x.at))

  async function toggleKeyWithCustomer(value: boolean) {
    setBusy(true)
    try {
      await setKeyWithCustomer(b.id, value)
      setData((d) => (d ? { ...d, booking: { ...d.booking, key_with_customer: value } } : d))
      load() // Aufgaben werden storniert bzw. wieder angelegt (seit 0.72.0)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function doConfirmFlag(flag: string) {
    setBusy(true)
    try {
      await confirmImportFlag(b.id, flag)
      load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function doCancel() {
    setBusy(true)
    try {
      await cancelBooking(b.id)
      setConfirmCancel(false)
      load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-screen-2xl flex-col gap-4 p-4 md:p-6">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link to="/fahrzeuge" className="touch-target inline-flex items-center gap-1 text-sm text-subtle">
          <Icon name="back" className="size-5" />
          Buchungen
        </Link>
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="text-2xl font-bold">{b.customer_name || b.company || 'Ohne Namen'}</h1>
            <span className="text-sm whitespace-nowrap text-subtle">
              {formatPickup(b.start_at)} – {formatPickup(b.end_at)}
            </span>
          </div>
          {(b.external_ref || b.portal_ref) && (
            <p className="font-mono text-sm text-subtle">
              {[b.external_ref, b.portal_ref && `Parkos #${b.portal_ref}`].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          {!closed && <Button onClick={() => setConfirmCancel(true)}>Stornieren</Button>}
          {!closed && (
            <Button variant="primary" onClick={() => setEditing(true)}>
              Bearbeiten
            </Button>
          )}
        </div>
      </header>

      {b.import_flags?.includes('plate_unverified') && !closed && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-warn bg-warn-soft px-4 py-3 text-sm text-warn-ink">
          <p className="min-w-0 flex-1">
            Kennzeichen aus der Parkos-Mail nicht eindeutig erkannt: <strong className="font-mono">{b.plate}</strong>.
            Bitte mit dem Fahrzeug bzw. Fahrzeugschein abgleichen.
          </p>
          <div className="flex gap-2">
            <Button onClick={() => setEditing(true)}>Korrigieren</Button>
            <Button variant="primary" disabled={busy} onClick={() => void doConfirmFlag('plate_unverified')}>
              Kennzeichen stimmt
            </Button>
          </div>
        </div>
      )}

      {!closed && (b.import_flags ?? []).some((f) => f !== 'plate_unverified') && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-warn bg-warn-soft px-4 py-2 text-sm text-warn-ink">
          <span className="font-semibold">Import prüfen:</span>
          {b.import_flags.filter((f) => f !== 'plate_unverified').map((f) => (
            <span key={f} className="flex items-center gap-2">
              {IMPORT_FLAG_LABEL[f as ImportFlag] ?? f}
              <button type="button" disabled={busy} onClick={() => void doConfirmFlag(f)}
                className="touch-target rounded-md border border-line-strong bg-surface px-2.5 text-xs font-semibold text-accent disabled:opacity-50">
                Erledigt
              </button>
            </span>
          ))}
        </div>
      )}

      {withdrawals.map((w) => (
        <div key={w.id} className="rounded-xl border border-danger bg-danger-soft px-4 py-3 text-sm text-danger-ink">
          <p>
            <strong>Widerruf eingegangen</strong> am {formatDateTime(w.received_at)} ({w.booking_ref},{' '}
            {w.within_period ? 'innerhalb der 14-Tage-Frist' : 'nach Ablauf der 14-Tage-Frist'}).
            {!closed && ' Buchung prüfen, ggf. stornieren und Zahlung erstatten.'}
          </p>
          {w.reason && <p className="mt-1">Begründung: {w.reason}</p>}
        </div>
      ))}

      {b.notes?.startsWith('⚠') && (
        <p className="rounded-xl border border-warn bg-warn-soft px-4 py-2 text-sm text-warn-ink">
          Kennzeichen aus dem Import nicht eindeutig – bitte prüfen und über „Bearbeiten“ korrigieren.
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="flex flex-col gap-4">
          <Card title="Ort & Schlüssel">
            <div className="grid grid-cols-2 gap-3">
              <div className={`rounded-xl border-2 p-3 ${b.location ? DUE_STYLE[due].tile : 'border-dashed border-line-strong'}`}>
                <div className="text-xs text-subtle">Parkplatz</div>
                <div className={`font-mono text-xl font-bold ${b.location ? DUE_STYLE[due].text : 'text-muted'}`}>
                  {b.location?.code ?? '–'}
                </div>
                <div className="text-xs text-subtle">
                  {b.location ? AREA_LABEL[b.location.area as LocationArea] : 'noch nicht geparkt'}
                </div>
              </div>
              <div className="rounded-xl bg-ground p-3">
                <div className="text-xs text-subtle">Schlüsselfach</div>
                {b.key_with_customer ? (
                  <>
                    <div className="text-base font-bold">Beim Kunden</div>
                    <div className="text-xs text-subtle">Kunde hat den Schlüssel mitgenommen, Fach bleibt leer, keine Aufgaben (Shuttle bleibt)</div>
                  </>
                ) : (
                  <>
                    <div className="font-mono text-xl font-bold">{keySlot ?? '–'}</div>
                    <div className="text-xs text-subtle">
                      {keySlot ? 'Fach = Parkplatz' : b.location ? `Schlüssel beim Fahrzeug, ${whereabouts(b.location.code)}` : 'noch nicht geparkt'}
                    </div>
                  </>
                )}
              </div>
            </div>
            {!closed && (
              <div className="mt-2 flex justify-end">
                <Switch
                  checked={b.key_with_customer}
                  disabled={busy}
                  onChange={(on) => void toggleKeyWithCustomer(on)}
                  label="Kunde hat Schlüssel mitgenommen"
                  ariaLabel="Kunde hat Schlüssel mitgenommen"
                />
              </div>
            )}
            {!closed && (
              <div className="mt-3 flex flex-col gap-2">
                {b.location ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Button onClick={() => setMove('relocate')}>Umparken</Button>
                    <Button variant="primary" onClick={() => setMove('checkout')}>Auschecken</Button>
                  </div>
                ) : (
                  <Link to={`/einchecken?booking=${b.id}`}
                    className="btn-primary touch-target inline-flex items-center justify-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">
                    Parken
                  </Link>
                )}
                {b.location && (
                  <Link to={`/lageplan?platz=${encodeURIComponent(b.location.code)}`} className="text-center text-sm text-accent underline">
                    Bei den Parkplätzen zeigen
                  </Link>
                )}
              </div>
            )}
            {moveNotice && <p className="mt-2 rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok-ink">{moveNotice}</p>}
          </Card>

          <Card title="Leistungen" aside={`${done} von ${relevant.length} erledigt`}>
            <div className="mb-3 h-2 overflow-hidden rounded-full bg-chip">
              <div className="h-full bg-ok" style={{ width: `${relevant.length ? (done / relevant.length) * 100 : 0}%` }} />
            </div>
            <ul className="flex flex-col gap-2">
              {relevant.map((t) => (
                <TaskRow key={t.id} task={t} onOpen={setOpenTask} />
              ))}
            </ul>
            {services.some((s) => !s.is_extra && s.status === 'active' && (s.price_at_booking != null || s.description)) && (
              <dl className="mt-3 border-t border-line pt-2">
                {services
                  .filter((s) => !s.is_extra && s.status === 'active' && (s.price_at_booking != null || s.description))
                  .map((s) => (
                    <Row key={s.id} label={s.service.name}>
                      {[s.description, s.price_at_booking != null && formatMoney(Number(s.price_at_booking))]
                        .filter(Boolean)
                        .join(' · ')}
                    </Row>
                  ))}
              </dl>
            )}
          </Card>

          <ExtraServicesCard bookingId={b.id} services={services} closed={closed} onChanged={load}
            charging={{ kwh: b.charging_kwh ?? null, amount: b.charging_amount ?? null, paidAt: b.charging_paid_at ?? null, method: b.charging_payment_method ?? null }}
            fuel={{ amount: b.fuel_amount ?? null, paidAt: b.fuel_paid_at ?? null, method: b.fuel_payment_method ?? null }} />
        </div>

        <div className="flex flex-col gap-4">
          <Card title="Protokolle">
            <ul className="flex flex-col gap-2 text-sm">
              {(['intake', 'handover'] as const).map((type) => {
                const p = protocols.find((x) => x.type === type)
                const label = type === 'intake' ? 'Annahme' : 'Übergabe'
                const path = `/protokoll/${type === 'intake' ? 'annahme' : 'uebergabe'}/${b.id}`
                const status = p?.status === 'final'
                  ? `abgeschlossen ${formatDateTime(p.finalized_at!)}${p.mileage != null ? ` · ${p.mileage.toLocaleString('de-DE')} km` : ''}`
                  : p
                    ? 'Entwurf – noch nicht unterschrieben'
                    : type === 'intake'
                      ? 'noch nicht erstellt'
                      : `offen · bei Abholung ${formatPickup(b.end_at)}`
                const canStart = !closed || !!p
                return (
                  <li key={type}>
                    {canStart ? (
                      <Link to={path}
                        className={`touch-target flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 hover:bg-ground ${p?.status === 'final' ? 'border-ok/50 bg-ok-soft' : 'border-dashed border-line-strong'}`}>
                        <span>
                          <span className="block font-medium">{label}</span>
                          <span className="block text-xs text-subtle">{status}</span>
                        </span>
                        <span className="text-sm font-semibold text-accent">
                          {p?.status === 'final' ? 'PDF' : p ? 'Fortsetzen' : 'Starten'}
                        </span>
                      </Link>
                    ) : (
                      <div className="rounded-xl border border-dashed border-line-strong px-3 py-2.5">
                        <div className="font-medium">{label}</div>
                        <div className="text-xs text-subtle">{status}</div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </Card>

          <Card title="Buchung">
            <dl className="divide-y divide-line [&>div]:py-2 [&>div:first-child]:pt-0 [&>div:last-child]:pb-0">
              <div>
                <Row label="Fahrzeug">
                  {b.vehicle_model && <>{b.vehicle_model} · </>}
                  <span className="font-mono font-semibold">{b.plate}</span>
                </Row>
                <Row label="Status"><StatusBadge status={b.status} /></Row>
              </div>
              <div>
                <Row label="Zeitraum">
                  {formatDate(b.start_at).slice(0, 6)} – {formatDate(b.end_at)}
                </Row>
                <Row label="Ankunft Parkplatz">{formatPickup(b.start_at)}</Row>
                <Row label={b.return_flight_at ? 'Landung / Abholung' : 'Abholung'}>
                  {b.return_flight_at
                    ? `${formatPickup(b.return_flight_at)} / ${
                        formatDate(b.return_flight_at) === formatDate(b.end_at) ? formatTime(b.end_at) : formatPickup(b.end_at)
                      }`
                    : formatPickup(b.end_at)}
                </Row>
              </div>
              {(trips.length > 0 || b.flight_out || b.flight_return) && (
                <div>
                  {trips.length > 0 && (
                    <Row label={trips.some((t) => t.type === 'pickup_delivery') ? 'Hol- & Bring' : 'Shuttle'}>
                      <span className="flex flex-col">
                        {trips.map((t) => (
                          <Link key={t.passenger_id} to={`/shuttle${tripDayParam(t.scheduled_at)}`} className="text-accent underline-offset-2 hover:underline">
                            {tripLabel(t)}: {formatDate(t.scheduled_at).slice(0, 6)} {formatTime(t.scheduled_at)}{t.type === 'pickup_delivery' ? '' : ` · ${TRANSPORT_TYPE_LABEL[t.type]}`}
                            {t.status !== 'planned' ? ` · ${TRANSPORT_STATUS_LABEL[t.status]}` : ''}
                          </Link>
                        ))}
                      </span>
                    </Row>
                  )}
                  {(b.flight_out || b.flight_return) && (
                    <Row label="Flüge">
                      {[b.flight_out && `Hin ${b.flight_out}`, b.flight_return && `Zurück ${b.flight_return}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </Row>
                  )}
                </div>
              )}
              <div>
                <Row label="Kunde">{b.customer_name}</Row>
                <Row label="Kontakt">{[b.customer_email, b.customer_phone].filter(Boolean).join(' · ') || '–'}</Row>
                <Row label="Personen">{b.persons}</Row>
                {b.customer_language && (
                  <Row label="Sprache">{LANGUAGE_LABEL[b.customer_language] ?? b.customer_language}</Row>
                )}
                <Row label="Parkplatz">{PARKING_TYPE_LABEL[b.parking_type]}</Row>
                {(tariff || b.tariff_code) && <Row label="Tarif">{tariff ?? b.tariff_code}</Row>}
                <Row label="Quelle">{SOURCE_LABEL[b.source] ?? b.source}</Row>
                {b.source === 'carhandling' && (
                  <Row label="Ticket CarHandling">
                    {b.carhandling_checked_out_at
                      ? `ausgecheckt ${formatDateTime(b.carhandling_checked_out_at)}`
                      : b.carhandling_checked_in_at
                        ? `angenommen ${formatDateTime(b.carhandling_checked_in_at)}`
                        : 'noch nicht angenommen'}
                  </Row>
                )}
                <Row label="Zahlung"><PaymentInfo booking={b} onChanged={load} /></Row>
              </div>
              {(b.notes || b.carhandling_note || (b.external_notes && b.external_notes !== b.notes)) && (
                <div>
                  {b.notes && <Row label="Notizen"><span className="whitespace-pre-line">{b.notes}</span></Row>}
                  {/* Team hat die Notiz geändert: aktueller Text aus dem Rechner bleibt sichtbar (seit 0.54.0) */}
                  {b.external_notes && b.external_notes !== b.notes && (
                    <Row label="Angaben im Rechner"><span className="whitespace-pre-line">{b.external_notes}</span></Row>
                  )}
                  {b.carhandling_note && (
                    <Row label="Notiz im Rechner"><span className="whitespace-pre-line">{b.carhandling_note}</span></Row>
                  )}
                </div>
              )}
            </dl>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          {b.status !== 'cancelled' && (
            <Card title="QR-Code">
              <BookingQrPanel booking={b} />
            </Card>
          )}
        </div>
      </div>

      <CollapsibleCard title="Verlauf" aside={`${timeline.length} Einträge`}>
        <ol className="flex flex-col gap-2.5">
          {timeline.map((e, i) => (
            <li key={i} className="flex gap-2.5 text-sm">
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${e.tone}`} aria-hidden="true" />
              <span>
                <span className="block">{e.text}</span>
                <span className="block text-xs text-muted">{formatDateTime(e.at)}</span>
              </span>
            </li>
          ))}
        </ol>
      </CollapsibleCard>

      {editing && (
        <BookingFormDialog
          initial={formFromBooking(
            b,
            services.map((s) => ({
              code: s.service.code,
              is_default: s.service.is_default,
              price_at_booking: s.price_at_booking,
              description: s.description,
              status: s.status,
            })),
          )}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false)
            load()
          }}
        />
      )}
      {openTask && <TaskSheet taskId={openTask} onClose={() => setOpenTask(null)} onChanged={load} />}
      {move && (
        <MoveDialog
          bookingId={b.id}
          plate={b.plate}
          fromCode={b.location?.code ?? null}
          mode={move}
          onClose={() => setMove(null)}
          onDone={(res) => {
            setMove(null)
            setMoveNotice(`${res.from ?? '–'} → ${res.to ?? 'übergeben'}`)
            load()
          }}
        />
      )}
      {confirmCancel && (
        <Dialog
          title="Buchung stornieren?"
          onClose={() => setConfirmCancel(false)}
          footer={
            <>
              <Button onClick={() => setConfirmCancel(false)}>Abbrechen</Button>
              <Button variant="danger" disabled={busy} onClick={() => void doCancel()}>
                Stornieren
              </Button>
            </>
          }
        >
          <p className="text-sm">
            Die Buchung <strong>{b.plate}</strong> wird auf „storniert“ gesetzt, offene Aufgaben werden storniert. Es wird
            nichts gelöscht; die Buchung bleibt in der Historie sichtbar.
          </p>
        </Dialog>
      )}
    </div>
  )
}
