import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import { PlacePicker } from '../components/siteplan/PlacePicker'
import { zoneOfSlot, type MapZone } from '../lib/siteMap'
import { Button, ErrorList, TextInput } from '../components/ui'
import { formatPickup } from '../lib/due'
import { formatDate, formatTime } from '../lib/format'
import { useAuth } from '../lib/auth'
import { intakeShuttle, loadBookingTrips, startShuttle, TRANSPORT_STATUS_LABEL, TRANSPORT_TYPE_LABEL, type BookingTrip } from '../lib/transport'
import { getProtocol } from '../lib/protocols'
import {
  getCheckinCandidate,
  keyHint,
  lockedMessage,
  listCheckinCandidates,
  loadBoard,
  moveVehicle,
  needsConfirm,
  recommendedSuggestion,
  subscribeBoard,
  suggestLocations,
  type BoardSlot,
  type CheckinCandidate,
  type Suggestion,
} from '../lib/siteplan'
import { useUpdateBlocker } from '../lib/update/updateGuard'
import { PARKING_TYPE_LABEL } from '../types/domain'

type Step = 'vehicle' | 'protocol' | 'place'

type IntakeState = 'none' | 'draft' | 'final' | null

function Stepper({ step, intake, shuttle }: { step: Step; intake: IntakeState; shuttle: boolean }) {
  const items: [string, boolean, boolean][] = [
    ['Protokoll', step === 'protocol', intake === 'final'],
    ['Platz wählen', step === 'place', false],
  ]
  // Mit Shuttle zum Flughafen: dritter Schritt nach dem Parken (seit 0.67.0)
  if (shuttle) items.push(['Shuttle starten', false, false])
  return (
    <ol className="hidden items-center gap-4 text-sm lg:flex">
      {items.map(([label, active, done]) => (
        <li key={label} className={`flex items-center gap-2 ${active ? 'font-semibold' : 'text-muted'}`}>
          <span className={`flex size-6 items-center justify-center rounded-full text-xs ${done ? 'bg-ok text-white' : active ? 'bg-accent text-white' : 'bg-chip'}`}>
            {done ? '✓' : active ? '•' : ''}
          </span>
          {label}
        </li>
      ))}
    </ol>
  )
}

