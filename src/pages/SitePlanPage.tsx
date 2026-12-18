import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import { HallGrid } from '../components/siteplan/HallGrid'
import { MoveDialog } from '../components/siteplan/MoveDialog'
import { OutdoorGrid, WorkAreas, WorkGrid } from '../components/siteplan/OutdoorGrid'
import { SiteMap } from '../components/siteplan/SiteMap'
import { SlotPanel } from '../components/siteplan/SlotPanel'
import { Legend } from '../components/siteplan/SlotTile'
import { Button, Dialog, Field, TextInput } from '../components/ui'
import { isStaffProfile, useAuth } from '../lib/auth'
import { formatDate } from '../lib/format'
import { zoneOfSlot, type MapZone } from '../lib/siteMap'
import { loadBoard, setLocationLocked, slotForVehicle, subscribeBoard, type BoardSlot } from '../lib/siteplan'

interface Conflict {
  rack: number
  text: string
}

/** Konflikte je Regalspalte: unten steht ein Fahrzeug, das später abgeholt wird als eines darüber. */
function findConflicts(hall: BoardSlot[]): Conflict[] {
  const out: Conflict[] = []
  const racks = [...new Set(hall.map((s) => s.rack!))].sort((a, b) => a - b)
  for (const rack of racks) {
    const col = hall.filter((s) => s.rack === rack && s.booking_id && s.end_at).sort((a, b) => a.level! - b.level!)
    for (const upper of col) {
      const blocker = col.find((lower) => lower.level! < upper.level! && lower.end_at! > upper.end_at!)
      if (blocker) {
        out.push({
          rack,
          text: `R${rack}: ${upper.plate} (E${upper.level}) wird am ${formatDate(upper.end_at!).slice(0, 6)} abgeholt, also vor ${blocker.plate} (E${blocker.level}, ${formatDate(blocker.end_at!).slice(0, 6)}). Umsetzen vor dem ${formatDate(upper.end_at!).slice(0, 6)} einplanen – Umsetz-Aufgabe ist angelegt.`,
        })
      }
    }
  }
  return out
}

/** Breiter Bildschirm (Desktop): Karte groß, nach Antippen einer Zone links neben der Platzansicht */
const WIDE = '(min-width: 1024px)'

