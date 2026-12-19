import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { IMPORT_FLAG_LABEL, type ImportFlag } from '../booking-adapters'
import { BookingFormDialog } from '../components/bookings/BookingFormDialog'
import { ImportDialog } from '../components/bookings/ImportDialog'
import { ImportReviewDialog } from '../components/bookings/ImportReviewDialog'
import { InquiriesDialog } from '../components/bookings/InquiriesDialog'
import { ParkosImportDialog } from '../components/bookings/ParkosImportDialog'
import { countOpenImports } from '../lib/imports'
import { CARHANDLING_SOURCE, countNewInquiries, LANDING_SOURCE } from '../lib/landing'
import { Icon } from '../components/Icon'
import { Button, PaymentBadge, StatusBadge } from '../components/ui'
import { formatDate } from '../lib/format'
import { displayPaymentStatus, handoverPaymentBlocked } from '../lib/warnings'
import { reportPendingCheckinsOnce } from '../lib/ticket'
import {
  berlinDayStart,
  countByChip,
  isOverdue,
  LIST_CHIPS,
  listBookings,
  type ArrivalGroup,
  type BookingCursor,
  type BookingPeriod,
  requestPendingBookingRefsOnce,
  type BookingListItem,
  type ListChip,
  type TaskChip,
} from '../lib/bookings'
import { DUE_LEGEND, DUE_STYLE, dueCategory, type DueCategory, formatPeriod, formatPickup } from '../lib/due'
import { hasKeySlot, whereabouts } from '../lib/siteplan'

/** "Aufbereitung innen" → "Innen" (kompakte Chips wie im Klick-Prototyp) */
function shortTitle(title: string | null): string {
  const t = (title ?? '').replace(/^Aufbereitung\s+/, '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function ServiceChips({ chips }: { chips: TaskChip[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {chips.map((c, i) => {
        const done = c.status === 'done'
        const cls = done
          ? 'bg-ok-soft text-ok-ink'
          : c.is_default
            ? 'bg-chip text-subtle'
            : 'bg-warn-soft text-warn-ink'
        return (
          <span key={i} className={`rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${cls}`}>
            {shortTitle(c.title)}
            {done && ' ✓'}
          </span>
        )
      })}
    </div>
  )
}

function PickupCell({ b }: { b: BookingListItem }) {
  const due = dueCategory(b.end_at)
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap" title={`Abholung ${DUE_LEGEND[due]}`}>
      <span className={`size-2.5 rounded-sm ${DUE_STYLE[due].dot}`} aria-hidden="true" />
      {formatPickup(b.end_at)}
    </span>
  )
}

/** Legende zu den Farben in Spalte „Abholung“ bzw. am Kartenrand */
function DueLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-subtle">
      <span className="font-semibold">Abholung:</span>
      {(Object.keys(DUE_LEGEND) as DueCategory[]).map((c) => (
        <span key={c} className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className={`size-2.5 rounded-sm ${DUE_STYLE[c].dot}`} aria-hidden="true" />
          {DUE_LEGEND[c]}
        </span>
      ))}
    </p>
  )
}

/** Buchung angelegt, Fahrzeug aber noch nicht auf dem Gelände (Status „Gebucht“). */
function notArrived(b: BookingListItem): boolean {
  return b.status === 'booked'
}

/** Herkunft als Chip neben dem Kennzeichen; „manual“ = in der App angelegt (Telefonbuchung) */
const SOURCE_CHIP: Record<string, string> = {
  manual: 'Telefon',
  parkos: 'Parkos',
  [LANDING_SOURCE]: 'Website',
  [CARHANDLING_SOURCE]: 'Rechner',
}

/** Herkunft für den Chip: Parkos-Buchungen, die über den Rechner kommen, bleiben „Parkos“ */
function sourceLabel(b: BookingListItem): string | undefined {
  return b.portal_ref ? 'Parkos' : SOURCE_CHIP[b.source]
}

/** Kundenname (bzw. Firma) oben in Zeile und Karte */
function CustomerName({ b }: { b: BookingListItem }) {
  return <span className="font-semibold">{b.customer_name || b.company || 'Ohne Namen'}</span>
}

/** Buchungsnummer (und ggf. Parkos-Nummer) klein unter dem Namen */
function BookingRef({ b }: { b: BookingListItem }) {
  if (!b.external_ref && !b.portal_ref) return null
  return (
    <span className="block truncate font-mono text-[11px] text-muted">
      {[b.external_ref, b.portal_ref && `Parkos #${b.portal_ref}`].filter(Boolean).join(' · ')}
    </span>
  )
}