export function CheckinPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const [booking, setBooking] = useState<CheckinCandidate | null>(null)
  const [candidates, setCandidates] = useState<CheckinCandidate[]>([])
  const [search, setSearch] = useState('')
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [chosen, setChosen] = useState<string | null>(params.get('platz'))
  const [errors, setErrors] = useState<string[]>([])
  const [warnings, setWarnings] = useState<string[] | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [intake, setIntake] = useState<IntakeState>(null)
  const [board, setBoard] = useState<BoardSlot[]>([])
  // offene Zone der Geländekarte bei der Platzwahl (null = Karte)
  const [zone, setZone] = useState<MapZone | null>(null)
  const { profile } = useAuth()
  // Offene Hinfahrt zum Flughafen dieser Buchung (Schritt „Shuttle starten“ nach dem Parken)
  const [shuttle, setShuttle] = useState<BookingTrip | null>(null)
  const [parked, setParked] = useState(false)

  // Einchecken erst nach abgeschlossenem (unterschriebenem) Annahmeprotokoll
  const step: Step = !booking ? 'vehicle' : intake === 'final' ? 'place' : 'protocol'
  useUpdateBlocker(step === 'place' && !warnings, 'Parken')
  // Gescannter bzw. vorgegebener Stellplatz: geht mit ins Protokoll und kommt danach zurück
  const slotParam = params.get('platz')
  const protocolPath = booking
    ? `/protokoll/annahme/${booking.id}${slotParam ? `?platz=${encodeURIComponent(slotParam)}` : ''}`
    : ''

  // Annahmeprotokoll der gewählten Buchung
  useEffect(() => {
    setIntake(null)
    if (!booking) return
    getProtocol(booking.id, 'intake')
      .then((p) => setIntake(p ? p.status : 'none'))
      .catch((e: Error) => {
        setIntake(null)
        setErrors([`Annahmeprotokoll konnte nicht geprüft werden: ${e.message}`])
      })
  }, [booking])

  useEffect(() => {
    setShuttle(null)
    if (!booking) return
    let cancelled = false
    loadBookingTrips(booking.id)
      .then((trips) => !cancelled && setShuttle(intakeShuttle(trips)))
      .catch(() => undefined) // Shuttle-Schritt ist optional
    return () => {
      cancelled = true
    }
  }, [booking])

  async function startTrip() {
    if (!shuttle) return
    setBusy(true)
    setErrors([])
    try {
      await startShuttle(shuttle, profile?.id ?? null)
      navigate(`/shuttle?ansicht=fahrer&fahrt=${shuttle.job_id}`)
    } catch (e) {
      setErrors([(e as Error).message])
    } finally {
      setBusy(false)
    }
  }

  // Buchung aus URL übernehmen
  useEffect(() => {
    const id = params.get('booking')
    if (id) getCheckinCandidate(id).then((b) => b && setBooking(b)).catch((e: Error) => setErrors([e.message]))
  }, [params])

  useEffect(() => {
    if (booking) return
    const t = setTimeout(() => {
      listCheckinCandidates(search).then(setCandidates).catch((e: Error) => setErrors([e.message]))
    }, 200)
    return () => clearTimeout(t)
  }, [search, booking])

  // Platzvorschläge sofort nach der Fahrzeugwahl laden
  useEffect(() => {
    if (!booking) return
    let cancelled = false
    suggestLocations(booking)
      .then((list) => {
        if (cancelled) return
        setSuggestions(list)
        setChosen((c) => c ?? recommendedSuggestion(list)?.code ?? null)
      })
      .catch((e: Error) => !cancelled && setErrors([e.message]))
    return () => {
      cancelled = true
    }
  }, [booking])

  // Lageplan für die Platzwahl (live)
  useEffect(() => {
    if (!booking) return
    const reload = () => loadBoard().then(setBoard).catch((e: Error) => setErrors([e.message]))
    reload()
    return subscribeBoard(reload)
  }, [booking])

  const boardReady = board.length > 0
  // Neues Fahrzeug: mit der Karte beginnen; sobald ein Platz vorausgewählt ist (Vorschlag oder ?platz=),
  // einmal dessen Zone öffnen. Danach entscheidet der Nutzer (← Karte), nicht jedes Live-Update.
  const autoZoneFor = useRef<string | null>(null)
  useEffect(() => {
    setZone(null)
  }, [booking?.id])
  useEffect(() => {
    if (!booking || !boardReady || !chosen || autoZoneFor.current === booking.id) return
    const slot = board.find((b) => b.code === chosen)
    if (!slot) return
    autoZoneFor.current = booking.id
    setZone(zoneOfSlot(slot, board) ?? null)
  }, [booking, boardReady, chosen, board])

  // Vorgeschlagenes Feld einmal in den sichtbaren Bereich holen (Smartphone: Plan ist lang)
  const [scrolledFor, setScrolledFor] = useState<string | null>(null)
  useEffect(() => {
    if (!booking || !boardReady || !chosen || scrolledFor === booking.id) return
    const t = setTimeout(() => {
      // Halle gibt es doppelt (Tablet-Tabelle und Smartphone-Liste): das sichtbare Feld nehmen
      const tiles = [...document.querySelectorAll<HTMLElement>(`[aria-label^="${CSS.escape(chosen)} "]`)]
      tiles.find((el) => el.offsetParent !== null)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      setScrolledFor(booking.id)
    }, 100)
    return () => clearTimeout(t)
  }, [booking, boardReady, chosen, scrolledFor, zone])

  const chosenSlot = chosen ? board.find((b) => b.code === chosen) ?? null : null
  const chosenSuggestion = chosen ? suggestions.find((x) => x.code === chosen) ?? null : null

  // Platz trotz Fahrzeug darunter gewählt (bestätigt)
  const [forcedCode, setForcedCode] = useState<string | null>(null)

  function pick(slot: BoardSlot) {
    setErrors([])
    const sug = suggestions.find((x) => x.code === slot.code)
    if (slot.occupancy >= slot.capacity) setErrors([`${slot.code} ist belegt${slot.plate ? ` (${slot.plate})` : ''}.`])
    else if (slot.locked) setErrors([lockedMessage(slot)])
    else if (slot.area === 'transit') setErrors(['„Unterwegs“ ist kein Parkplatz.'])
    else if (slot.status === 'blocked' || sug?.kind === 'relocate') {
      // nur über ein Fahrzeug darunter erreichbar: mit Bestätigung trotzdem möglich (seit 0.78.0)
      if (window.confirm(`${slot.code} ist nur mit Umparken erreichbar – das Fahrzeug darunter muss dafür kurz raus. Trotzdem hier parken?`)) {
        setForcedCode(slot.code)
        setChosen(slot.code)
      }
    } else setChosen(slot.code)
  }

  const recommended = suggestions.find((s) => s.kind === 'fits')?.code ?? null
  const openServices = booking?.open_task_count ?? 0
  const openNames = useMemo(
    () => (booking?.task_chips ?? []).filter((c) => c.status !== 'done').map((c) => c.title).join(' · '),
    [booking],
  )

  async function confirm(code: string, reason = 'Einlagern') {
    if (!booking || intake !== 'final') return
    setBusy(true)
    setErrors([])
    try {
      let res
      try {
        res = await moveVehicle(booking.id, code, reason, { force: forcedCode === code })
      } catch (e) {
        if (!needsConfirm(e) || !window.confirm(`${e.message} Trotzdem so parken?`)) throw e
        res = await moveVehicle(booking.id, code, reason, { force: true })
      }
      const extra = recommended && code !== recommended && booking.parking_type === 'indoor' && reason === 'Einlagern'
        ? [`Abweichung vom Vorschlag ${recommended}.`]
        : []
      const all = [...extra, ...res.warnings]
      const keyTodo = keyHint(res.from, res.to, res.key_with_customer)
      if (all.length || keyTodo || shuttle) {
        setHint(keyTodo)
        setWarnings(all)
        setParked(true)
      } else navigate(`/fahrzeuge/${booking.id}`)
    } catch (e) {
      setErrors([(e as Error).message])
    } finally {
      setBusy(false)
    }
  }

  async function firstPrep() {
    const board = await loadBoard()
    const target = board.find((s) => (s.code === 'W-AUF1' || s.code === 'W-AUF2') && s.occupancy < s.capacity)
    if (!target) {
      setErrors(['Beide Aufbereitungsplätze sind belegt.'])
      return
    }
    await confirm(target.code, 'Erst Aufbereitung')
  }

  const cancel = () => {
    if (location.key !== 'default') navigate(-1)
    else navigate('/lageplan')
  }

  if (warnings && booking) {
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-4 p-6">
        <h1 className="text-xl font-semibold">{booking.plate} geparkt</h1>
        {hint && <p className="rounded-xl bg-accent-soft px-4 py-3 text-lg font-semibold text-accent-dark">{hint}</p>}
        {warnings.length > 0 && (
          <ul className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn-ink">
            {warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
        )}
        {parked && shuttle && (
          <section className="flex flex-col gap-3 rounded-2xl border border-accent bg-surface p-4 shadow-sm">
            <div>
              <p className="text-xs font-semibold text-accent">Nächster Schritt</p>
              <h2 className="text-lg font-semibold">Shuttle zum Flughafen</h2>
              <p className="text-sm text-subtle">
                {TRANSPORT_TYPE_LABEL[shuttle.type]} {formatTime(shuttle.scheduled_at)} · {shuttle.persons} {shuttle.persons === 1 ? 'Person' : 'Personen'} · {TRANSPORT_STATUS_LABEL[shuttle.status]}
              </p>
            </div>
            <ErrorList errors={errors} />
            <div className="flex flex-wrap gap-2">
              {shuttle.status === 'underway' ? (
                <Button variant="primary" onClick={() => navigate(`/shuttle?ansicht=fahrer&fahrt=${shuttle.job_id}`)}>Zur Fahrt (unterwegs)</Button>
              ) : (
                <Button variant="primary" disabled={busy} onClick={() => void startTrip()}>{busy ? 'Startet …' : 'Shuttle starten'}</Button>
              )}
              <Button onClick={() => navigate(`/shuttle?fahrt=${shuttle.job_id}`)}>Fahrt ansehen</Button>
            </div>
          </section>
        )}
        <div className="flex gap-2">
          <Button variant={parked && shuttle ? 'secondary' : 'primary'} onClick={() => navigate(`/fahrzeuge/${booking.id}`)}>Zum Fahrzeug</Button>
          <Button onClick={() => navigate('/lageplan')}>Parkplätze</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b border-line bg-surface px-4 py-3 md:px-6">
        {/* Zurück dorthin, woher man kam (z. B. Dashboard „Ankünfte“); nur ohne Verlauf zum Lageplan */}
        <button type="button" onClick={cancel} className="touch-target inline-flex items-center gap-1 text-sm text-subtle">
          <Icon name="close" className="size-5" /> Abbrechen
        </button>
        <h1 className="text-lg font-semibold">Fahrzeug parken</h1>
        <div className="ml-auto"><Stepper step={step} intake={intake} shuttle={!!shuttle} /></div>
      </header>

      <div className="grid flex-1 gap-4 p-4 md:p-6 lg:grid-cols-[minmax(0,26rem)_1fr]">
        {/* Linke Spalte: Fahrzeug, Hinweise */}
        <div className="flex flex-col gap-4">
          {booking ? (
            <section className="rounded-2xl border border-line bg-surface p-4">
              {intake === 'final' && <p className="text-xs text-subtle">Annahmeprotokoll unterschrieben</p>}
              <div className="mt-1 font-mono text-3xl font-bold">{booking.plate}</div>
              <div className="text-subtle">{[booking.vehicle_model, booking.external_ref && `Buchung ${booking.external_ref}`].filter(Boolean).join(' · ')}</div>
              <div className="mt-2 flex flex-wrap gap-2">
                <span className="rounded-full bg-ink px-2.5 py-0.5 text-xs font-semibold text-white">{PARKING_TYPE_LABEL[booking.parking_type]}</span>
                <span className="rounded-full bg-ok-soft px-2.5 py-0.5 text-xs font-semibold text-ok-ink">Abholung {formatPickup(booking.end_at)}</span>
              </div>
              {booking.task_chips.length > 0 && (
                <p className="mt-3 text-sm"><span className="font-semibold">Gebuchte Leistungen</span><br />{booking.task_chips.map((c) => c.title).join(' · ')}</p>
              )}
              <button type="button" className="mt-2 text-xs text-accent underline" onClick={() => { setBooking(null); setChosen(null); setSuggestions([]) }}>
                Anderes Fahrzeug
              </button>
            </section>
          ) : (
            <section className="rounded-2xl border border-line bg-surface p-4">
              <h2 className="mb-2 font-semibold">{chosen ? `Welches Fahrzeug kommt auf ${chosen}?` : 'Welches Fahrzeug?'}</h2>
              <TextInput placeholder="Kennzeichen, Kunde oder Buchungsnummer" value={search} onChange={(e) => setSearch(e.target.value)} />
              <ul className="mt-2 flex max-h-96 flex-col gap-1 overflow-y-auto">
                {candidates.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => setBooking(c)}
                      className="touch-target flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left hover:bg-ground">
                      <span>
                        <span className="font-mono font-semibold">{c.plate}</span>
                        <span className="ml-2 text-sm text-subtle">{c.vehicle_model ?? c.customer_name}</span>
                      </span>
                      <span className="text-xs text-muted">Anreise {formatDate(c.start_at).slice(0, 6)}</span>
                    </button>
                  </li>
                ))}
                {candidates.length === 0 && <li className="px-2 py-3 text-sm text-muted">Keine offenen Ankünfte gefunden.</li>}
              </ul>
            </section>
          )}

          {step === 'protocol' && booking && !(intake === null && errors.length > 0) && (
            <section className="flex flex-col gap-3 rounded-2xl border border-warn bg-warn-soft p-4 text-sm text-warn-ink">
              {intake === null ? (
                <p>Annahmeprotokoll wird geprüft …</p>
              ) : (
                <>
                  <div>
                    <h2 className="font-semibold">Erst das Annahmeprotokoll</h2>
                    <p className="mt-1">
                      {intake === 'draft'
                        ? 'Das Annahmeprotokoll ist angefangen, aber noch nicht unterschrieben.'
                        : 'Für dieses Fahrzeug gibt es noch kein Annahmeprotokoll.'}{' '}
                      Geparkt wird erst nach dem abgeschlossenen Protokoll
                      {slotParam ? `, danach geht es mit Parkplatz ${slotParam} weiter.` : '.'}
                    </p>
                  </div>
                  <Button variant="primary" onClick={() => navigate(protocolPath)}>
                    {intake === 'draft' ? 'Protokoll fortsetzen' : 'Annahmeprotokoll starten'}
                  </Button>
                </>
              )}
            </section>
          )}

          {step === 'place' && openServices > 0 && booking?.parking_type === 'indoor' && (
            <section className="rounded-2xl bg-warn-soft p-4 text-sm text-warn-ink">
              <h2 className="font-semibold">{openServices} Leistung{openServices === 1 ? '' : 'en'} offen</h2>
              <p className="mt-1">{openNames}. Wird das Fahrzeug jetzt auf E2/E3 eingelagert, kostet jede spätere Arbeit Umparkvorgänge. Empfehlung: erst Aufbereitung, dann einlagern.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => void firstPrep()}
                  className="touch-target rounded-lg bg-warn-ink px-4 py-2 font-semibold text-white">Erst Aufbereitung</button>
              </div>
            </section>
          )}

          {step !== 'place' && <ErrorList errors={errors} />}
        </div>

        {/* Rechte Spalte: Platzwahl im Lageplan */}
        {step === 'place' && (
          <section className="flex min-w-0 flex-col gap-3 pb-28 md:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Platz wählen</h2>
            </div>

            {recommended && (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="text-subtle">Vorschlag:</span>
                <button type="button" onClick={() => { setChosen(recommended); const sl = board.find((b) => b.code === recommended); if (sl) setZone(zoneOfSlot(sl, board) ?? null) }}
                  className="rounded-full bg-accent-soft px-2.5 py-0.5 font-mono font-semibold text-accent-dark">
                  {recommended}
                </button>
                <span className="text-subtle">{suggestions.find((x) => x.code === recommended)?.reason}</span>
              </p>
            )}

            {board.length === 0 ? (
              <p className="text-sm text-muted">Parkplätze laden …</p>
            ) : (
              <PlacePicker slots={board} chosenId={chosenSlot?.id ?? null} onPick={pick} zone={zone} onZoneChange={setZone} />
            )}

            {/* Bestätigen: auf dem Smartphone fest über der Navigation */}
            <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex items-center gap-3 border-t border-line bg-surface px-4 py-3 shadow-2xl md:static md:mt-auto md:justify-end md:border-0 md:bg-transparent md:p-0 md:pt-2 md:shadow-none">
              <span className="min-w-0 flex-1 text-sm md:flex-none md:text-right">
                {errors.length > 0 ? (
                  <span role="alert" className="block text-danger">{errors[errors.length - 1]}</span>
                ) : chosen ? (
                  <>
                    <span className="font-mono font-semibold">{chosen}</span>
                    {chosenSuggestion && chosenSuggestion.kind !== 'fits' && (
                      <span className="block text-xs text-warn-ink">{chosenSuggestion.reason}</span>
                    )}
                  </>
                ) : (
                  <span className="text-muted">Freies Feld im Plan antippen</span>
                )}
              </span>
              <Button variant="primary" disabled={!chosen || busy} onClick={() => chosen && void confirm(chosen)}>
                {busy ? 'Speichert …' : chosen ? `${chosen} bestätigen` : 'Platz wählen'}
              </Button>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
