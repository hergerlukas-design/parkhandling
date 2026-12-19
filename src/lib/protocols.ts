import type { FuelType, Media, PaymentStatus, ProtocolType } from '../types/domain'
import { uploadQueue } from './media/mediaService'
import type { QueueItem } from './media/uploadQueue'
import type { PdfData, PdfLabels } from './pdf/generatePdf'
import { supabase } from './supabase'

function db() {
  if (!supabase) throw new Error('Supabase ist nicht konfiguriert')
  return supabase
}

// ---------------------------------------------------------------------------
// Stammlisten (aus fahrzeug-protokolle-v2)
// ---------------------------------------------------------------------------

export const SITE_NAME = 'Park&Fly Münchner Strasse 60, 85467 Neuching'

export const INSPECTION_CONDITIONS = ['Verschmutzung', 'Regen', 'Dunkelheit', 'Schlechtes Licht'] as const

/** Schadenspositionen (deutsche Schlüssel wie in der PDF-Vorlage) */
export const DAMAGE_POSITIONS = [
  'Motorhaube', 'Dach', 'Frontscheibe', 'Heckscheibe', 'Innenraum',
  'Spiegel links', 'Spiegel rechts',
  'Scheinwerfer links', 'Scheinwerfer rechts', 'Stoßfänger vorne', 'Kennzeichen vorne',
  'Stoßfänger hinten', 'Kennzeichen hinten', 'Rückleuchte links', 'Rückleuchte rechts',
  'Kotflügel vorne links', 'Kotflügel vorne rechts', 'Kotflügel hinten links', 'Kotflügel hinten rechts',
  'Tür vorne links', 'Tür vorne rechts', 'Tür hinten links', 'Tür hinten rechts',
  'Seitenscheibe vorne links', 'Seitenscheibe vorne rechts', 'Seitenscheibe hinten links', 'Seitenscheibe hinten rechts',
  'Reifen vorne links', 'Reifen vorne rechts', 'Reifen hinten links', 'Reifen hinten rechts',
  'Felge vorne links', 'Felge vorne rechts', 'Felge hinten links', 'Felge hinten rechts',
] as const

export const PHOTO_SLOTS = [
  { slot: 'vorne', label: 'Vorne' },
  { slot: 'hinten', label: 'Hinten' },
  { slot: 'links', label: 'Links' },
  { slot: 'rechts', label: 'Rechts' },
  { slot: 'anzeige', label: 'Tank-/Ladestand' },
] as const

/** Foto-Slots des Formulars: ohne Zustandserfassung entfällt das Tank-/Ladestand-Foto */
export function photoSlots(conditionRecorded: boolean) {
  return conditionRecorded ? PHOTO_SLOTS : PHOTO_SLOTS.filter((s) => s.slot !== 'anzeige')
}

/** Bis 0.27: Foto vom Fahrzeugschein; vorhandene Fotos erscheinen unter „Weitere Fotos“ */
export const LEGACY_SCHEIN_SLOT = 'schein'

/** Beschriftung des Anzeige-Fotos nach Antriebsart */
export function gaugePhotoLabel(fuel: FuelType | null): string {
  if (fuel === 'electric') return 'Ladestand'
  if (fuel === 'hybrid') return 'Tank-/Ladestand'
  return 'Tankanzeige'
}

export const SIGNATURE_STAFF = 'signature'
export const SIGNATURE_CUSTOMER = 'signature_customer'
export const EXTRA_SLOT = 'zusatz'
export const PDF_SLOT = 'pdf'
export const damageSlot = (damageId: string) => `schaden_${damageId}`

export const PROTOCOL_TITLE: Record<ProtocolType, string> = {
  intake: 'Annahmeprotokoll',
  handover: 'Übergabeprotokoll',
}

// ---------------------------------------------------------------------------
// Datentypen
// ---------------------------------------------------------------------------