/** Kleine Hinweise neben dem Kennzeichen: noch nicht angekommen, Portal-Quelle und offene Import-Prüfung */
function SourceBadges({ b, hidePending = false, showPayment = false }: { b: BookingListItem; hidePending?: boolean; showPayment?: boolean }) {
  const flags = b.import_flags ?? []
  return (
    <>
      {/* Shuttle bzw. Hol-/Bring-Service (seit 0.64.0) */}
      {b.return_mode === 'shuttle' && (
        <span title="Shuttle zum und vom Terminal" className="ml-1.5 rounded bg-chip px-1.5 py-0.5 align-middle text-[10px] font-semibold text-ink">
          Shuttle{b.persons ? ` · ${b.persons} P.` : ''}
        </span>
      )}
      {b.return_mode === 'pickup_delivery' && (
        <span title="Übernahme und Rückgabe am Terminal" className="ml-1.5 rounded bg-chip px-1.5 py-0.5 align-middle text-[10px] font-semibold text-ink">
          Hol-/Bring
        </span>
      )}
      {/* Karten (Smartphone/iPad) haben keine Zahlungs-Spalte: offene Zahlung hier zeigen (seit 0.63.0) */}
      {showPayment && b.status !== 'cancelled' && handoverPaymentBlocked(b) && (
        <span
          title="Übergabe erst nach der Zahlung möglich"
          className="ml-1.5 rounded bg-danger-soft px-1.5 py-0.5 align-middle text-[10px] font-semibold text-danger-ink"
        >
          Zahlung offen
        </span>
      )}
      {isOverdue(b) && (
        <span
          title="Abholung laut Buchung vorbei, Rückgabe-Protokoll fehlt"
          className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-danger-soft px-1.5 py-0.5 align-middle text-[10px] font-semibold text-danger-ink"
        >
          <Icon name="warning" className="size-3" />
          Rückgabe offen
        </span>
      )}
      {notArrived(b) && !hidePending && (
        <span
          title={`Ankunft ${formatPickup(b.start_at)}`}
          className="ml-1.5 rounded border border-dashed border-line-strong bg-ground px-1.5 py-0.5 align-middle text-[10px] font-semibold text-subtle"
        >
          noch nicht da
        </span>
      )}
      {sourceLabel(b) && (
        <span className="ml-1.5 rounded bg-accent-soft px-1.5 py-0.5 align-middle text-[10px] font-semibold text-accent-dark">
          {sourceLabel(b)}
        </span>
      )}
      {flags.length > 0 && (
        <span
          title={flags.map((f) => IMPORT_FLAG_LABEL[f as ImportFlag] ?? f).join(', ')}
          className="ml-1 rounded bg-warn-soft px-1.5 py-0.5 align-middle text-[10px] font-semibold text-warn-ink"
        >
          prüfen
        </span>
      )}
    </>
  )
}

/** Stellplatz/Fach in der Liste; reservierte Plätze noch nicht angekommener Fahrzeuge nur im Detail. */
function locationOf(b: BookingListItem): string | null {
  return notArrived(b) ? null : b.location_code
}

function VehicleRow({ b, hidePending, onOpen }: { b: BookingListItem; hidePending?: boolean; onOpen: () => void }) {
  const code = locationOf(b)
  return (
    <tr
      onClick={onOpen}
      className={`cursor-pointer border-t border-line first:border-0 hover:bg-ground/60 ${isOverdue(b) ? 'bg-danger-soft/40' : ''}`}
    >
      <td className="px-4 py-3">
        <CustomerName b={b} />
        <SourceBadges b={b} hidePending={hidePending} />
        <BookingRef b={b} />
      </td>
      <td className="px-3 py-3">
        <span className="block">{b.vehicle_model ?? '–'}</span>
        <span className="block font-mono text-xs font-semibold whitespace-nowrap text-subtle">{b.plate}</span>
      </td>
      <td className="px-3 py-3">
        {hasKeySlot(code) ? (
          <>
            <span className="block font-mono font-semibold whitespace-nowrap">{code}</span>
            {b.key_with_customer && <span className="block text-xs text-subtle">Schlüssel beim Kunden</span>}
          </>
        ) : code ? (
          <span className="whitespace-nowrap">{whereabouts(code)} <span className="font-mono text-xs text-muted">{code}</span></span>
        ) : (
          '–'
        )}
      </td>
      <td className="px-3 py-3 whitespace-nowrap">{formatPeriod(b.start_at, b.end_at)}</td>
      <td className="px-3 py-3"><PickupCell b={b} /></td>
      <td className="px-3 py-3"><ServiceChips chips={b.task_chips} /></td>
      <td className="px-3 py-3"><PaymentBadge status={displayPaymentStatus(b)} /></td>
      <td className="px-3 py-3"><StatusBadge status={b.status} /></td>
    </tr>
  )
}

