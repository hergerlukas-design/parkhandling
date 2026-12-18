import { del, get, set } from 'idb-keyval'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import { MediaThumb, PendingThumb } from '../components/media/MediaThumb'
import { PhotoCapture } from '../components/media/PhotoCapture'
import { DamageCard } from '../components/protocols/DamageCard'
import { SignaturePad } from '../components/protocols/SignaturePad'
import { Button, Dialog, ErrorList, Field, Switch, TextInput, WarningList } from '../components/ui'
import { isAdminProfile, useAuth } from '../lib/auth'
import { formatDateTime, formatMoney } from '../lib/format'
import { allowUnpaidHandover, setKeyWithCustomer } from '../lib/bookings'
import { PaymentDialog } from '../components/bookings/PaymentInfo'
import { addPdf, addSignature, fullRef, uploadQueue, useMediaUrl, useObjectUrl, useUploadQueue, type MediaOwner } from '../lib/media/mediaService'
import { getMediaStore } from '../lib/media'
import type { QueueItem } from '../lib/media/uploadQueue'
import { sharePdfBlob } from '../lib/pdf/downloadPdf'
import { createProtocolPdf, protocolFilename } from '../lib/protocolPdf'
import {
  compareWithIntake,
  damageSlot,
  type DamageEntry,
  EXTRA_SLOT,
  gaugePhotoLabel,
  LEGACY_SCHEIN_SLOT,
  FUEL_SEGMENTS,
  finalizeProtocol,
  formatMileage,
  formFromRow,
  getRefillInfo,
  getMedia,
  getOrCreateDraft,
  getProtocol,
  getProtocolBooking,
  INSPECTION_CONDITIONS,
  listProtocolMedia,
  MILEAGE_EXTRA_WARN_KM,
  parseMileage,
  newDamageId,
  normalizeDamage,
  PDF_SLOT,
  pendingSlotItems,
  photoSlots,
  preferLinkedSignatures,
  PROTOCOL_TITLE,
  saveDraft,
  sendProtocolMail,
  DRIVE_OPTIONS,
  showsCharge,
  showsFuel,
  SIGNATURE_CUSTOMER,
  SIGNATURE_STAFF,
  validateForFinalize,
  type ProtocolBooking,
  type ProtocolForm,
  type ProtocolRow,
  type SlotMedia,
} from '../lib/protocols'
import { getCheckinCandidate, keyHint, loadBoard, lockedMessage, moveVehicle, recommendedSuggestion, subscribeBoard, suggestLocations, type BoardSlot, type Suggestion } from '../lib/siteplan'
import { PlacePicker } from '../components/siteplan/PlacePicker'
import { reportCheckin } from '../lib/ticket'
import { bookingWarnings, extrasOpenAmount, handoverPaymentBlocked, paymentOutstanding } from '../lib/warnings'
import { useUpdateBlocker } from '../lib/update/updateGuard'
import { HandoverCelebration, preloadHandoverCelebration } from '../components/protocols/HandoverCelebration'
import type { FuelType, ProtocolType } from '../types/domain'

const MAIL_STATUS: Record<string, string> = {
  sent: 'E-Mail an die Testadresse versendet',
  not_configured: 'E-Mail nicht versendet: Mail-Dienst noch nicht eingerichtet',
  disabled: 'E-Mail-Versand für Protokolle ist ausgeschaltet',
  failed: 'E-Mail-Versand fehlgeschlagen',
}

interface LocalDraft {
  form: ProtocolForm
  savedAt: string
}

const draftKey = (bookingId: string, type: ProtocolType) => `protocol-draft:${bookingId}:${type}`