export interface DamageEntry {
  /** Stabile ID (Foto-Slot schaden_<id>), damit Löschen die Fotozuordnung nicht verschiebt */
  id: string
  /** Position aus der Schadensgrafik, z. B. "Tür vorne links" */
  pos: string
  /** Freitext, z. B. "Kratzer, ca. 10 cm, oberflächlich" */
  desc: string
}

/** Gespeicherter Schaden; vor 0.13.0 mit Art (type) und Intensität (int) statt Freitext */
export type StoredDamage = Partial<DamageEntry> & { type?: string; int?: string }

/** Ältere Einträge (Art + Intensität) in einen Freitext überführen */
export function normalizeDamage(d: StoredDamage): DamageEntry {
  return {
    id: d.id ?? newDamageId(),
    pos: d.pos ?? '',
    desc: d.desc ?? [d.type, d.int].filter(Boolean).join(', '),
  }
}

/** Tankstand in Segmenten (0 = leer, 8 = voll); Slider in der UI */
export const FUEL_SEGMENTS = 8

export interface ProtocolForm {
  inspector_name: string
  location_text: string
  /** Kennzeichen (aus der Buchung vorbelegt, korrigierbar; geht in die Buchung) */
  plate: string
  /** Antrieb laut Protokoll (geht in die Buchung); steuert Tank- und Ladestand */
  fuel_type: FuelType | null
  /** Karte „Zustand“ an (Standard). Aus: KM-Stand, Tank-/Ladestand und Bedingungen weder Pflicht noch im PDF */
  condition_recorded: boolean
  /** Eingabe mit Dezimalkomma, z. B. „84213,5“ */
  mileage: string
  fuel_level: number | null
  /** Ladestand in Prozent (0–100) */
  charge_level: number | null
  conditions: string[]
  damages: DamageEntry[]
  remarks: string
  customer_signer_name: string
}

export interface ProtocolRow {
  id: string
  booking_id: string
  type: ProtocolType
  status: 'draft' | 'final'
  inspector_name: string | null
  location_text: string | null
  /** nicht mehr erfasst (bis 0.41.0) */
  vin: string | null
  plate: string | null
  fuel_type: FuelType | null
  /** Zustand erfasst (seit 0.52.0; false = Karte „Zustand“ ausgeschaltet) */
  condition_recorded: boolean
  /** numeric(10,1) – Punkt in der Datenbank */
  mileage: number | null
  /** smallint 0–8 */
  fuel_level: number | null
  /** Prozent 0–100, Elektro und Hybrid (seit 0.16.0, Regler seit 0.42.0) */
  charge_level: number | null
  conditions: string[]
  damages: StoredDamage[]
  remarks: string | null
  customer_signer_name: string | null
  signature_media_id: string | null
  customer_signature_media_id: string | null
  pdf_media_id: string | null
  finalized_at: string | null
  sent_at: string | null
  mail_status: 'sent' | 'not_configured' | 'failed' | 'disabled' | null
  mail_error: string | null
  created_at: string
  updated_at: string
}

export interface ProtocolBooking {
  id: string
  plate: string
  vehicle_model: string | null
  fuel_type: FuelType | null
  customer_name: string
  customer_email: string | null
  status: string
  start_at: string
  end_at: string
  /** Für die Warnungen (Zahlung offen), seit 0.53.0 */
  source?: string | null
  payment_status?: PaymentStatus | null
  price_total?: number | null
  /** schon bezahlter Betrag (bei „teilweise“ wird nur der Rest kassiert, seit 0.78.0) */
  paid_amount?: number | string | null
  /** Admin-Freigabe der Übergabe ohne Zahlung (seit 0.63.0) */
  payment_override_reason?: string | null
  /** Offene Zusatzleistungen (seit 0.76.0) */
  extras_open_amount?: number | string | null
  /** Strom aus erledigten Lade-Aufgaben (seit 0.78.0) */
  charging_kwh?: number | string | null
  charging_amount?: number | string | null
  charging_paid_at?: string | null
  fuel_amount?: number | string | null
  fuel_paid_at?: string | null
  /** Kunde hat den Schlüssel mitgenommen (Karte im Annahmeprotokoll, seit 0.69.0) */
  key_with_customer?: boolean
}