function VehicleCard({ b, hidePending, onOpen }: { b: BookingListItem; hidePending?: boolean; onOpen: () => void }) {
  const due = dueCategory(b.end_at)
  const pending = notArrived(b)
  const late = pending && Date.parse(b.start_at) < Date.now()
  const overdue = isOverdue(b)
  const code = locationOf(b)
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={`flex w-full gap-3 rounded-2xl border p-3 text-left ${
          pending
            ? 'border-dashed border-line-strong bg-surface/60'
            : overdue
              ? 'border-danger bg-surface'
              : 'border-line bg-surface'
        }`}
      >
        <span
          className={`w-1.5 shrink-0 rounded-full ${DUE_STYLE[due].bar} ${pending ? 'opacity-30' : ''}`}
          aria-hidden="true"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-baseline justify-between gap-2">
            <span className="min-w-0">
              <span className="text-base">
                <CustomerName b={b} />
              </span>
              <SourceBadges b={b} hidePending={hidePending} showPayment />
            </span>
            <span className="text-right text-sm text-subtle">
              {hasKeySlot(code) ? code : code ? whereabouts(code) : ''}
              {code && b.key_with_customer && <span className="block text-xs">Schlüssel beim Kunden</span>}
            </span>
          </span>
          <BookingRef b={b} />
          <span className="truncate text-sm text-subtle">
            {b.vehicle_model && <>{b.vehicle_model} · </>}
            <span className="font-mono font-semibold text-ink">{b.plate}</span>
          </span>
          {pending && (
            <span className={`text-sm font-semibold ${late ? 'text-warn' : 'text-accent-dark'}`}>
              Ankunft {formatPickup(b.start_at)}
              {late && ' – überfällig'}
            </span>
          )}
          <span className="flex items-baseline justify-between gap-2 text-sm">
            <span className={`font-semibold ${overdue ? 'text-danger' : ''}`}>
              Abholung {formatPickup(b.end_at)}
              {overdue && ' – vorbei'}
            </span>
            {b.status === 'cancelled' ? (
              <span className="text-danger">storniert</span>
            ) : b.open_task_count > 0 ? (
              <span className="text-warn">{b.open_task_count} offen</span>
            ) : (
              <span className="text-ok">fertig</span>
            )}
          </span>
        </span>
      </button>
    </li>
  )
}

/** Gleiche Spaltenbreiten in allen Abschnitten, damit die Tabellen untereinander fluchten */
const TABLE_HEAD = (
  <>
    <colgroup>
      {['26%', '14%', '11%', '10%', '11%', '12%', '8%', '8%'].map((w, i) => (
        <col key={i} style={{ width: w }} />
      ))}
    </colgroup>
    <thead className="border-b border-line bg-ground/60 text-xs font-semibold text-subtle">
      <tr>
        <th className="px-4 py-2.5">Kunde / Buchung</th>
        <th className="px-3 py-2.5">Fahrzeug / Kennzeichen</th>
        <th className="px-3 py-2.5">Parkplatz / Fach</th>
        <th className="px-3 py-2.5">Zeitraum</th>
        <th className="px-3 py-2.5">Abholung</th>
        <th className="px-3 py-2.5">Leistungen</th>
        <th className="px-3 py-2.5">Zahlung</th>
        <th className="px-3 py-2.5">Status</th>
      </tr>
    </thead>
  </>
)

/** Feine Trennlinie mit Überschrift zwischen den Abschnitten von „Alle“ */
/** „heute“, „morgen“, „am 21.12.“ oder „19.12. bis 25.12.“ */
function rangeLabel(from: string, to: string): string {
  const last = new Date(Date.parse(to) - 1)
  const a = formatDate(from).slice(0, 6)
  const b = formatDate(last).slice(0, 6)
  if (a !== b) return `${a} bis ${b}`
  if (from === berlinDayStart(0)) return 'heute'
  if (from === berlinDayStart(1)) return 'morgen'
  return `am ${a}`
}

