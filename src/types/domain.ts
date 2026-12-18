/**
 * Domänentypen passend zu supabase/migrations. Bei Schemaänderungen mitpflegen
 * (oder später per `supabase gen types typescript` ersetzen).
 */

export type ParkingType = 'indoor' | 'outdoor_cover' | 'outdoor'
/** Vallet entfällt seit 0.14.0 (→ pickup_delivery); der DB-Trigger schreibt 'vallet' um. */
export type ReturnMode = 'shuttle' | 'pickup_delivery' | 'self'
export type PaymentStatus = 'open' | 'partial' | 'paid' | 'refunded'
export type FuelType = 'combustion' | 'electric' | 'hybrid'
export type Role = 'admin' | 'staff' | 'driver'
export type BookingStatus =
  | 'booked'
  | 'arrived'
  | 'stored'
  | 'in_service'
  | 'ready'
  | 'in_transit'
  | 'completed'
  | 'cancelled'
export type TaskType = 'service' | 'charge' | 'fuel' | 'relocate'
export type TaskStatus = 'open' | 'in_progress' | 'done' | 'cancelled'
export type LocationArea = 'hall' | 'outdoor_a' | 'outdoor_b' | 'work' | 'buffer' | 'transit'
export type LocationStatus = 'free' | 'occupied' | 'reserved' | 'blocked'
export type MediaOwnerType = 'task' | 'protocol' | 'damage'
export type MediaKind = 'photo' | 'signature' | 'pdf'
export type MediaProvider = 'supabase' | 'r2'
export type ProtocolType = 'intake' | 'handover'
export type TransportType = 'shuttle_slot' | 'premium_on_demand'
export type TransportDirection = 'to_airport' | 'from_airport'

interface Row {
  id: string
  created_at: string
  updated_at: string
}

export interface Booking extends Row {
  source: string
  external_ref: string | null
  received_at: string | null
  customer_name: string
  company: string | null
  customer_email: string | null
  customer_phone: string | null
  plate: string
  plate_normalized: string
  vehicle_model: string | null
  fuel_type: FuelType | null
  persons: number
  start_at: string
  end_at: string
  parking_type: ParkingType
  return_mode: ReturnMode
  status: BookingStatus
  current_location_id: string | null
  price_total: number | null
  payment_status: PaymentStatus
  portal_token: string
  notes: string | null
  /** Flugnummer Hinreise (z. B. LH123) */
  flight_out: string | null
  /** Flugnummer Rückreise */
  flight_return: string | null
  /** Landung Rückflug; end_at = Landung + Puffer */
  return_flight_at: string | null
  /** ISO 639-1, z. B. "de" */
  customer_language: string | null
  /** Transfer-Typ laut Portal, Freitext */
  transfer_note: string | null
  /** Auszahlung an ParkHandling laut Portal */
  portal_payout: number | null
  /** Hinweise aus dem Import, z. B. plate_unverified */
  import_flags: string[]
  /** Kunde hat den Schlüssel mitgenommen: Fahrzeug auf dem Parkplatz, Schlüsselfach leer (seit 0.52.0) */
  key_with_customer: boolean
  /** Parkos-Reservierungsnummer einer Buchung, die über den Rechner kam (seit 0.55.0; ältere Datenbank: fehlt) */
  portal_ref?: string | null
  /** Tarif der Online-Buchung (Landingpage, seit 0.33.0; ältere Datenbank: fehlt) */
  tariff_code?: string | null
  /** Check-in/Check-out laut CarHandling-Backend (Rechner-Buchungen, seit 0.39.0) */
  carhandling_checked_in_at?: string | null
  carhandling_checked_out_at?: string | null
  /** Zahlung laut Rechner (Stripe) oder von Hand erfasst (seit 0.54.0) */
  payment_method?: string | null
  paid_amount?: number | null
  paid_at?: string | null
  /** Bestätigungsmail des Rechners: gesendet bzw. Fehler (seit 0.54.0) */
  confirmation_sent_at?: string | null
  confirmation_error?: string | null
  /** Interne Notiz aus dem Rechner (Ticket-Seite) */
  carhandling_note?: string | null
  /** Zuletzt aus dem Rechner übernommener Notiztext (notes ≠ external_notes: vom Team geändert) */
  external_notes?: string | null
  /** Summe der nachgebuchten, noch nicht bezahlten Zusatzleistungen (seit 0.76.0) */
  extras_open_amount?: number | string | null
  /** Geladener Strom aus erledigten Lade-Aufgaben, wird bei Rückgabe kassiert (seit 0.78.0) */
  charging_kwh?: number | string | null
  charging_amount?: number | string | null
  charging_paid_at?: string | null
  charging_payment_method?: string | null
  /** Tanken: Summe der Tankbelege erledigter Tank-Aufgaben, wird bei Rückgabe kassiert (seit 0.78.0) */
  fuel_amount?: number | string | null
  fuel_paid_at?: string | null
  fuel_payment_method?: string | null
}