export function newDamageId(): string {
  return Math.random().toString(36).slice(2, 10)
}

/** Tankstand bei Verbrenner und Hybrid, Ladestand bei Elektro und Hybrid */
export const showsFuel = (fuel: FuelType | null) => fuel !== 'electric'
export const showsCharge = (fuel: FuelType | null) => fuel === 'electric' || fuel === 'hybrid'

/** Antrieb im Protokoll (Auswahl-Knöpfe) */
export const DRIVE_OPTIONS: { value: FuelType; label: string }[] = [
  { value: 'combustion', label: 'Verbrenner' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'electric', label: 'Elektro' },
]

export function driveLabel(fuel: FuelType | null): string {
  return DRIVE_OPTIONS.find((o) => o.value === fuel)?.label ?? ''
}

export function defaultLocation(type: ProtocolType, customerName: string): string {
  return type === 'intake' ? SITE_NAME : `${SITE_NAME} → ${customerName}`
}

/** Zeitpunkt der zuletzt erledigten Tank- bzw. Ladeaufgabe der Buchung (null = keine) */
export interface RefillInfo {
  fuelDoneAt: string | null
  chargeDoneAt: string | null
}

/** Ladestand, der nach erledigter Ladeaufgabe vorgeschlagen wird (im Protokoll änderbar) */
export const CHARGED_LEVEL = 100

/**
 * Tank-/Ladestand im Übergabeprotokoll vorschlagen (seit 0.78.0): nach erledigtem Tanken voll,
 * nach erledigtem Laden 100 %, sonst der Stand der Annahme. Ein im Entwurf schon eingetragener
 * Wert bleibt, außer die Aufgabe wurde erst danach erledigt (dann ist er veraltet).
 */
export function handoverLevels(
  row: Pick<ProtocolRow, 'status' | 'updated_at' | 'fuel_level' | 'charge_level'> | null,
  intake: Pick<ProtocolRow, 'fuel_level' | 'charge_level'> | null | undefined,
  refill: RefillInfo | null | undefined,
): { fuel_level: number | null; charge_level: number | null } {
  const pick = (saved: number | null | undefined, doneAt: string | null | undefined, full: number, fromIntake: number | null | undefined) => {
    if (row?.status === 'final') return saved ?? null
    const stale = !!doneAt && !!row && row.updated_at < doneAt
    if (saved != null && !stale) return saved
    if (doneAt) return full
    return saved ?? fromIntake ?? null
  }
  return {
    fuel_level: pick(row?.fuel_level, refill?.fuelDoneAt, FUEL_SEGMENTS, intake?.fuel_level),
    charge_level: pick(row?.charge_level, refill?.chargeDoneAt, CHARGED_LEVEL, intake?.charge_level),
  }
}

/** Erledigte Tank-/Ladeaufgaben der Buchung (für die Vorbelegung im Übergabeprotokoll) */
export async function getRefillInfo(bookingId: string): Promise<RefillInfo> {
  const { data, error } = await db()
    .from('tasks')
    .select('type, done_at')
    .eq('booking_id', bookingId)
    .in('type', ['fuel', 'charge'])
    .eq('status', 'done')
  if (error) throw new Error(error.message)
  const latest = (type: string) =>
    (data ?? []).filter((t) => t.type === type).map((t) => (t.done_at as string | null) ?? '1970-01-01T00:00:00Z').sort().at(-1) ?? null
  return { fuelDoneAt: latest('fuel'), chargeDoneAt: latest('charge') }
}