/** URL-Parameter der Zeitraum-Filter aus der Übersicht */
const RANGE_PARAM = {
  pickup: { from: 'abholung_von', to: 'abholung_bis' },
  arrival: { from: 'ankunft_von', to: 'ankunft_bis' },
} as const

function SectionDivider({ label, count, attention = false }: { label: string; count: number | null; attention?: boolean }) {
  const line = attention ? 'bg-danger/40' : 'bg-line-strong'
  return (
    <div className="flex items-center gap-3 pt-3 pb-1" role="separator">
      <span className={`h-px flex-1 ${line}`} aria-hidden="true" />
      <span
        className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${attention ? 'text-danger' : 'text-subtle'}`}
      >
        {attention && <Icon name="warning" className="size-3.5" />}
        {label}
        {count !== null && ` · ${count}`}
      </span>
      <span className={`h-px flex-1 ${line}`} aria-hidden="true" />
    </div>
  )
}

interface Section {
  items: BookingListItem[]
  next: BookingCursor | null
  loading: boolean
  load: (cursor: BookingCursor | null) => Promise<void>
}

/** Lädt eine Liste (bzw. einen Abschnitt von „Alle“) mit eigener Paginierung. */
function useSection(
  search: string,
  chip: ListChip,
  arrival: ArrivalGroup | undefined,
  enabled: boolean,
  onError: (msg: string | null) => void,
  period?: BookingPeriod | null,
): Section {
  const [items, setItems] = useState<BookingListItem[]>([])
  const [next, setNext] = useState<BookingCursor | null>(null)
  const [loading, setLoading] = useState(false)
  const requestId = useRef(0)

  const load = useCallback(
    async (cursor: BookingCursor | null) => {
      const id = ++requestId.current
      if (!enabled) {
        setItems([])
        setNext(null)
        setLoading(false)
        return
      }
      setLoading(true)
      try {
        const page = await listBookings({ search, chip, arrival, period: period ?? undefined }, cursor)
        if (id !== requestId.current) return
        setItems((prev) => (cursor ? [...prev, ...page.items] : page.items))
        setNext(page.next)
      } catch (e) {
        if (id === requestId.current) onError((e as Error).message)
      } finally {
        if (id === requestId.current) setLoading(false)
      }
    },
    [search, chip, arrival, enabled, onError, period],
  )
  return { items, next, loading, load }
}

function SectionList({
  section,
  hidePending,
  dashed,
  onOpen,
}: {
  section: Section
  hidePending?: boolean
  dashed?: boolean
  onOpen: (id: string) => void
}) {
  const { items, next, loading, load } = section
  return (
    <>
      {items.length > 0 && (
        <>
          {/* Desktop mit Maus: Tabelle */}
          <div
            className={`hidden overflow-hidden rounded-2xl border bg-surface pointer-fine:md:block ${
              dashed ? 'border-dashed border-line-strong' : 'border-line'
            }`}
          >
            <table className="w-full table-fixed text-left text-sm">
              {TABLE_HEAD}
              <tbody>
                {items.map((b) => (
                  <VehicleRow key={b.id} b={b} hidePending={hidePending} onOpen={() => onOpen(b.id)} />
                ))}
              </tbody>
            </table>
          </div>
          {/* Smartphone und iPad (Touch): Karten mit Farbbalken nach Abholdatum, einspaltig */}
          <ul className="flex flex-col gap-2 pointer-fine:md:hidden">
            {items.map((b) => (
              <VehicleCard key={b.id} b={b} hidePending={hidePending} onOpen={() => onOpen(b.id)} />
            ))}
          </ul>
        </>
      )}
      {(loading || next) && (
        <div className="p-2 text-center">
          {loading ? (
            <span className="text-sm text-muted">Lädt …</span>
          ) : (
            <Button onClick={() => void load(next)}>Weitere laden</Button>
          )}
        </div>
      )}
    </>
  )
}

export function VehiclesPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [params, setParams] = useSearchParams()
  const [chip, setChipState] = useState<ListChip>(() => {
    const f = params.get('filter')
    return LIST_CHIPS.some(([c]) => c === f) ? (f as ListChip) : 'all'
  })
  // Aus der Übersicht: Abholungen (?abholung_von=…&abholung_bis=…) oder Ankünfte (?ankunft_von=…&ankunft_bis=…)
  // im gewählten Zeitraum; Erledigtes (schon übergeben bzw. schon angekommen) steht unten
  const range = useMemo(() => {
    for (const kind of ['pickup', 'arrival'] as const) {
      const from = params.get(RANGE_PARAM[kind].from)
      const to = params.get(RANGE_PARAM[kind].to)
      if (from && to) return { kind, from, to }
    }
    return null
  }, [params])
  const openPeriod = useMemo(() => (range ? { ...range, done: false } : null), [range])
  const donePeriod = useMemo(() => (range ? { ...range, done: true } : null), [range])
  const pickup = range
  const clearPickup = () =>
    setParams((p) => {
      for (const k of Object.values(RANGE_PARAM)) {
        p.delete(k.from)
        p.delete(k.to)
      }
      return p
    }, { replace: true })
  const setChip = (c: ListChip) => {
    if (range) clearPickup()
    setChipState(c)
  }
  const [counts, setCounts] = useState<Partial<Record<ListChip, number>>>({})
  const [error, setError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'new' | 'import' | 'parkos' | 'review' | 'inquiries' | null>(null)
  const [openImports, setOpenImports] = useState(0)
  const [newInquiries, setNewInquiries] = useState(0)
  // „Alle“ ist in drei Abschnitte geteilt: Rückgabe offen · vor Ort · noch nicht angekommen
  const split = chip === 'all' && !pickup
  const overdue = useSection(debounced, chip, 'overdue', split, setError)
  // Filter „Gebucht“ nach Ankunft sortieren, alle anderen nach Abholung
  const mainArrival: ArrivalGroup | undefined = split ? 'on_site' : chip === 'expected' ? 'expected' : undefined
  const main = useSection(debounced, chip, mainArrival, true, setError, openPeriod)
  const done = useSection(debounced, chip, undefined, !!range, setError, donePeriod)
  const expected = useSection(debounced, chip, 'expected', split, setError)
  const loadOverdue = overdue.load
  const loadMain = main.load
  const loadExpected = expected.load
  const loadDone = done.load

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 250)
    return () => clearTimeout(t)
  }, [search])

  const reload = useCallback(() => {
    setError(null)
    void loadOverdue(null)
    void loadMain(null)
    void loadExpected(null)
    void loadDone(null)
    countByChip(debounced)
      .then(setCounts)
      .catch(() => undefined)
    countOpenImports()
      .then(setOpenImports)
      .catch(() => undefined)
    countNewInquiries()
      .then(setNewInquiries)
      .catch(() => undefined)
  }, [loadOverdue, loadMain, loadExpected, loadDone, debounced])

  useEffect(() => {
    reload()
  }, [reload])

  // Telefonbuchungen ohne Buchungsnummer und ausstehende Annahme-/Rückgabe-Meldungen:
  // einmal je Sitzung bei CarHandling nachholen
  useEffect(() => {
    void requestPendingBookingRefsOnce().then((n) => {
      if (n > 0) reload()
    })
    void reportPendingCheckinsOnce()
  }, [])

  const open = (id: string) => navigate(`/fahrzeuge/${id}`)
  const anyLoading = overdue.loading || main.loading || expected.loading || done.loading
  const arrivals = range?.kind === 'arrival'

  return (
    <div className="mx-auto flex max-w-screen-2xl flex-col gap-3 p-4 md:p-6">
      {/* Aus der Übersicht (Ankünfte/Abholungen): eigene, ruhige Ansicht ohne Suche, Knöpfe und Filter-Chips (seit 0.78.0) */}
      {!pickup && (<>
      <div className="flex flex-col gap-2 md:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Suche</span>
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kennzeichen, Kunde oder Buchungsnummer"
            className="touch-target w-full rounded-xl border border-line-strong bg-surface py-2 pr-3 pl-10 text-base md:text-sm"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {openImports > 0 && (
            <Button className="flex-1 border-warn bg-warn-soft text-warn-ink md:flex-none" onClick={() => setDialog('review')}>
              {openImports} prüfen
            </Button>
          )}
          <Button
            className={`flex-1 md:flex-none ${newInquiries > 0 ? 'border-warn bg-warn-soft text-warn-ink' : ''}`}
            onClick={() => setDialog('inquiries')}
          >
            Anfragen{newInquiries > 0 && ` (${newInquiries} neu)`}
          </Button>
          <Button className="flex-1 md:flex-none" onClick={() => setDialog('parkos')}>
            Parkos-Mail
          </Button>
          <Button className="flex-1 md:flex-none" onClick={() => setDialog('import')}>
            <span className="md:hidden">Excel</span>
            <span className="hidden md:inline">Excel/CSV</span>
          </Button>
          <Button variant="primary" className="flex-1 md:flex-none" onClick={() => setDialog('new')}>
            + <span className="md:hidden">Buchung</span>
            <span className="hidden md:inline">Buchung anlegen</span>
          </Button>
        </div>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Filter">
        {LIST_CHIPS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setChip(value)}
            className={`touch-target shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium whitespace-nowrap ${
              chip === value && !pickup
                ? 'border-ink bg-ink text-white'
                : value === 'overdue' && (counts.overdue ?? 0) > 0
                  ? 'border-danger bg-danger-soft text-danger-ink'
                  : 'border-line-strong bg-surface text-ink'
            }`}
          >
            {value === 'overdue' && (counts.overdue ?? 0) > 0 && <Icon name="warning" className="mr-1 inline size-4 align-[-2px]" />}
            {label}
            {counts[value] !== undefined && <span className="ml-1.5 opacity-70">{counts[value]}</span>}
          </button>
        ))}
      </div>
      </>)}

      {pickup && (
        // Neutral (nicht Akzentfarbe): im Website-Look ist der Akzent rot und wirkte wie eine Fehlermeldung
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => navigate('/')} className="touch-target flex items-center justify-center rounded-lg hover:bg-chip" aria-label="Zurück zur Übersicht">
            <Icon name="back" />
          </button>
          <h1 className="text-xl font-semibold tracking-tight">
            {arrivals ? 'Ankünfte' : 'Abholungen'} {rangeLabel(pickup.from, pickup.to)}
          </h1>
          <button type="button" onClick={clearPickup} className="touch-target ml-auto rounded-lg px-2 text-sm text-subtle underline hover:text-ink">
            Alle Buchungen
          </button>
        </div>
      )}

      <DueLegend />

      {error && <p className="text-sm text-danger">{error}</p>}

      {split && overdue.items.length > 0 && (
        <>
          <SectionDivider label="Abholung vorbei – Rückgabe offen" count={overdue.next ? null : overdue.items.length} attention />
          <SectionList section={overdue} onOpen={open} />
        </>
      )}

      {split && overdue.items.length > 0 && main.items.length > 0 && <SectionDivider label="Vor Ort" count={null} />}
      {range && main.items.length > 0 && done.items.length > 0 && (
        <SectionDivider label={arrivals ? 'Noch nicht angekommen' : 'Noch nicht übergeben'} count={main.next ? null : main.items.length} />
      )}
      <SectionList section={main} hidePending={chip === 'expected' || arrivals} dashed={chip === 'expected' || arrivals} onOpen={open} />

      {range && done.items.length > 0 && (
        <>
          <SectionDivider label={arrivals ? 'Schon angekommen' : 'Schon übergeben'} count={done.next ? null : done.items.length} />
          <div className="opacity-70">
            <SectionList section={done} onOpen={open} />
          </div>
        </>
      )}

      {!anyLoading && main.items.length + overdue.items.length + expected.items.length + done.items.length === 0 && (
        <p className="rounded-2xl border border-line bg-surface px-4 py-8 text-center text-sm text-muted">
          Keine Buchungen gefunden.
        </p>
      )}

      {split && expected.items.length > 0 && (
        <>
          <SectionDivider label="Gebucht – noch nicht angekommen" count={expected.next ? null : expected.items.length} />
          <SectionList section={expected} hidePending dashed onOpen={open} />
        </>
      )}

      {dialog === 'new' && <BookingFormDialog onClose={() => setDialog(null)} onSaved={(id) => navigate(`/fahrzeuge/${id}`)} />}
      {dialog === 'import' && <ImportDialog onClose={() => setDialog(null)} onDone={reload} />}
      {dialog === 'parkos' && <ParkosImportDialog onClose={() => setDialog(null)} onDone={reload} />}
      {dialog === 'review' && <ImportReviewDialog onClose={() => setDialog(null)} onChanged={reload} />}
      {dialog === 'inquiries' && <InquiriesDialog onClose={() => setDialog(null)} onChanged={reload} />}
    </div>
  )
}