export interface Service extends Row {
  code: string
  name: string
  description: string | null
  category: string
  price: number | null
  steps: string[]
  active: boolean
  is_default: boolean
  sort_order: number
}

export interface BookingService extends Row {
  booking_id: string
  service_id: string
  price_at_booking: number | null
  description: string | null
  status: 'active' | 'cancelled'
  cancelled_at: string | null
  /** In der App nachgebuchte Zusatzleistung, wird extra bezahlt (seit 0.76.0) */
  is_extra?: boolean
  extra_paid_at?: string | null
  extra_payment_method?: string | null
}

export interface Task extends Row {
  booking_id: string
  type: TaskType
  service_id: string | null
  booking_service_id: string | null
  status: TaskStatus
  title: string | null
  checklist: ChecklistItem[]
  due_at: string | null
  done_by: string | null
  done_at: string | null
  note: string | null
  /** Geladene Energie in kWh (nur Ladeaufgaben, seit 0.30.0; ältere Datenbank: fehlt) */
  energy_kwh?: number | null
  /** Tank-Aufgabe: Betrag laut Tankbeleg (seit 0.78.0) */
  fuel_cost?: number | string | null
  /** Einzelne Ladevorgänge [{kwh, at}] (seit 0.30.0) */
  energy_parts?: { kwh: number; at: string }[] | null
}

export interface ChecklistItem {
  label: string
  done: boolean
}

export interface Location extends Row {
  code: string
  name: string | null
  area: LocationArea
  rack: number | null
  rack_column: number | null
  level: number | null
  row: string | null
  number: number | null
  has_cover: boolean
  capacity: number
  status: LocationStatus
  qr_code: string | null
  active: boolean
  sort_order: number
}

export interface Media extends Row {
  booking_id: string | null
  owner_type: MediaOwnerType
  owner_id: string | null
  kind: MediaKind
  provider: MediaProvider
  bucket: string
  path: string
  thumb_path: string | null
  width: number | null
  height: number | null
  bytes: number
  taken_at: string | null
  retention_until: string | null
  archived_at: string | null
}

export interface VehicleMovement extends Row {
  booking_id: string
  from_location_id: string | null
  to_location_id: string | null
  moved_by: string | null
  moved_at: string
  reason: string | null
}

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  booked: 'Gebucht',
  arrived: 'Angekommen',
  stored: 'Eingelagert',
  in_service: 'In Arbeit',
  ready: 'Bereit',
  in_transit: 'Unterwegs',
  completed: 'Abgeschlossen',
  cancelled: 'Storniert',
}

/** Stellplatzart wie auf der Website (Tarife: Economy = Outdoor, Economy + = Outdoor mit Car-Cover, Business/Premium = Indoor) */
export const PARKING_TYPE_LABEL: Record<ParkingType, string> = {
  outdoor: 'Outdoor',
  outdoor_cover: 'Outdoor mit Car-Cover',
  indoor: 'Indoor',
}

export const AREA_LABEL: Record<LocationArea, string> = {
  hall: 'Halle',
  outdoor_a: 'Hof',
  outdoor_b: 'Parkplatz Nord',
  work: 'Arbeitsplatz',
  buffer: 'Puffer',
  transit: 'Unterwegs',
}

/** Rückgabe wie auf der Website (Reihenfolge = Auswahl im Formular) */
export const RETURN_MODE_LABEL: Record<ReturnMode, string> = {
  shuttle: 'Shuttle',
  self: 'Selbst bringen/abholen',
  pickup_delivery: 'Hol-/Bring-Service',
}

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  open: 'Offen',
  partial: 'Teilweise',
  paid: 'Bezahlt',
  refunded: 'Erstattet',
}

/** Zahlungsart (Stripe im Rechner bzw. von Hand erfasst) */
export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  card: 'Karte',
  klarna: 'Klarna',
  paypal: 'PayPal',
  link: 'Link',
  test: 'Testzahlung',
  cash: 'Bar',
  card_terminal: 'Karte vor Ort',
  transfer: 'Überweisung',
}

/** Zahlungsarten zum Erfassen von Hand (z. B. PayPal-Ausweichweg des Rechners, Telefonbuchung) */
export const MANUAL_PAYMENT_METHODS = ['paypal', 'cash', 'card_terminal', 'transfer'] as const

export const FUEL_TYPE_LABEL: Record<FuelType, string> = {
  combustion: 'Benzin/Diesel',
  electric: 'Elektro',
  hybrid: 'Hybrid',
}

/** Kundensprachen (ISO 639-1). Unbekannte Codes werden als Code angezeigt. */
export const LANGUAGE_LABEL: Record<string, string> = {
  de: 'Deutsch',
  en: 'Englisch',
  fr: 'Französisch',
  it: 'Italienisch',
  es: 'Spanisch',
  nl: 'Niederländisch',
  pl: 'Polnisch',
  tr: 'Türkisch',
}