/** Formular aus gespeichertem Protokoll bzw. Vorgaben (bei Übergabe aus der Annahme übernommen). */
export function formFromRow(
  row: ProtocolRow | null,
  ctx: { type: ProtocolType; booking: ProtocolBooking; inspectorName: string; intake?: ProtocolRow | null; refill?: RefillInfo | null },
): ProtocolForm {
  const base = ctx.intake
  const levels =
    ctx.type === 'handover'
      ? handoverLevels(row, base, ctx.refill)
      : { fuel_level: row?.fuel_level ?? null, charge_level: row?.charge_level ?? null }
  return {
    inspector_name: row?.inspector_name ?? ctx.inspectorName,
    location_text: row?.location_text ?? defaultLocation(ctx.type, ctx.booking.customer_name),
    plate: row?.plate ?? base?.plate ?? ctx.booking.plate,
    fuel_type: row?.fuel_type ?? base?.fuel_type ?? ctx.booking.fuel_type ?? null,
    // Übergabe: wurde bei der Annahme kein Zustand erfasst, auch hier nicht (umstellbar, seit 0.78.0)
    condition_recorded: row?.condition_recorded ?? !(ctx.type === 'handover' && base?.condition_recorded === false),
    // Übergabe: KM-Stand der Annahme übernehmen, dazu kommen nur die Meter bis zum Kunden
    mileage: row?.mileage != null ? formatMileage(row.mileage) : base?.mileage != null ? formatMileage(base.mileage) : '',
    fuel_level: levels.fuel_level,
    charge_level: levels.charge_level,
    conditions: row?.conditions ?? [],
    damages: (row?.damages ?? []).map(normalizeDamage),
    remarks: row?.remarks ?? '',
    customer_signer_name: row?.customer_signer_name ?? ctx.booking.customer_name,
  }
}

/** Gespeicherter Wert zur Anzeige: Dezimalkomma, ganze Zahlen ohne „,0“ */
export function formatMileage(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace('.', ',')
}

/**
 * Kilometerstand eingeben: Dezimalkomma („84213,5“), Tausendertrenner („84.213“ oder „84 213“)
 * und eine Nachkommastelle. Liefert den Wert mit Punkt-Semantik für die Datenbank.
 */
export function parseMileage(value: string): number | null {
  const s = value.trim().replace(/\s/g, '')
  let normalized: string
  if (/^\d{1,3}(\.\d{3})+(,\d)?$/.test(s)) normalized = s.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,7}([.,]\d)?$/.test(s)) normalized = s.replace(',', '.')
  else return null
  const n = Number(normalized)
  return Number.isFinite(n) && n <= 9_999_999.9 ? Math.round(n * 10) / 10 : null
}

/** Ab dieser Strecke seit der Annahme weist das Formular auf eine mögliche Fehleingabe hin */
export const MILEAGE_EXTRA_WARN_KM = 5

/** Pflichtangaben vor dem Abschließen */
export function validateForFinalize(
  form: ProtocolForm,
  signatures: { staff: boolean; customer: boolean },
): string[] {
  const errors: string[] = []
  const fuel = form.fuel_type
  if (!form.inspector_name.trim()) errors.push('Name des Mitarbeiters fehlt')
  if (!form.plate.trim()) errors.push('Kennzeichen fehlt')
  // Zustand ausgeschaltet: KM-Stand, Antrieb, Tank- und Ladestand sind für den Abschluss nicht nötig
  if (form.condition_recorded) {
    if (parseMileage(form.mileage) == null) errors.push('Kilometerstand fehlt oder ist ungültig')
    if (!fuel) errors.push('Antrieb wählen (Verbrenner, Hybrid oder Elektro)')
    else {
      if (showsFuel(fuel) && form.fuel_level == null) errors.push('Tankstand fehlt')
      if (showsCharge(fuel) && form.charge_level == null) errors.push('Ladestand fehlt')
    }
  }
  for (const [i, d] of form.damages.entries()) {
    if (!d.pos || !d.desc.trim()) errors.push(`Schaden ${i + 1}: Position und Beschreibung angeben`)
  }
  if (!form.customer_signer_name.trim()) errors.push('Name des Kunden fehlt')
  if (!signatures.staff) errors.push('Unterschrift Mitarbeiter fehlt')
  if (!signatures.customer) errors.push('Unterschrift Kunde fehlt')
  return errors
}