function useMediaQuery(query: string): boolean {
  const [match, setMatch] = useState(() => window.matchMedia?.(query).matches ?? false)
  useEffect(() => {
    const mq = window.matchMedia?.(query)
    if (!mq) return
    const onChange = () => setMatch(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [query])
  return match
}

/**
 * Parkplätze: Einziger Weg zu den Stellplätzen ist die Geländekarte.
 * Smartphone/Tablet: Karte (darunter Arbeitsorte) → Zone antippen → Platzansicht, „← Karte“ zurück.
 * Desktop: Karte groß; Zone antippen → Karte gleitet verkleinert nach rechts, Platzansicht links daneben.
 */
export function SitePlanPage() {
  const [params, setParams] = useSearchParams()
  const [slots, setSlots] = useState<BoardSlot[]>([])
  const [error, setError] = useState<string | null>(null)
  // Geöffnete Zone der Karte; null = nur die Karte
  const [zone, setZone] = useState<MapZone | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Übergabezone: mehrere Fahrzeuge auf einem Ort → welches angetippt wurde
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null)
  const [move, setMove] = useState<'checkout' | 'relocate' | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  // Platz, der nach Longpress gesperrt bzw. entsperrt werden soll (Rückfrage)
  const [lockTarget, setLockTarget] = useState<BoardSlot | null>(null)
  const [locking, setLocking] = useState(false)
  // optionaler Grund beim Sperren
  const [lockReason, setLockReason] = useState('')
  const { profile } = useAuth()
  const canLock = isStaffProfile(profile)
  const askLock = canLock ? (slot: BoardSlot) => { setLockReason(''); setLockTarget(slot) } : undefined
  const wide = useMediaQuery(WIDE)

  const reload = useCallback(() => {
    loadBoard().then(setSlots).catch((e: Error) => setError(e.message))
  }, [])

  useEffect(() => {
    reload()
    return subscribeBoard(reload)
  }, [reload])

  // Menüpunkt „Parkplätze“ erneut antippen: neue Navigation auf dieselbe Seite → zurück zur Karte
  const { key: navKey } = useLocation()
  const lastNavKey = useRef(navKey)
  useEffect(() => {
    if (lastNavKey.current === navKey) return
    lastNavKey.current = navKey
    if (params.get('platz')) return // Link auf einen Platz öffnet dessen Zone (unten)
    setZone(null)
    setSelectedId(null)
    setNotice(null)
  }, [navKey, params])

  // ?platz=R3-E1 → Platz vorauswählen und seine Zone öffnen (z. B. aus der Fahrzeug-Detailansicht)
  useEffect(() => {
    const code = params.get('platz')
    if (!code || slots.length === 0) return
    const slot = slots.find((s) => s.code === code)
    if (slot) {
      setSelectedId(slot.id)
      setZone(zoneOfSlot(slot, slots) ?? null)
    }
  }, [params, slots])

  const hall = useMemo(() => slots.filter((s) => s.area === 'hall'), [slots])
  const outdoor = useMemo(() => slots.filter((s) => s.area === 'outdoor_a' || s.area === 'outdoor_b'), [slots])
  const conflicts = useMemo(() => findConflicts(hall), [hall])
  const selectedSlot = slots.find((s) => s.id === selectedId) ?? null
  const selected = selectedSlot && slotForVehicle(selectedSlot, selectedBookingId)

  const blockedBy = useMemo(() => {
    if (!selected || selected.area !== 'hall') return null
    const below = hall.filter((s) => s.rack === selected.rack && s.level! < selected.level! && s.booking_id)
    return below.length ? below.map((s) => `${s.plate} (E${s.level})`).join(', ') : null
  }, [selected, hall])

  // Desktop: beim Schließen bleibt die letzte Zone sichtbar, bis ihre Spalte zugeklappt ist
  const lastZone = useRef<MapZone | null>(null)
  if (zone) lastZone.current = zone
  const shown = wide ? zone ?? lastZone.current : zone
  const view = shown?.view ?? null
  const highlightZoneId = (selected ? zoneOfSlot(selected, slots)?.id : null) ?? zone?.id ?? null

  function openZone(z: MapZone) {
    setZone(z)
    setNotice(null)
  }

  async function toggleLock(slot: BoardSlot) {
    setLocking(true)
    try {
      await setLocationLocked(slot.id, !slot.locked, lockReason)
      setNotice(slot.locked ? `${slot.code} ist wieder frei.` : `${slot.code} ist gesperrt.`)
      setError(null)
      reload()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLocking(false)
      setLockTarget(null)
    }
  }

  function select(slot: BoardSlot, bookingId?: string | null) {
    setSelectedId(slot.id)
    setSelectedBookingId(bookingId ?? null)
    setNotice(null)
    if (params.get('platz')) setParams({}, { replace: true })
  }

  const panel = selected && (
    <SlotPanel
      slot={selected}
      blockedBy={blockedBy}
      onClose={() => setSelectedId(null)}
      onCheckout={() => setMove('checkout')}
      onRelocate={() => setMove('relocate')}
      onToggleLock={askLock && ['hall', 'outdoor_a', 'outdoor_b'].includes(selected.area) ? () => askLock(selected) : undefined}
    />
  )

  const zoneView = shown && (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {wide ? (
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold">{shown.label}</h2>
            <button type="button" onClick={() => setZone(null)}
              className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs font-semibold text-accent-dark hover:bg-accent-soft/50">
              Karte groß
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setZone(null)}
            className="touch-target -ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-accent-dark">
            ← Karte · {shown.label}
          </button>
        )}
        <Legend />
        {canLock && <p className="w-full text-xs text-subtle">Platz gedrückt halten, um ihn zu sperren oder freizugeben.</p>}
      </div>

      {view === 'hall' &&
        conflicts.map((c, i) => (
          <div key={i} role="alert" className="flex items-start gap-3 rounded-xl border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger-ink">
            <Icon name="warning" className="mt-0.5 size-5 shrink-0" />
            <span>{c.text}</span>
          </div>
        ))}
      {view === 'hall' && (
        <HallGrid slots={hall} conflictRacks={new Set(conflicts.map((c) => c.rack))} selectedId={selectedId} onSelect={select} onLongPress={askLock} />
      )}
      {view === 'outdoor' && (
        <OutdoorGrid slots={outdoor} selectedId={selectedId} onSelect={select} onLongPress={askLock} only={shown.areas} />
      )}
      {view === 'work' && (
        <WorkGrid zone={shown} slots={slots} selectedId={selectedId} selectedBookingId={selectedBookingId} onSelect={select} onLongPress={askLock} />
      )}
    </div>
  )

  return (
    <div className="flex h-full min-h-0">
      <div className="mx-auto flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4 md:p-6">
        {error && <p className="text-sm text-danger">{error}</p>}
        {notice && <p className="rounded-xl bg-ok-soft px-4 py-2 text-sm text-ok-ink">{notice}</p>}

        {wide ? (
          // Desktop: Spalten gleiten von „nur Karte“ zu „Platzansicht links, Karte rechts“
          <div
            className="grid items-start transition-[grid-template-columns,gap] duration-500 ease-out motion-reduce:transition-none"
            style={{
              gridTemplateColumns: zone ? 'minmax(0,62fr) minmax(0,38fr)' : 'minmax(0,0fr) minmax(0,100fr)',
              columnGap: zone ? '1.25rem' : '0',
            }}
          >
            <div className="min-w-0 overflow-hidden" inert={!zone} aria-hidden={!zone}>
              {shown && zoneView}
            </div>
            <div className="sticky top-0 flex min-w-0 flex-col gap-3">
              <SiteMap slots={slots} highlightZoneId={highlightZoneId} onOpen={openZone} compact={!!zone} />
              {selected && <div className="rounded-2xl border border-line bg-surface p-5">{panel}</div>}
              <WorkAreas slots={slots} activeZoneId={highlightZoneId} onOpen={openZone} />
            </div>
          </div>
        ) : shown ? (
          zoneView
        ) : (
          // Smartphone: Karte und Arbeitsorte unten über der Navigation (mit dem Daumen erreichbar)
          <div className="flex flex-col gap-3 max-md:mt-auto">
            <SiteMap slots={slots} highlightZoneId={highlightZoneId} onOpen={openZone} />
            <WorkAreas slots={slots} activeZoneId={highlightZoneId} onOpen={openZone} />
          </div>
        )}
        {/* Platz unter dem Bottom-Sheet, damit nichts dauerhaft verdeckt bleibt */}
        {selected && <div className="h-48 shrink-0 md:hidden" aria-hidden="true" />}
      </div>

      {/* Detailpanel: rechts (Tablet) */}
      {selected && !wide && (
        <aside className="hidden w-80 shrink-0 border-l border-line bg-surface p-5 md:block">{panel}</aside>
      )}
      {/* Bottom-Sheet (Smartphone) */}
      {selected && (
        <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 max-h-[60dvh] overflow-y-auto rounded-t-2xl border-t border-line bg-surface p-4 shadow-2xl md:hidden">
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line-strong" aria-hidden="true" />
          {panel}
        </div>
      )}

      {lockTarget && (
        <Dialog
          title={lockTarget.locked ? `${lockTarget.code} freigeben?` : `${lockTarget.code} sperren?`}
          onClose={() => setLockTarget(null)}
          footer={
            <>
              <Button onClick={() => setLockTarget(null)}>Abbrechen</Button>
              <Button variant="primary" disabled={locking} onClick={() => void toggleLock(lockTarget)}>
                {locking ? 'Wird gespeichert …' : lockTarget.locked ? 'Freigeben' : 'Sperren'}
              </Button>
            </>
          }
        >
          <p className="text-sm">
            {lockTarget.locked
              ? 'Der Platz kann danach wieder belegt und vorgeschlagen werden.'
              : lockTarget.booking_id
                ? `${lockTarget.plate} bleibt stehen. Danach wird hier nicht mehr geparkt, bis die Sperre aufgehoben ist.`
                : 'Hier wird dann nicht geparkt und nichts vorgeschlagen, bis die Sperre aufgehoben ist.'}
          </p>
          {lockTarget.locked && lockTarget.locked_reason && (
            <p className="mt-2 text-sm text-subtle">Grund: {lockTarget.locked_reason}</p>
          )}
          {!lockTarget.locked && (
            <div className="mt-3">
              <Field label="Grund (optional)">
                <TextInput value={lockReason} maxLength={200} placeholder="z. B. Wasserschaden, Reifen beschädigt"
                  onChange={(e) => setLockReason(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !locking) void toggleLock(lockTarget) }} />
              </Field>
            </div>
          )}
        </Dialog>
      )}

      {move && selected?.booking_id && (
        <MoveDialog
          bookingId={selected.booking_id}
          plate={selected.plate ?? ''}
          fromCode={selected.code}
          mode={move}
          onClose={() => setMove(null)}
          onDone={(res) => {
            setMove(null)
            setSelectedId(null)
            setNotice(`${selected.plate}: ${res.from ?? '–'} → ${res.to ?? 'übergeben'}`)
            reload()
          }}
        />
      )}
    </div>
  )
}