function Section({ id, title, children, aside }: { id?: string; title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section id={id} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** Unterschrift vollständig (nicht beschnitten) anzeigen */
function SignatureImage({ media, pending }: { media?: SlotMedia; pending?: QueueItem }) {
  const local = useObjectUrl(pending?.full ?? null)
  const { url: remote } = useMediaUrl(!pending && media ? fullRef(media) : null)
  const url = local ?? remote
  return (
    <div className="relative flex h-20 w-44 items-center justify-center rounded-lg border border-line bg-white">
      {url && <img src={url} alt="Unterschrift" className="max-h-full max-w-full object-contain" />}
      {pending && (
        <span className={`absolute inset-x-0 bottom-0 rounded-b-lg py-0.5 text-center text-[10px] font-semibold text-white ${pending.status === 'failed' ? 'bg-danger' : 'bg-ink/70'}`}>
          {pending.status === 'failed' ? 'Upload-Fehler' : 'wartet auf Upload'}
        </span>
      )}
    </div>
  )
}

/** Neuestes Medium bzw. wartendes Foto eines Slots */
function SlotPreview({ media, pending }: { media?: SlotMedia; pending?: QueueItem }) {
  if (pending) return <PendingThumb item={pending} />
  if (media) return <MediaThumb media={media} />
  return null
}

/** Tankstand als Slider mit 8 Segmenten (0 = leer, 8 = voll) */
function FuelSlider({ value, disabled, onChange }: { value: number | null; disabled: boolean; onChange: (v: number) => void }) {
  return (
    <div className="flex flex-col gap-2 text-sm font-medium text-subtle">
      <div className="flex items-baseline justify-between">
        <span>Tankstand</span>
        <span className="font-mono text-base text-ink">{value == null ? 'nicht erfasst' : `${value}/${FUEL_SEGMENTS}`}</span>
      </div>
      <div className="grid grid-cols-8 gap-1" aria-hidden="true">
        {Array.from({ length: FUEL_SEGMENTS }, (_, i) => (
          <span key={i} className={`h-3 rounded-sm ${value != null && i < value ? 'bg-accent' : 'bg-chip'}`} />
        ))}
      </div>
      <input
        type="range"
        min={0}
        max={FUEL_SEGMENTS}
        step={1}
        value={value ?? 0}
        disabled={disabled}
        aria-label="Tankstand in Segmenten"
        aria-valuetext={value == null ? 'nicht erfasst' : `${value} von ${FUEL_SEGMENTS}`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="touch-target h-11 w-full accent-accent"
      />
      <div className="flex justify-between text-xs text-muted">
        <span>leer</span>
        <span>voll</span>
      </div>
    </div>
  )
}

/** Ladestand in Prozent (0–100) als Regler */
function ChargeSlider({ value, disabled, onChange }: { value: number | null; disabled: boolean; onChange: (v: number) => void }) {
  return (
    <div className="flex flex-col gap-2 text-sm font-medium text-subtle">
      <div className="flex items-baseline justify-between">
        <span>Ladestand</span>
        <span className="font-mono text-base text-ink">{value == null ? 'nicht erfasst' : `${value} %`}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-sm bg-chip" aria-hidden="true">
        <div className="h-full bg-ok" style={{ width: `${value ?? 0}%` }} />
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={value ?? 0}
        disabled={disabled}
        aria-label="Ladestand in Prozent"
        aria-valuetext={value == null ? 'nicht erfasst' : `${value} Prozent`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="touch-target h-11 w-full accent-accent"
      />
      <div className="flex justify-between text-xs text-muted">
        <span>0 %</span>
        <span>100 %</span>
      </div>
    </div>
  )
}

/** Antrieb: Verbrenner, Hybrid oder Elektro (steuert Tank- und Ladestand) */
function DrivePicker({ value, onChange }: { value: FuelType | null; onChange: (v: FuelType) => void }) {
  return (
    <div className="flex flex-col gap-1 text-sm font-medium text-subtle">
      Antrieb
      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Antrieb">
        {DRIVE_OPTIONS.map((o) => {
          const on = value === o.value
          return (
            <button key={o.value} type="button" aria-pressed={on} onClick={() => onChange(o.value)}
              className={`touch-target rounded-lg border px-2 text-sm font-semibold ${on ? 'border-accent bg-accent text-white' : 'border-line-strong bg-surface text-ink'}`}>
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Übergabe: Kilometerstand mit dem Stand der Annahme vorbelegt (meist kommen nur ein paar hundert Meter dazu),
 * darunter Annahme-Stand und Zuwachs.
 */
function MileageSinceIntake({ intakeMileage, value, onChange }: { intakeMileage: number; value: string; onChange: (mileage: string) => void }) {
  const current = parseMileage(value)
  const diff = current != null ? Math.round((current - intakeMileage) * 10) / 10 : null
  const warn = diff != null && (diff < 0 || diff > MILEAGE_EXTRA_WARN_KM)
  return (
    <div className="flex flex-col gap-1">
      <Field label="Kilometerstand (Dezimalkomma möglich)">
        <TextInput inputMode="decimal" value={value} placeholder="z. B. 84213,5" onChange={(e) => onChange(e.target.value)} />
      </Field>
      <p className={`text-xs ${warn ? 'text-warn-ink' : 'text-muted'}`}>
        Annahme: {formatMileage(intakeMileage)} km
        {diff != null && ` · ${diff >= 0 ? '+' : '−'}${formatMileage(Math.abs(diff))} km`}
        {warn && ' – bitte prüfen'}
      </p>
      {current !== intakeMileage && (
        <button type="button" className="self-start text-xs text-subtle underline" onClick={() => onChange(formatMileage(intakeMileage))}>
          Annahme-Stand übernehmen
        </button>
      )}
    </div>
  )
}

export function ProtocolPage() {
  const { type: typeParam, bookingId } = useParams()
  const type: ProtocolType = typeParam === 'uebergabe' ? 'handover' : 'intake'
  const navigate = useNavigate()
  const { profile } = useAuth()
  // Aus „Übergeben“ im Auschecken-Dialog: direkt zu den Unterschriften springen
  const [searchParams] = useSearchParams()
  const jumpToSignature = searchParams.get('unterschrift') === '1'
  // Vom Einchecken mit gescanntem Stellplatz gekommen: danach auf genau diesen Platz
  const scannedSlot = searchParams.get('platz')

  const [booking, setBooking] = useState<ProtocolBooking | null>(null)
  const [row, setRow] = useState<ProtocolRow | null>(null)
  const [intake, setIntake] = useState<ProtocolRow | null>(null)
  const [form, setForm] = useState<ProtocolForm | null>(null)
  const [media, setMedia] = useState<SlotMedia[]>([])
  const [errors, setErrors] = useState<string[]>([])
  // Fehler beim Abschließen: unten direkt über dem Knopf, wo man gerade tippt
  const [finalizeErrors, setFinalizeErrors] = useState<string[]>([])
  const [celebrate, setCelebrate] = useState(false)
  // Rückgabe nur bezahlt (0.63.0): Zahlung erfassen bzw. Admin-Freigabe mit Begründung
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [overrideOpen, setOverrideOpen] = useState(false)
  const [overrideReason, setOverrideReason] = useState('')
  const [overrideBusy, setOverrideBusy] = useState(false)
  const [overrideError, setOverrideError] = useState<string | null>(null)
  // Nach dem Abschließen nach oben zum Abschluss-Kasten (dort „Parken“) scrollen
  const doneRef = useRef<HTMLDivElement>(null)
  const [scrollToDone, setScrollToDone] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [signing, setSigning] = useState<typeof SIGNATURE_STAFF | typeof SIGNATURE_CUSTOMER | null>(null)
  const [pdf, setPdf] = useState<{ blob: Blob; filename: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saveState, setSaveState] = useState<'saved' | 'local' | 'offline' | 'saving' | 'error' | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const dirty = useRef(false)
  // Rückmeldung an die zuletzt gespeicherte Schadenskarte, sobald die Datenbank den Stand bestätigt
  const [damageConfirm, setDamageConfirm] = useState<{ id: string; state: 'saving' | 'saved' | 'local' | 'error' } | null>(null)
  const damagePending = useRef<string | null>(null)
  const [retry, setRetry] = useState(0)

  // Neue Schadenseinträge, die noch nicht gespeichert sind (erscheinen erst nach „Speichern“ im Formular)
  const [draftDamages, setDraftDamages] = useState<DamageEntry[]>([])
  // Schadenskarten mit ungespeicherten Änderungen
  const [dirtyDamages, setDirtyDamages] = useState<Record<string, boolean>>({})

  const isFinal = row?.status === 'final'
  const queue = useUploadQueue()
  const pendingAll = useMemo(
    () => queue.items.filter((i) => i.ownerId != null && i.ownerId === row?.id && (i.ownerType === 'protocol' || i.ownerType === 'damage')),
    [queue.items, row?.id],
  )
  const pending = useMemo(() => pendingAll.filter((p) => p.kind !== 'pdf'), [pendingAll])
  const pdfPending = pendingAll.some((p) => p.kind === 'pdf')

  useUpdateBlocker(!!row && !isFinal, PROTOCOL_TITLE[type])

  useEffect(() => {
    if (!scrollToDone || !isFinal || !doneRef.current) return
    // Ganz nach oben (Hinweis und Abschluss-Kasten liegen direkt unter der Kopfzeile)
    const main = doneRef.current.closest('main')
    if (main) main.scrollTo({ top: 0, behavior: 'smooth' })
    else window.scrollTo({ top: 0, behavior: 'smooth' })
    setScrollToDone(false)
  }, [scrollToDone, isFinal])

  // Übergabe-Animation vorab laden, damit sie nach dem Abschließen sofort startet
  const preloadCelebration = type === 'handover' && !!booking && booking.status !== 'completed'
  useEffect(() => {
    if (preloadCelebration) preloadHandoverCelebration()
  }, [preloadCelebration])

  // Nach der Annahme direkt den passenden Stellplatz vorschlagen
  const [recommendation, setRecommendation] = useState<Suggestion | null>(null)
  const recommendFor = type === 'intake' && isFinal && booking && (booking.status === 'booked' || booking.status === 'arrived')
    ? booking.id
    : null
  useEffect(() => {
    setRecommendation(null)
    if (!recommendFor) return
    let cancelled = false
    getCheckinCandidate(recommendFor)
      .then((c) => (c ? suggestLocations(c) : []))
      .then((list) => !cancelled && setRecommendation(recommendedSuggestion(list)))
      .catch(() => undefined) // Vorschlag ist optional; das Einchecken zeigt ihn erneut
    return () => {
      cancelled = true
    }
  }, [recommendFor])

  // Geländekarte unter dem Abschluss: Platz antippen → weiter zum Parken mit diesem Platz (live)
  const [board, setBoard] = useState<BoardSlot[]>([])
  const [pickError, setPickError] = useState<string | null>(null)
  useEffect(() => {
    if (!recommendFor) return
    const reload = () => loadBoard().then(setBoard).catch(() => undefined) // Karte ist optional; „Weiter zum Parken“ geht immer
    reload()
    return subscribeBoard(reload)
  }, [recommendFor])

  // Laden: Buchung, ggf. Annahme, Protokoll (Entwurf anlegen), lokalen Entwurf wiederherstellen
  const load = useCallback(async () => {
    if (!bookingId || !profile) return
    try {
      const b = await getProtocolBooking(bookingId)
      const base = type === 'handover' ? await getProtocol(bookingId, 'intake') : null
      // Übergabe: nach Tanken/Laden „voll“ vorschlagen, sonst Stand der Annahme (seit 0.78.0)
      const refill = type === 'handover' ? await getRefillInfo(bookingId).catch(() => null) : null
      const existing = await getProtocol(bookingId, type)
      const ctx = { type, booking: b, inspectorName: profile.display_name, intake: base, refill }
      let current = existing
      if (!current) current = await getOrCreateDraft(bookingId, type, formFromRow(null, ctx))
      let initial = formFromRow(current, ctx)
      if (current.status === 'draft') {
        const local = await get<LocalDraft>(draftKey(bookingId, type)).catch(() => undefined)
        // Lokale Entwürfe älterer Versionen: Schäden mit Art/Intensität in Freitext überführen
        // Ältere Entwürfe ohne Kennzeichen/Antrieb: Vorgaben aus Protokoll bzw. Buchung ergänzen
        if (local && local.savedAt > current.updated_at) {
          initial = { ...initial, ...local.form, damages: (local.form.damages ?? []).map(normalizeDamage) }
          if (initial.plate == null) initial.plate = formFromRow(current, ctx).plate
          if (initial.fuel_type === undefined) initial.fuel_type = formFromRow(current, ctx).fuel_type
          // Leerer oder vor dem Tanken/Laden gespeicherter Stand: Vorschlag aus Aufgabe bzw. Annahme
          const suggested = formFromRow(current, ctx)
          if (initial.fuel_level == null || (refill?.fuelDoneAt && local.savedAt < refill.fuelDoneAt)) initial.fuel_level = suggested.fuel_level
          if (initial.charge_level == null || (refill?.chargeDoneAt && local.savedAt < refill.chargeDoneAt)) initial.charge_level = suggested.charge_level
        }
      }
      setBooking(b)
      setIntake(base)
      setRow(current)
      setForm(initial)
      setMedia((await listProtocolMedia(current.id)) as SlotMedia[])
    } catch (e) {
      setErrors([(e as Error).message])
    }
  }, [bookingId, type, profile])

  useEffect(() => void load(), [load])

  const loaded = !!form
  useEffect(() => {
    if (loaded && jumpToSignature) document.getElementById('bestaetigung')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [loaded, jumpToSignature])

  // Fotoliste nach abgeschlossenen Uploads aktualisieren; PDF-Verknüpfung nachladen
  useEffect(() => {
    if (!row) return
    const unsubscribe = uploadQueue.onUploaded((e) => {
      if (e.ownerId !== row.id) return
      void listProtocolMedia(row.id).then((m) => setMedia(m as SlotMedia[]))
      if (e.slot === PDF_SLOT) setTimeout(() => void getProtocol(row.booking_id, row.type).then((r) => r && setRow(r)), 2500)
    })
    return () => void unsubscribe()
  }, [row])

  // Automatisch sichern: sofort lokal (IndexedDB), nach kurzer Pause in der Datenbank
  useEffect(() => {
    if (!form || !row || isFinal || !dirty.current) return
    const key = draftKey(row.booking_id, row.type)
    void set(key, { form, savedAt: new Date().toISOString() } satisfies LocalDraft).catch(() => undefined)
    setSaveState('local')
    const t = setTimeout(() => {
      const damageId = damagePending.current
      if (!navigator.onLine) {
        setSaveState('offline')
        if (damageId) setDamageConfirm({ id: damageId, state: 'local' })
        return
      }
      setSaveState('saving')
      saveDraft(row.id, form)
        .then(() => {
          setSaveState('saved')
          setSaveError(null)
          if (damageId && damagePending.current === damageId) {
            damagePending.current = null
            setDamageConfirm({ id: damageId, state: 'saved' })
          }
        })
        .catch((e: Error) => {
          setSaveState('error')
          setSaveError(e.message)
          if (damageId) setDamageConfirm({ id: damageId, state: 'error' })
        })
    }, 1200)
    return () => clearTimeout(t)
  }, [form, row, isFinal, retry])

  // Bestätigung an der Schadenskarte nach einigen Sekunden ausblenden
  useEffect(() => {
    if (damageConfirm?.state !== 'saved') return
    const t = setTimeout(() => setDamageConfirm(null), 4000)
    return () => clearTimeout(t)
  }, [damageConfirm])

  function update(patch: Partial<ProtocolForm>) {
    dirty.current = true
    setForm((f) => (f ? { ...f, ...patch } : f))
  }

  // Schadensfotos (Slot schaden_<id>) mit owner_type „damage“ und höherer Auflösung, übrige Fotos als „protocol“
  const owner = (slot: string): MediaOwner => ({
    bookingId: row?.booking_id ?? null,
    ownerType: slot.startsWith('schaden_') ? 'damage' : 'protocol',
    ownerId: row?.id ?? null,
    slot,
  })

  // Abgeschlossen: die am Protokoll verknüpfte Unterschrift zeigen (Entwurf: die neueste, die Verknüpfung folgt nach dem Upload)
  const latest = useMemo(() => {
    const bySlot = new Map<string, SlotMedia>()
    const list = row?.status === 'final' ? preferLinkedSignatures(media, row) : media
    for (const m of list) if (m.slot && m.kind !== 'pdf') bySlot.set(m.slot, m)
    return bySlot
  }, [media, row])
  const latestPending = useMemo(() => {
    const bySlot = new Map<string, QueueItem>()
    for (const p of pending) if (p.slot) bySlot.set(p.slot, p)
    return bySlot
  }, [pending])
  const hasSlot = (slot: string) => latest.has(slot) || latestPending.has(slot)

  const comparison = useMemo(
    () => (type === 'handover' && form ? compareWithIntake(intake, form) : null),
    [type, intake, form],
  )

  if (!booking || !row || !form) {
    return (
      <div className="p-6">
        {errors.length ? <ErrorList errors={errors} /> : <p className="text-sm text-muted">Lädt …</p>}
      </div>
    )
  }

  const fuel = form.fuel_type
  const title = PROTOCOL_TITLE[type]

  /** linkedSignatures: Unterschriften laut Verknüpfung am Protokoll statt der neuesten (PDF neu erstellen) */
  async function makePdf(status: 'draft' | 'final', f: ProtocolForm, protocol: ProtocolRow, linkedSignatures = false) {
    const all = (await listProtocolMedia(protocol.id)) as SlotMedia[]
    return createProtocolPdf({
      type,
      status,
      form: f,
      booking: booking!,
      media: linkedSignatures ? preferLinkedSignatures(all, protocol) : all,
      pending: pendingSlotItems(uploadQueue.getItems().filter((i) => i.ownerId === protocol.id)),
      inspectionDate: protocol.finalized_at ?? new Date().toISOString(),
      comparison,
    })
  }

  async function finalize() {
    if (!form || !row) return
    const problems = validateForFinalize(form, {
      staff: hasSlot(SIGNATURE_STAFF),
      customer: hasSlot(SIGNATURE_CUSTOMER),
    })
    if (unsavedDamages > 0) problems.unshift('Schäden noch nicht gespeichert: jeweils „Speichern“ drücken')
    if (paymentBlocked) problems.unshift('Zahlung offen: erst „Zahlung erfassen“, dann abschließen')
    setErrors([])
    setFinalizeErrors(problems)
    if (problems.length) return
    setBusy('Protokoll wird abgeschlossen …')
    try {
      const final = await finalizeProtocol(row.id, form)
      setRow(final)
      setScrollToDone(true)
      // Rechner-Buchungen: Annahme bzw. Rückgabe an CarHandling melden (Ticket zeigt dann denselben Stand)
      void reportCheckin(row.booking_id)
      await del(draftKey(row.booking_id, row.type)).catch(() => undefined)
      // Übergabe: mit der Unterschrift ist das Fahrzeug übergeben – zuerst abschließen (Animation startet sofort),
      // das PDF entsteht danach im Hintergrund der Animation
      const handed = type === 'handover' && booking?.status !== 'completed' ? await handOver() : null
      setBusy('PDF wird erstellt …')
      const file = await makePdf('final', form, final)
      setPdf(file)
      await addPdf(file.blob, owner(PDF_SLOT))
      setNotice(
        [
          handed ?? 'Protokoll abgeschlossen.',
          navigator.onLine ? 'PDF wird gespeichert und versendet.' : 'PDF wird hochgeladen, sobald wieder Netz da ist.',
        ].join(' '),
      )
    } catch (e) {
      setFinalizeErrors([(e as Error).message])
    } finally {
      setBusy(null)
    }
  }

  async function sharePdf() {
    if (!row || !form) return
    setBusy('PDF wird geladen …')
    setErrors([])
    try {
      let file = pdf
      if (!file && row.pdf_media_id) {
        const m = await getMedia(row.pdf_media_id)
        const url = await getMediaStore(m.provider).getViewUrl(fullRef(m), { expiresIn: 300 })
        const res = await fetch(url)
        if (!res.ok) throw new Error('PDF konnte nicht geladen werden')
        file = { blob: await res.blob(), filename: protocolFilename(type, booking!.plate, row.finalized_at ?? row.updated_at) }
      }
      if (!file) file = await makePdf(isFinal ? 'final' : 'draft', form, row)
      await sharePdfBlob(file.blob, file.filename)
    } catch (e) {
      setErrors([(e as Error).message])
    } finally {
      setBusy(null)
    }
  }

  // Admin: PDF eines abgeschlossenen Protokolls neu erstellen (z. B. nach korrigierter Unterschrift) und erneut senden
  async function regeneratePdf() {
    if (!row || !form) return
    setBusy('PDF wird neu erstellt …')
    setErrors([])
    try {
      const fresh = (await getProtocol(row.booking_id, row.type)) ?? row
      setRow(fresh)
      const file = await makePdf('final', form, fresh, true)
      setPdf(file)
      // Upload-Nachlauf verknüpft das neue PDF (pdf_media_id) und versendet die E-Mail erneut
      await addPdf(file.blob, owner(PDF_SLOT))
      setNotice('PDF neu erstellt. Es wird gespeichert und erneut versendet.')
    } catch (e) {
      setErrors([(e as Error).message])
    } finally {
      setBusy(null)
    }
  }

  async function resendMail() {
    if (!row) return
    setBusy('E-Mail wird versendet …')
    const status = await sendProtocolMail(row.id)
    const fresh = await getProtocol(row.booking_id, row.type)
    if (fresh) setRow(fresh)
    setNotice(status ? MAIL_STATUS[status] ?? status : null)
    setBusy(null)
  }

  /** Fahrzeug übergeben (Buchung abschließen); liefert den Hinweistext oder null bei Fehler */
  async function handOver(): Promise<string | null> {
    if (!row || !booking) return null
    setBusy('Fahrzeug wird übergeben …')
    try {
      const res = await moveVehicle(row.booking_id, null, 'Übergabe an Kunde')
      setBooking({ ...booking, status: 'completed' })
      setCelebrate(true)
      const text = ['Protokoll abgeschlossen, Fahrzeug übergeben.', keyHint(res.from, res.to, res.key_with_customer), ...res.warnings].filter(Boolean).join(' ')
      setNotice(text)
      return text
    } catch (e) {
      setErrors([(e as Error).message])
      return null
    } finally {
      setBusy(null)
    }
  }

  // Übergabezone: Protokoll vorbereiten, unterschrieben wird erst bei der Übergabe
  async function saveForLater() {
    if (!row || !form) return
    setBusy('Entwurf wird gespeichert …')
    try {
      if (navigator.onLine) await saveDraft(row.id, form)
      navigate(`/fahrzeuge/${row.booking_id}`)
    } catch (e) {
      setErrors([(e as Error).message])
      setBusy(null)
    }
  }

  async function onSignature(png: Blob) {
    if (!signing) return
    const slot = signing
    setSigning(null)
    try {
      await addSignature(png, owner(slot))
    } catch (e) {
      setErrors([(e as Error).message])
    }
  }

  const fieldsDisabled = isFinal || !!busy
  const paymentBlocked = type === 'handover' && handoverPaymentBlocked(booking)
  // Zuerst die Buchung selbst, danach offene Zusatzleistungen (seit 0.76.0)
  const extrasOpen = extrasOpenAmount(booking)
  const mainOpen = paymentOutstanding({ ...booking, extras_open_amount: 0 })

  async function saveOverride() {
    if (!booking) return
    setOverrideBusy(true)
    setOverrideError(null)
    try {
      await allowUnpaidHandover(booking.id, overrideReason)
      setBooking({ ...booking, payment_override_reason: overrideReason.trim() })
      setOverrideOpen(false)
      setFinalizeErrors([])
    } catch (e) {
      setOverrideError((e as Error).message)
    } finally {
      setOverrideBusy(false)
    }
  }
  // Annahme: Kunde nimmt den Schlüssel mit → Zustand (KM, Tank, …) lässt sich nicht erfassen (seit 0.69.0)
  const keyTaken = type === 'intake' && !!booking.key_with_customer
  async function toggleKeyTaken(on: boolean) {
    if (!booking) return
    setBusy('key')
    setErrors([])
    try {
      await setKeyWithCustomer(booking.id, on)
      setBooking({ ...booking, key_with_customer: on })
      update({ condition_recorded: !on })
    } catch (e) {
      setErrors([`Schlüssel: ${(e as Error).message}`])
    } finally {
      setBusy(null)
    }
  }
  const unsavedDamages = draftDamages.length + Object.values(dirtyDamages).filter(Boolean).length
  const canCheckIn = booking.status === 'booked' || booking.status === 'arrived'
  const checkinSlot = scannedSlot ?? recommendation?.code ?? null
  const handedOver = booking.status === 'completed'
  const isExtra = (slot?: string | null) => slot === EXTRA_SLOT || slot === LEGACY_SCHEIN_SLOT
  const extraMedia = media.filter((m) => isExtra(m.slot))
  const extraPending = pending.filter((p) => isExtra(p.slot))

  return (
    <div className="mx-auto flex max-w-screen-2xl flex-col gap-4 p-4 md:p-6">
      {/* Kopfzeile bleibt beim Scrollen im Protokoll stehen */}
      <header className="sticky top-0 z-20 -mx-4 -mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-ground/95 px-4 py-3 backdrop-blur md:-mx-6 md:-mt-6 md:px-6">
        <div className="flex items-center gap-3">
          <Link to={`/fahrzeuge/${booking.id}`} className="touch-target flex items-center justify-center rounded-lg hover:bg-chip" aria-label="Zurück">
            <Icon name="back" />
          </Link>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              {title} <span className="font-mono">{form.plate.trim().toUpperCase() || booking.plate}</span>
            </h1>
            <p className="text-sm text-subtle">
              {[booking.vehicle_model, booking.customer_name, isFinal && row.finalized_at ? `abgeschlossen ${formatDateTime(row.finalized_at)}` : 'Entwurf'].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted">
          {!isFinal && saveState === 'saving' && 'Speichert …'}
          {!isFinal && saveState === 'saved' && 'Entwurf gespeichert'}
          {!isFinal && saveState === 'local' && 'Änderung wird gespeichert …'}
          {!isFinal && saveState === 'offline' && 'Offline: Entwurf auf dem Gerät gesichert'}
          {!isFinal && saveState === 'error' && <span className="font-semibold text-danger">Nicht gespeichert</span>}
          <Button onClick={() => void sharePdf()} disabled={!!busy}>
            {isFinal ? 'PDF teilen / herunterladen' : 'PDF-Vorschau'}
          </Button>
        </div>
      </header>

      {!isFinal && saveState === 'error' && saveError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger-ink">
          <span>
            <strong>Speichern in der Datenbank fehlgeschlagen:</strong> {saveError}. Der Entwurf ist auf diesem Gerät gesichert.
          </span>
          <Button onClick={() => setRetry((n) => n + 1)}>Erneut versuchen</Button>
        </div>
      )}
      {!isFinal && <WarningList warnings={bookingWarnings(booking, type)} />}
      {notice && <p className="rounded-xl bg-ok-soft px-4 py-2 text-sm text-ok-ink" role="status">{notice}</p>}
      <ErrorList errors={errors} />

      {isFinal && (
        <div ref={doneRef} className="flex scroll-mt-24 flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm">
          <div className="text-sm">
            <p className="font-semibold">{title} abgeschlossen – nicht mehr änderbar.</p>
            <p className="text-subtle">
              {pdfPending
                ? 'PDF wartet auf den Upload …'
                : row.pdf_media_id
                  ? row.mail_status
                    ? `${MAIL_STATUS[row.mail_status]}${row.mail_error ? `: ${row.mail_error}` : ''}`
                    : 'PDF gespeichert, E-Mail wird vorbereitet …'
                  : 'PDF wird gespeichert …'}
            </p>
            {type === 'intake' && canCheckIn && scannedSlot && (
              <p className="mt-2 rounded-xl bg-accent-soft px-3 py-2 text-accent-dark">
                <span className="font-semibold">Gescannter Parkplatz {scannedSlot}</span>
              </p>
            )}
            {type === 'intake' && canCheckIn && !scannedSlot && recommendation && (
              <p className="mt-2 rounded-xl bg-accent-soft px-3 py-2 text-accent-dark">
                <span className="font-semibold">Empfohlener Parkplatz {recommendation.code}</span> – {recommendation.reason}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {row.pdf_media_id && row.mail_status !== 'sent' && (
              <Button onClick={() => void resendMail()} disabled={!!busy}>E-Mail erneut senden</Button>
            )}
            {isAdminProfile(profile) && !pdfPending && (
              <Button onClick={() => void regeneratePdf()} disabled={!!busy}>PDF neu erstellen & senden</Button>
            )}
            {type === 'intake' && canCheckIn && (
              <Button variant="primary" onClick={() => navigate(`/einchecken?booking=${booking.id}${checkinSlot ? `&platz=${encodeURIComponent(checkinSlot)}` : ''}`)}>
                {checkinSlot ? `Parken auf ${checkinSlot}` : 'Weiter zum Parken'}
              </Button>
            )}
            {type === 'handover' && !handedOver && (
              <Button variant="primary" onClick={() => void handOver()} disabled={!!busy}>Fahrzeug übergeben</Button>
            )}
            {(type === 'intake' ? !canCheckIn : handedOver) && (
              <Button variant="primary" onClick={() => navigate(`/fahrzeuge/${booking.id}`)}>Zum Fahrzeug</Button>
            )}
          </div>
          {type === 'intake' && canCheckIn && board.length > 0 && (
            <div className="flex w-full flex-col gap-2 border-t border-line pt-3">
              <p className="text-sm text-subtle">Oder Platz auf der Karte wählen:</p>
              {pickError && <p role="alert" className="text-sm text-danger">{pickError}</p>}
              <PlacePicker
                slots={board}
                chosenId={checkinSlot ? board.find((b) => b.code === checkinSlot)?.id ?? null : null}
                onPick={(slot) => {
                  const why = slot.occupancy >= slot.capacity ? `${slot.code} ist belegt${slot.plate ? ` (${slot.plate})` : ''}.`
                    : slot.locked ? lockedMessage(slot)
                      : slot.status === 'blocked' ? `${slot.code} ist nur mit Umparken erreichbar.`
                        : slot.area === 'transit' ? '„Unterwegs“ ist kein Parkplatz.'
                          : null
                  setPickError(why)
                  if (!why) navigate(`/einchecken?booking=${booking.id}&platz=${encodeURIComponent(slot.code)}`)
                }}
              />
            </div>
          )}
        </div>
      )}

      {comparison && (
        <div className={`rounded-2xl border px-4 py-3 text-sm ${comparison.newDamages.length ? 'border-danger/40 bg-danger-soft text-danger-ink' : 'border-line bg-surface'}`}>
          <p className="mb-1 font-semibold">Vergleich zur Annahme</p>
          <ul className="list-disc pl-5">
            {comparison.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      )}

      <fieldset disabled={fieldsDisabled} className="grid min-w-0 gap-4 lg:grid-cols-3">
        {/* Spalte 1: Basisdaten und Zustand */}
        <div className="flex min-w-0 flex-col gap-4">
          <Section title="Basisdaten">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <Field label="Mitarbeiter">
                <TextInput value={form.inspector_name} onChange={(e) => update({ inspector_name: e.target.value })} />
              </Field>
              <Field label="Kennzeichen">
                <TextInput value={form.plate} maxLength={15} autoCapitalize="characters" className="font-mono uppercase"
                  placeholder="z. B. M-AB 1234" onChange={(e) => update({ plate: e.target.value })} />
              </Field>
              <Field label={type === 'intake' ? 'Ort' : 'Von → Nach'} className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
                <TextInput value={form.location_text} onChange={(e) => update({ location_text: e.target.value })} />
              </Field>
            </div>
          </Section>

          {type === 'intake' && (
            <section className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 shadow-sm ${keyTaken ? 'border-warn bg-warn-soft' : 'border-line bg-surface'}`}>
              <div className="min-w-0">
                <h2 className="font-semibold">Schlüssel</h2>
                <p className={`text-sm ${keyTaken ? 'text-warn-ink' : 'text-subtle'}`}>
                  {keyTaken ? 'Kunde hat den Schlüssel mitgenommen. Fach bleibt leer, Zustand wird nicht erfasst, gebuchte Leistungen werden nicht als Aufgaben angelegt (Shuttle bleibt).' : 'Schlüssel bleibt bei uns.'}
                </p>
              </div>
              <Switch
                checked={keyTaken}
                disabled={fieldsDisabled}
                onChange={(on) => void toggleKeyTaken(on)}
                label="Schlüssel mitgenommen"
                ariaLabel="Kunde hat Schlüssel mitgenommen"
              />
            </section>
          )}

          <Section
            title="Zustand"
            aside={
              <Switch
                checked={form.condition_recorded}
                onChange={(on) => update({ condition_recorded: on })}
                label={form.condition_recorded ? 'erfassen' : 'nicht erfassen'}
                ariaLabel="Zustand erfassen"
              />
            }
          >
            {!form.condition_recorded ? (
              <p className="text-sm text-muted">
                {keyTaken && 'Schlüssel beim Kunden. '}Zustand wird nicht erfasst: Kilometerstand, Antrieb, Tank-/Ladestand und Bedingungen sind für den Abschluss nicht nötig und erscheinen nicht im PDF.
              </p>
            ) : <>
            {type === 'handover' && intake?.mileage != null ? (
              <MileageSinceIntake intakeMileage={intake.mileage} value={form.mileage} onChange={(mileage) => update({ mileage })} />
            ) : (
              <Field label="Kilometerstand (Dezimalkomma möglich)">
                <TextInput inputMode="decimal" value={form.mileage} placeholder="z. B. 84213,5" onChange={(e) => update({ mileage: e.target.value })} />
              </Field>
            )}
            <DrivePicker value={fuel} onChange={(v) => update({ fuel_type: v })} />
            {fuel && showsFuel(fuel) && (
              <FuelSlider value={form.fuel_level} disabled={fieldsDisabled} onChange={(v) => update({ fuel_level: v })} />
            )}
            {fuel && showsCharge(fuel) && (
              <ChargeSlider value={form.charge_level} disabled={fieldsDisabled} onChange={(v) => update({ charge_level: v })} />
            )}
            {!fuel && <p className="text-xs text-muted">Bitte den Antrieb wählen, dann erscheinen Tank- bzw. Ladestand.</p>}
            <div className="flex flex-col gap-1 text-sm font-medium text-subtle">
              Bedingungen bei der Prüfung
              <div className="flex flex-wrap gap-1.5">
                {INSPECTION_CONDITIONS.map((c) => {
                  const on = form.conditions.includes(c)
                  return (
                    <button key={c} type="button" aria-pressed={on}
                      onClick={() => update({ conditions: on ? form.conditions.filter((x) => x !== c) : [...form.conditions, c] })}
                      className={`touch-target rounded-full border px-3 text-sm ${on ? 'border-warn bg-warn-soft text-warn-ink' : 'border-line-strong bg-surface text-subtle'}`}>
                      {c}
                    </button>
                  )
                })}
              </div>
            </div>
            </>}
          </Section>

        </div>

        {/* Spalte 2: Fotos und Schäden */}
        <div className="flex min-w-0 flex-col gap-4">
          <Section title="Fotos">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
              {photoSlots(form.condition_recorded).map(({ slot, label }) => (
                <div key={slot} className={`flex flex-col gap-2 rounded-xl border p-2 ${hasSlot(slot) ? 'border-ok/50 bg-ok-soft' : 'border-dashed border-line-strong'}`}>
                  <span className="text-sm font-semibold">{slot === 'anzeige' ? gaugePhotoLabel(fuel) : label}{hasSlot(slot) ? ' ✓' : ''}</span>
                  <SlotPreview media={latest.get(slot)} pending={latestPending.get(slot)} />
                  {!isFinal && <PhotoCapture owner={owner(slot)} label={hasSlot(slot) ? 'Neu' : 'Foto'} single />}
                  {isFinal && !hasSlot(slot) && <span className="text-xs text-muted">kein Foto</span>}
                </div>
              ))}
            </div>
          </Section>

          <Section
            title="Schäden"
            aside={!isFinal && (
              <Button onClick={() => setDraftDamages((list) => [...list, { id: newDamageId(), pos: '', desc: '' }])}>
                + Schaden
              </Button>
            )}
          >
            {form.damages.length + draftDamages.length === 0 && <p className="text-sm text-muted">Keine Schäden erfasst.</p>}
            {[...form.damages.map((d) => ({ d, saved: true })), ...draftDamages.map((d) => ({ d, saved: false }))].map(({ d, saved }, i) => {
              const markers = [...form.damages, ...draftDamages].filter((x) => x.id !== d.id && x.pos).map((x) => x.pos)
              const isNew = !!comparison?.newDamages.some((n) => n.id === d.id)
              const photoSlot = damageSlot(d.id)
              return (
                <DamageCard
                  key={d.id}
                  damage={d}
                  index={i}
                  isNew={isNew}
                  markers={markers}
                  readOnly={fieldsDisabled}
                  onDirtyChange={(dirty) => setDirtyDamages((m) => (m[d.id] === dirty ? m : { ...m, [d.id]: dirty }))}
                  confirmation={damageConfirm?.id === d.id ? damageConfirm.state : null}
                  onSave={(entry) => {
                    damagePending.current = entry.id
                    setDamageConfirm({ id: entry.id, state: 'saving' })
                    if (saved) update({ damages: form.damages.map((x) => (x.id === entry.id ? entry : x)) })
                    else {
                      update({ damages: [...form.damages, entry] })
                      setDraftDamages((list) => list.filter((x) => x.id !== entry.id))
                    }
                  }}
                  onRemove={() => {
                    if (saved) update({ damages: form.damages.filter((x) => x.id !== d.id) })
                    setDraftDamages((list) => list.filter((x) => x.id !== d.id))
                  }}
                  photo={
                    <>
                      <SlotPreview media={latest.get(photoSlot)} pending={latestPending.get(photoSlot)} />
                      {!isFinal && <PhotoCapture owner={owner(photoSlot)} label={hasSlot(photoSlot) ? 'Foto ersetzen' : 'Foto'} single />}
                    </>
                  }
                />
              )
            })}
          </Section>

          <Section title="Weitere Fotos" aside={!isFinal && <PhotoCapture owner={owner(EXTRA_SLOT)} label="Hinzufügen" />}>
            {extraMedia.length + extraPending.length === 0 ? (
              <p className="text-sm text-muted">Optional, z. B. Innenraum oder Tacho.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {extraMedia.map((m) => <MediaThumb key={m.id} media={m} />)}
                {extraPending.map((p) => <PendingThumb key={p.id} item={p} />)}
              </div>
            )}
          </Section>
        </div>

        {/* Spalte 3: Bestätigung */}
        <div className="flex min-w-0 flex-col gap-4">
          <Section id="bestaetigung" title="Bestätigung">
            <Field label="Bemerkung">
              <textarea rows={3} value={form.remarks} onChange={(e) => update({ remarks: e.target.value })}
                className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-base md:text-sm" />
            </Field>
            <Field label="Name Kunde">
              <TextInput value={form.customer_signer_name} onChange={(e) => update({ customer_signer_name: e.target.value })} />
            </Field>
            {([
              [SIGNATURE_CUSTOMER, 'Unterschrift Kunde'],
              [SIGNATURE_STAFF, 'Unterschrift Mitarbeiter'],
            ] as const).map(([slot, label]) => (
              <div key={slot} className="flex flex-col gap-2">
                <span className="text-sm font-medium text-subtle">{label}</span>
                <div className="flex items-center gap-3">
                  {hasSlot(slot) ? (
                    <SignatureImage media={latest.get(slot)} pending={latestPending.get(slot)} />
                  ) : (
                    <span className="text-sm text-muted">fehlt</span>
                  )}
                  {!isFinal && !hasSlot(slot) && <Button onClick={() => setSigning(slot)}>Unterschreiben</Button>}
                  {/* schon unterschrieben: nur ein kleiner Link, damit man nicht versehentlich neu unterschreibt */}
                  {!isFinal && hasSlot(slot) && (
                    <button type="button" onClick={() => setSigning(slot)}
                      className="ml-auto shrink-0 self-end px-1 py-0.5 text-xs text-subtle underline underline-offset-2 hover:text-ink">
                      Neu unterschreiben
                    </button>
                  )}
                </div>
              </div>
            ))}
            <p className="text-xs text-muted">
              {type === 'intake'
                ? 'Kunde bestätigt den dokumentierten Zustand und die gebuchten Leistungen.'
                : 'Kunde bestätigt die Rückgabe des Fahrzeugs im dokumentierten Zustand.'}
            </p>
            {!isFinal && paymentBlocked && (
              <div role="alert" className="flex flex-col gap-2 rounded-xl border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger-ink">
                <p>
                  {mainOpen ? (
                    <>
                      <strong>Zahlung offen{booking.price_total != null ? ` (${formatMoney(Number(booking.price_total))})` : ''}.</strong>{' '}
                      {booking.payment_status === 'partial' ? 'Die Buchung ist nur teilweise bezahlt. ' : ''}
                      {extrasOpen > 0 ? `Dazu Zusatzkosten: Zusatzleistungen, Strom, Tanken (${formatMoney(extrasOpen)}). ` : ''}
                    </>
                  ) : (
                    <><strong>Zusatzkosten nicht bezahlt ({formatMoney(extrasOpen)}).</strong>{' '}</>
                  )}
                  Das Fahrzeug kann erst nach der Zahlung übergeben werden.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" onClick={() => setPaymentOpen(true)} disabled={!!busy}>Zahlung erfassen</Button>
                  {isAdminProfile(profile) && (
                    <Button onClick={() => { setOverrideReason(''); setOverrideError(null); setOverrideOpen(true) }} disabled={!!busy}>
                      Ohne Zahlung übergeben …
                    </Button>
                  )}
                </div>
              </div>
            )}
            <ErrorList errors={finalizeErrors} />
            {!isFinal && (
              <>
                <Button variant="primary" className="w-full" onClick={() => void finalize()} disabled={!!busy}>
                  {type === 'handover' && !handedOver ? 'Abschließen & Fahrzeug übergeben' : 'Abschließen & PDF senden'}
                </Button>
                {type === 'handover' && !handedOver && (
                  <Button className="w-full" onClick={() => void saveForLater()} disabled={!!busy}>
                    Entwurf speichern – Unterschrift bei Übergabe
                  </Button>
                )}
                <p className="text-xs text-muted">
                  PDF im Layout Vehicle Protocol Pro V2. Im Prototyp nur an die Testadresse, nicht an {booking.customer_email ?? 'den Kunden'}.
                </p>
              </>
            )}
          </Section>
        </div>
      </fieldset>

      {celebrate && <HandoverCelebration plate={booking.plate} onDone={() => setCelebrate(false)} />}

      {busy && <p className="fixed inset-x-0 bottom-24 mx-auto w-fit rounded-full bg-ink px-4 py-2 text-sm text-white shadow-lg md:bottom-6" role="status">{busy}</p>}

      {signing && (
        <Dialog title={signing === SIGNATURE_CUSTOMER ? 'Unterschrift Kunde' : 'Unterschrift Mitarbeiter'} onClose={() => setSigning(null)}>
          <SignaturePad
            label={signing === SIGNATURE_CUSTOMER ? `${form.customer_signer_name || 'Kunde'} unterschreibt hier` : `${form.inspector_name} unterschreibt hier`}
            onCancel={() => setSigning(null)}
            onConfirm={(png) => void onSignature(png)}
          />
        </Dialog>
      )}
      {paymentOpen && (
        <PaymentDialog booking={booking} onClose={() => setPaymentOpen(false)}
          onSaved={() => {
            setPaymentOpen(false)
            // Buchung, Zusatzleistungen und Strom sind in einem Schritt kassiert
            setBooking({ ...booking, payment_status: booking.payment_status === 'refunded' ? 'refunded' : 'paid', extras_open_amount: 0,
              charging_paid_at: booking.charging_amount != null ? new Date().toISOString() : booking.charging_paid_at,
              fuel_paid_at: booking.fuel_amount != null ? new Date().toISOString() : booking.fuel_paid_at })
            setFinalizeErrors([])
            setNotice('Zahlung erfasst. Das Protokoll kann jetzt abgeschlossen werden.')
          }} />
      )}
      {overrideOpen && (
        <Dialog title="Ohne Zahlung übergeben?" onClose={() => setOverrideOpen(false)}
          footer={<>
            <Button onClick={() => setOverrideOpen(false)}>Abbrechen</Button>
            <Button variant="primary" disabled={overrideBusy || overrideReason.trim().length < 3} onClick={() => void saveOverride()}>
              {overrideBusy ? 'Wird gespeichert …' : 'Freigeben'}
            </Button>
          </>}>
          <div className="flex flex-col gap-3">
            <p className="text-sm text-subtle">
              Nur im Ausnahmefall, z. B. Firmenkunde zahlt per Rechnung. Die Begründung steht im Rückgabeprotokoll.
            </p>
            <Field label="Begründung">
              <TextInput value={overrideReason} maxLength={300} autoFocus placeholder="z. B. Zahlung per Rechnung vereinbart"
                onChange={(e) => setOverrideReason(e.target.value)} />
            </Field>
            <ErrorList errors={overrideError ? [overrideError] : []} />
          </div>
        </Dialog>
      )}
    </div>
  )
}