// ---------------------------------------------------------------------------
// Vergleich Übergabe ↔ Annahme
// ---------------------------------------------------------------------------

export interface Comparison {
  mileageDiff: number | null
  /** Differenz in Segmenten */
  fuelDiff: number | null
  /** Differenz in Prozentpunkten */
  chargeDiff: number | null
  newDamages: DamageEntry[]
  lines: string[]
}


export function compareWithIntake(
  intake: Pick<ProtocolRow, 'mileage' | 'fuel_level' | 'charge_level' | 'damages'> | null,
  form: ProtocolForm,
): Comparison {
  const off = !form.condition_recorded
  const mileage = off ? null : parseMileage(form.mileage)
  const mileageDiff = intake?.mileage != null && mileage != null ? Math.round((mileage - intake.mileage) * 10) / 10 : null
  const fuelDiff = !off && intake?.fuel_level != null && form.fuel_level != null ? form.fuel_level - intake.fuel_level : null
  const chargeDiff =
    !off && intake?.charge_level != null && form.charge_level != null ? form.charge_level - intake.charge_level : null
  // Freitext lässt sich nicht verlässlich vergleichen: neu ist ein Schaden an einer Position ohne Schaden bei der Annahme
  const known = new Set((intake?.damages ?? []).map((d) => d.pos))
  const newDamages = intake ? form.damages.filter((d) => d.pos && !known.has(d.pos)) : []
  const sign = (n: number) => (n > 0 ? `+${n}` : String(n))
  const lines: string[] = []
  if (!intake) {
    lines.push('Kein Annahmeprotokoll vorhanden')
  } else {
    if (mileageDiff != null) lines.push(`KM seit Annahme: ${sign(mileageDiff)} km (Annahme ${formatMileage(intake.mileage!)} km)`)
    if (fuelDiff != null) lines.push(`Tank: ${sign(fuelDiff)} Segmente (Annahme ${intake.fuel_level}/${FUEL_SEGMENTS})`)
    if (chargeDiff != null) lines.push(`Ladestand: ${sign(chargeDiff)} % (Annahme ${intake.charge_level} %)`)
    lines.push(
      newDamages.length
        ? `Neue Schäden seit Annahme: ${newDamages.map((d) => (d.desc.trim() ? `${d.pos} (${d.desc.trim()})` : d.pos)).join(', ')}`
        : 'Keine neuen Schäden seit Annahme',
    )
  }
  return { mileageDiff, fuelDiff, chargeDiff, newDamages, lines }
}

// ---------------------------------------------------------------------------
// PDF-Daten
// ---------------------------------------------------------------------------

/** Ohne Checkliste rücken die Abschnitte der Vorlage eins nach vorn */
const SECTION_LABELS: Partial<PdfLabels> = {
  section4: '3. Bemerkungen',
  section5: '4. Fotodokumentation',
  section6: '5. Erfasste Schäden',
  section7: '6. Weitere Fotos',
}

/** Ohne Zustand entfällt zusätzlich Abschnitt 2 (Technik & Betriebsstoffe) */
const SECTION_LABELS_NO_CONDITION: Partial<PdfLabels> = {
  section4: '2. Bemerkungen',
  section5: '3. Fotodokumentation',
  section6: '4. Erfasste Schäden',
  section7: '5. Weitere Fotos',
}

/** Beschriftungen der Vorlage für Park & Fly */
export function pdfLabels(type: ProtocolType, fuel: FuelType | null = null, conditionRecorded = true): Partial<PdfLabels> {
  const photo = { vorne: 'Vorne', hinten: 'Hinten', links: 'Links', rechts: 'Rechts', anzeige: gaugePhotoLabel(fuel) }
  const sections = conditionRecorded ? SECTION_LABELS : SECTION_LABELS_NO_CONDITION
  return type === 'intake'
    ? { ...sections, photo, carrier_sig: 'Übergabe durch Kunde', creator_sig_label: 'Annahme durch (Mitarbeiter)', creator: 'Mitarbeiter' }
    : {
        ...sections,
        photo,
        title_transfer: 'Fahrzeug-Übergabeprotokoll',
        creator: 'Mitarbeiter',
        receiver: 'Kunde',
        sig_creator: 'Mitarbeiter',
        sig_receiver: 'Kunde',
        transfer_type_label: 'Art',
      }
}

/** Neuestes Medium je Slot; Zusatzfotos in Aufnahmereihenfolge */
export function pickSlotUrls(items: { slot: string | null; url: string; created_at: string }[]): Record<string, string> {
  const sorted = [...items].sort((a, b) => a.created_at.localeCompare(b.created_at))
  const out: Record<string, string> = {}
  let extra = 0
  for (const m of sorted) {
    if (!m.slot || m.slot === PDF_SLOT) continue
    if (m.slot === EXTRA_SLOT || m.slot === LEGACY_SCHEIN_SLOT) out[`zusatz_${extra++}`] = m.url
    else out[m.slot] = m.url
  }
  return out
}

export function buildPdfData(input: {
  type: ProtocolType
  status: 'draft' | 'final'
  form: ProtocolForm
  booking: ProtocolBooking
  /** URLs je Slot (vorne, schaden_<id>, zusatz_<n>, signature, signature_customer) */
  slotUrls: Record<string, string>
  inspectionDate: string
  comparison?: Comparison | null
}): PdfData {
  const { type, form, booking, slotUrls } = input
  const photos: Record<string, string> = {}
  for (const { slot } of photoSlots(form.condition_recorded)) if (slotUrls[slot]) photos[slot] = slotUrls[slot]
  for (const [k, v] of Object.entries(slotUrls)) if (k.startsWith('zusatz_')) photos[k] = v
  form.damages.forEach((d, i) => {
    const url = slotUrls[damageSlot(d.id)]
    if (url) photos[`schaden_${i}`] = url
  })
  if (slotUrls[SIGNATURE_STAFF]) photos.signature = slotUrls[SIGNATURE_STAFF]
  if (slotUrls[SIGNATURE_CUSTOMER]) {
    photos[type === 'intake' ? 'signature_carrier' : 'signature_receiver'] = slotUrls[SIGNATURE_CUSTOMER]
  }

  const remarks = [
    // Seit 0.69.1: Schlüssel beim Kunden steht im Annahme-PDF
    type === 'intake' && booking.key_with_customer
      ? `Schlüssel: vom Kunden mitgenommen${form.condition_recorded ? '' : ' (Zustand daher nicht erfasst)'}`
      : '',
    type === 'intake' && form.customer_signer_name ? `Fahrzeug übergeben von: ${form.customer_signer_name}` : '',
    type === 'handover' && booking.payment_override_reason && (booking.payment_status !== 'paid' || Number(booking.extras_open_amount ?? 0) > 0)
      ? `Übergabe ohne Zahlung freigegeben (Admin): ${booking.payment_override_reason}`
      : '',
    ...(input.comparison?.lines ?? []),
    form.remarks.trim(),
  ]
    .filter(Boolean)
    .join('\n')

  return {
    protocol_type: type === 'intake' ? 'annahme' : 'transfer',
    status: input.status,
    inspector_name: form.inspector_name,
    location: form.location_text,
    odometer: form.condition_recorded ? parseMileage(form.mileage) : null,
    condition_recorded: form.condition_recorded,
    fuel_level: form.condition_recorded && showsFuel(form.fuel_type) ? form.fuel_level : null,
    charge_level: form.condition_recorded && showsCharge(form.fuel_type) ? form.charge_level : null,
    remarks,
    inspection_date: input.inspectionDate,
    license_plate: form.plate.trim() || booking.plate,
    brand_model: booking.vehicle_model ?? '',
    drive: driveLabel(form.fuel_type),
    photos,
    conditions: form.condition_recorded ? form.conditions : [],
    damage_records: form.damages.map(({ pos, desc }) => ({ pos, desc: desc.trim() })),
    receiver_name: type === 'handover' ? form.customer_signer_name : undefined,
    transfer_type: type === 'handover' ? 'Rückgabe an Kunde' : undefined,
  }
}

// ---------------------------------------------------------------------------
// Datenbank
// ---------------------------------------------------------------------------

const PROTOCOL_COLUMNS =
  'id, booking_id, type, status, inspector_name, location_text, vin, plate, fuel_type, condition_recorded, mileage, fuel_level, charge_level, conditions, damages, remarks, customer_signer_name, signature_media_id, customer_signature_media_id, pdf_media_id, finalized_at, sent_at, mail_status, mail_error, created_at, updated_at'

export async function getProtocolBooking(bookingId: string): Promise<ProtocolBooking> {
  const { data, error } = await db()
    .from('bookings')
    .select('id, plate, vehicle_model, fuel_type, customer_name, customer_email, status, start_at, end_at, source, payment_status, price_total, paid_amount, payment_override_reason, key_with_customer, extras_open_amount, charging_kwh, charging_amount, charging_paid_at, fuel_amount, fuel_paid_at')
    .eq('id', bookingId)
    .single()
  if (error) throw new Error(error.message)
  return data as ProtocolBooking
}

export async function listProtocols(bookingId: string): Promise<ProtocolRow[]> {
  const { data, error } = await db().from('protocols').select(PROTOCOL_COLUMNS).eq('booking_id', bookingId)
  if (error) throw new Error(error.message)
  return (data ?? []) as ProtocolRow[]
}

export async function getProtocol(bookingId: string, type: ProtocolType): Promise<ProtocolRow | null> {
  const { data, error } = await db()
    .from('protocols')
    .select(PROTOCOL_COLUMNS)
    .eq('booking_id', bookingId)
    .eq('type', type)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as ProtocolRow | null) ?? null
}

/** Entwurf anlegen (idempotent über booking_id + type) */
export async function getOrCreateDraft(bookingId: string, type: ProtocolType, init: ProtocolForm): Promise<ProtocolRow> {
  const existing = await getProtocol(bookingId, type)
  if (existing) return existing
  const { data, error } = await db()
    .from('protocols')
    .insert({ booking_id: bookingId, type, status: 'draft', ...formToColumns(init) })
    .select(PROTOCOL_COLUMNS)
    .single()
  if (error) {
    // Parallel angelegt (anderes Gerät) → vorhandenen Entwurf verwenden
    if (error.code === '23505') {
      const again = await getProtocol(bookingId, type)
      if (again) return again
    }
    throw new Error(error.message)
  }
  return data as ProtocolRow
}

function formToColumns(form: ProtocolForm) {
  return {
    inspector_name: form.inspector_name.trim() || null,
    location_text: form.location_text.trim() || null,
    plate: form.plate.trim().toUpperCase() || null,
    fuel_type: form.fuel_type,
    // Zustand ausgeschaltet: als „nicht erfasst“ speichern (Vergleich bei der Übergabe, PDF)
    condition_recorded: form.condition_recorded,
    mileage: form.condition_recorded ? parseMileage(form.mileage) : null,
    // Nur was zum Antrieb passt (Wechsel des Antriebs lässt sonst alte Werte stehen)
    fuel_level: form.condition_recorded && showsFuel(form.fuel_type) ? form.fuel_level : null,
    charge_level: form.condition_recorded && showsCharge(form.fuel_type) ? form.charge_level : null,
    conditions: form.condition_recorded ? form.conditions : [],
    damages: form.damages,
    remarks: form.remarks.trim() || null,
    customer_signer_name: form.customer_signer_name.trim() || null,
  }
}

/** Entwurf in der Datenbank speichern; gilt erst als gespeichert, wenn die Datenbank die Zeile bestätigt */
export async function saveDraft(protocolId: string, form: ProtocolForm): Promise<void> {
  const { data, error } = await db()
    .from('protocols')
    .update(formToColumns(form))
    .eq('id', protocolId)
    .eq('status', 'draft')
    .select('id')
  if (error) throw new Error(error.message)
  if (!data?.length) throw new Error('Protokoll nicht gefunden oder bereits abgeschlossen')
}

export async function finalizeProtocol(protocolId: string, form: ProtocolForm): Promise<ProtocolRow> {
  const { data, error } = await db()
    .from('protocols')
    .update({ ...formToColumns(form), status: 'final' })
    .eq('id', protocolId)
    .eq('status', 'draft')
    .select(PROTOCOL_COLUMNS)
    .single()
  if (error) throw new Error(error.message)
  return data as ProtocolRow
}

/** Fotos und Dateien eines Protokolls; Schadensfotos hängen mit owner_type „damage“ am Protokoll */
/**
 * Bei mehrfach gespeicherten Unterschriften gilt die am Protokoll verknüpfte (nicht einfach die neueste),
 * damit Anzeige und PDF dieselbe Unterschrift zeigen und eine Korrektur der Verknüpfung wirkt.
 */
export function preferLinkedSignatures<M extends { id: string; slot: string | null }>(
  media: M[],
  row: Pick<ProtocolRow, 'signature_media_id' | 'customer_signature_media_id'>,
): M[] {
  const linked: Record<string, string | null> = {
    [SIGNATURE_STAFF]: row.signature_media_id,
    [SIGNATURE_CUSTOMER]: row.customer_signature_media_id,
  }
  return media.filter((m) => {
    const id = m.slot ? linked[m.slot] : null
    return !id || !media.some((x) => x.id === id) || m.id === id
  })
}

export async function listProtocolMedia(protocolId: string): Promise<Media[]> {
  const { data, error } = await db()
    .from('media')
    .select('*')
    .in('owner_type', ['protocol', 'damage'])
    .eq('owner_id', protocolId)
    .not('uploaded_at', 'is', null)
    .order('created_at')
  if (error) throw new Error(error.message)
  return (data ?? []) as Media[]
}

export async function getMedia(id: string): Promise<Media> {
  const { data, error } = await db().from('media').select('*').eq('id', id).single()
  if (error) throw new Error(error.message)
  return data as Media
}

/** Media-Zeile mit Slot (Spalte seit 0.8.1) */
export type SlotMedia = Media & { slot: string | null }

/** Lokale (noch nicht hochgeladene) Dateien eines Protokolls als Slot-Liste */
export function pendingSlotItems(items: QueueItem[]) {
  return items
    .filter((i) => i.kind !== 'pdf')
    .map((i) => ({ slot: i.slot ?? null, blob: i.full, created_at: i.createdAt }))
}

export async function sendProtocolMail(protocolId: string): Promise<string | null> {
  const { data, error } = await db().functions.invoke('protocol-mail', { body: { protocol_id: protocolId } })
  if (error) return error.message
  return (data as { status?: string } | null)?.status ?? null
}

// ---------------------------------------------------------------------------
// Upload-Nachlauf: Unterschriften und PDF am Protokoll vermerken, dann Mail
// ---------------------------------------------------------------------------

let syncStarted = false

/** Einmalig beim App-Start. Läuft auch, wenn der Upload erst nach einem Neustart klappt. */
export function startProtocolSync(): void {
  if (syncStarted || !supabase) return
  syncStarted = true
  uploadQueue.onUploaded((e) => {
    if (e.ownerType !== 'protocol' || !e.ownerId) return
    const column =
      e.slot === PDF_SLOT
        ? 'pdf_media_id'
        : e.slot === SIGNATURE_STAFF
          ? 'signature_media_id'
          : e.slot === SIGNATURE_CUSTOMER
            ? 'customer_signature_media_id'
            : null
    if (!column) return
    void (async () => {
      const { error } = await db().from('protocols').update({ [column]: e.mediaId }).eq('id', e.ownerId!)
      if (error) {
        console.warn('Protokoll-Verknüpfung fehlgeschlagen', error.message)
        return
      }
      if (column === 'pdf_media_id') await sendProtocolMail(e.ownerId!)
    })()
  })
}
