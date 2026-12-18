import { useEffect, useMemo, useState } from 'react'
import { addExtraService, cancelExtraService, listActiveServices, recordExtraPayment, type BookingDetail } from '../../lib/bookings'
import { formatDate, formatMoney } from '../../lib/format'
import { formatKwh } from '../../lib/tasks'
import { CHARGING_FEE, CHARGING_KWH_PRICE, CHARGING_TARGETS, chargingDescription } from '../../lib/tariffs'
import { MANUAL_PAYMENT_METHODS, PAYMENT_METHOD_LABEL, type Service } from '../../types/domain'
import { Button, Dialog, ErrorList, Field, Select, TextInput } from '../ui'

type ServiceRow = BookingDetail['services'][number]

function parseEuro(text: string): number | null {
  const t = text.trim()
  if (!t) return null
  const n = Number(t.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null
}

/** Dialog „Zusatzleistungen bezahlt“: alle offenen Zusatzleistungen auf einmal (Fahrzeug-Detail, Rückgabeprotokoll) */
export function RecordExtraPaymentDialog({ bookingId, amount, onClose, onSaved }: {
  bookingId: string
  amount: number
  onClose: () => void
  onSaved: () => void
}) {
  const [method, setMethod] = useState<string>('cash')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await recordExtraPayment(bookingId, method)
      onSaved()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Dialog title="Zusatzkosten bezahlt" onClose={onClose}
      footer={<>
        <Button onClick={onClose}>Abbrechen</Button>
        <Button variant="primary" disabled={busy} onClick={() => void save()}>{formatMoney(amount)} als bezahlt speichern</Button>
      </>}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-subtle">
          Nachgebuchte Leistungen, Strom und Tanken werden extra bezahlt, unabhängig von der Zahlung der Buchung.
          Offen: <strong className="text-ink">{formatMoney(amount)}</strong>.
        </p>
        <Field label="Zahlungsart">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {MANUAL_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</option>)}
          </Select>
        </Field>
        <ErrorList errors={error ? [error] : []} />
      </div>
    </Dialog>
  )
}

function AddExtraDialog({ bookingId, booked, onClose, onSaved }: {
  bookingId: string
  /** service_id der aktiven Leistungen: nicht noch einmal anbieten */
  booked: Set<string>
  onClose: () => void
  onSaved: () => void
}) {
  const [services, setServices] = useState<Service[] | null>(null)
  const [serviceId, setServiceId] = useState('')
  const [price, setPrice] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    listActiveServices()
      .then((all) => {
        const offer = all.filter((s) => !s.is_default && !booked.has(s.id))
        setServices(offer)
        if (offer[0]) pick(offer[0])
      })
      .catch((e: Error) => setError(e.message))
    // nur beim Öffnen laden
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function pick(s: Service | undefined) {
    setServiceId(s?.id ?? '')
    // Laden: Ladepauschale wie im Rechner, Strom wird bei Rückgabe nach kWh abgerechnet
    const charge = s?.category === 'charge'
    const value = s?.price ?? (charge ? CHARGING_FEE : null)
    setPrice(value != null ? Number(value).toFixed(2).replace('.', ',') : '')
    setDescription(charge ? chargingDescription(CHARGING_TARGETS[0]) : '')
  }

  async function save() {
    const value = parseEuro(price)
    if (!serviceId) return setError('Bitte eine Leistung wählen.')
    if (value === null) return setError('Preis bitte als Zahl eingeben, z. B. 49,00.')
    setBusy(true)
    setError(null)
    try {
      await addExtraService(bookingId, { serviceId, price: value, description })
      onSaved()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Dialog title="Zusatzleistung nachbuchen" onClose={onClose}
      footer={<>
        <Button onClick={onClose}>Abbrechen</Button>
        <Button variant="primary" disabled={busy || !services?.length} onClick={() => void save()}>Nachbuchen</Button>
      </>}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-subtle">
          Die Leistung wird als Aufgabe angelegt und extra bezahlt. Bis zur Zahlung steht die Buchung nicht auf „Bezahlt“
          und das Fahrzeug kann nicht übergeben werden.
        </p>
        {services === null ? (
          <p className="text-sm text-muted">Lädt …</p>
        ) : services.length === 0 ? (
          <p className="text-sm text-muted">Alle Leistungen sind schon gebucht.</p>
        ) : (
          <>
            <Field label="Leistung">
              <Select value={serviceId} onChange={(e) => pick(services.find((s) => s.id === e.target.value))}>
                {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Preis in €">
              <TextInput inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="z. B. 49,00" />
            </Field>
            <Field label="Hinweis (optional)">
              <TextInput value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} placeholder="z. B. Hundehaare im Kofferraum" />
            </Field>
          </>
        )}
        <ErrorList errors={error ? [error] : []} />
      </div>
    </Dialog>
  )
}

/**
 * Karte „Zusatzleistungen“ im Fahrzeug-Detail (seit 0.76.0): Leistungen nachbuchen, extra bezahlen,
 * unbezahlte wieder stornieren.
 */
export function ExtraServicesCard({ bookingId, services, charging, fuel, closed, onChanged }: {
  bookingId: string
  services: ServiceRow[]
  /** geladener Strom (aus erledigten Lade-Aufgaben), wird bei Rückgabe kassiert */
  charging?: { kwh: number | string | null; amount: number | string | null; paidAt: string | null; method: string | null }
  /** Tanken laut Tankbeleg (aus erledigten Tank-Aufgaben), wird bei Rückgabe kassiert */
  fuel?: { amount: number | string | null; paidAt: string | null; method: string | null }
  /** Buchung abgeschlossen oder storniert: nichts mehr nachbuchen */
  closed: boolean
  onChanged: () => void
}) {
  const [adding, setAdding] = useState(false)
  const [paying, setPaying] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const extras = services.filter((s) => s.is_extra && s.status === 'active')
  const open = extras.filter((s) => !s.extra_paid_at && Number(s.price_at_booking ?? 0) > 0)
  const chargingAmount = Number(charging?.amount ?? 0)
  const chargingOpen = chargingAmount > 0 && !charging?.paidAt
  const fuelAmount = Number(fuel?.amount ?? 0)
  const fuelOpen = fuelAmount > 0 && !fuel?.paidAt
  const openAmount = open.reduce((n, s) => n + Number(s.price_at_booking ?? 0), 0) + (chargingOpen ? chargingAmount : 0) + (fuelOpen ? fuelAmount : 0)
  const booked = useMemo(() => new Set(services.filter((s) => s.status === 'active').map((s) => s.service_id)), [services])

  async function cancel(s: ServiceRow) {
    if (!window.confirm(`${s.service.name} stornieren?`)) return
    setBusyId(s.id)
    setError(null)
    try {
      await cancelExtraService(s.id)
      onChanged()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <header className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Zusatzleistungen</h2>
        {openAmount > 0 && <span className="text-sm font-semibold text-danger-ink">{formatMoney(openAmount)} offen</span>}
      </header>

      {charging?.amount != null && (
        <div className={`mb-2 flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ${chargingOpen ? 'bg-warn-soft/50' : 'bg-ground'}`}>
          <span className="min-w-0">
            <span className="block text-sm font-medium">Strom (Laden)</span>
            <span className="block text-xs text-subtle">
              {formatKwh(Number(charging.kwh ?? 0))} × {formatMoney(CHARGING_KWH_PRICE)}/kWh
              {charging.paidAt
                ? ` · bezahlt${charging.method ? ` per ${PAYMENT_METHOD_LABEL[charging.method] ?? charging.method}` : ''} am ${formatDate(charging.paidAt)}`
                : ' · bei Rückgabe kassieren'}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-1">
            <span className="text-sm font-semibold">{formatMoney(chargingAmount)}</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${chargingOpen ? 'bg-warn-soft text-warn-ink' : 'bg-ok-soft text-ok-ink'}`}>
              {chargingOpen ? 'Offen' : chargingAmount > 0 ? 'Bezahlt' : 'Ohne Aufpreis'}
            </span>
          </span>
        </div>
      )}
      {fuel?.amount != null && (
        <div className={`mb-2 flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ${fuelOpen ? 'bg-warn-soft/50' : 'bg-ground'}`}>
          <span className="min-w-0">
            <span className="block text-sm font-medium">Tanken (Tankbeleg)</span>
            <span className="block text-xs text-subtle">
              {fuel.paidAt
                ? `bezahlt${fuel.method ? ` per ${PAYMENT_METHOD_LABEL[fuel.method] ?? fuel.method}` : ''} am ${formatDate(fuel.paidAt)}`
                : 'bei Rückgabe kassieren'}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-1">
            <span className="text-sm font-semibold">{formatMoney(fuelAmount)}</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${fuelOpen ? 'bg-warn-soft text-warn-ink' : 'bg-ok-soft text-ok-ink'}`}>
              {fuelOpen ? 'Offen' : fuelAmount > 0 ? 'Bezahlt' : 'Ohne Aufpreis'}
            </span>
          </span>
        </div>
      )}
      {extras.length === 0 ? (
        charging?.amount == null && fuel?.amount == null ? <p className="text-sm text-muted">Keine Leistungen nachgebucht.</p> : null
      ) : (
        <ul className="flex flex-col gap-2">
          {extras.map((s) => {
            const paid = !!s.extra_paid_at
            const free = !paid && Number(s.price_at_booking ?? 0) <= 0
            return (
              <li key={s.id} className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ${paid || free ? 'bg-ground' : 'bg-warn-soft/50'}`}>
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{s.service.name}</span>
                  {s.description && <span className="block text-xs text-subtle [overflow-wrap:anywhere]">{s.description}</span>}
                  <span className="block text-xs text-subtle">
                    {paid
                      ? `bezahlt${s.extra_payment_method ? ` per ${PAYMENT_METHOD_LABEL[s.extra_payment_method] ?? s.extra_payment_method}` : ''} am ${formatDate(s.extra_paid_at!)}`
                      : `nachgebucht am ${formatDate(s.created_at)}`}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-sm font-semibold">{formatMoney(Number(s.price_at_booking ?? 0))}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${paid || free ? 'bg-ok-soft text-ok-ink' : 'bg-warn-soft text-warn-ink'}`}>
                    {paid ? 'Bezahlt' : free ? 'Ohne Aufpreis' : 'Offen'}
                  </span>
                  {!paid && !closed && (
                    <button type="button" disabled={busyId === s.id} onClick={() => void cancel(s)}
                      className="text-xs text-subtle underline underline-offset-2 hover:text-danger">
                      Stornieren
                    </button>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      )}

      <ErrorList errors={error ? [error] : []} />

      <div className="mt-3 flex flex-col gap-2">
        {openAmount > 0 && (
          <Button variant="primary" onClick={() => setPaying(true)}>Zahlung erfassen ({formatMoney(openAmount)})</Button>
        )}
        {!closed && <Button onClick={() => setAdding(true)}>+ Zusatzleistung nachbuchen</Button>}
      </div>

      {adding && (
        <AddExtraDialog bookingId={bookingId} booked={booked} onClose={() => setAdding(false)}
          onSaved={() => { setAdding(false); onChanged() }} />
      )}
      {paying && (
        <RecordExtraPaymentDialog bookingId={bookingId} amount={openAmount} onClose={() => setPaying(false)}
          onSaved={() => { setPaying(false); onChanged() }} />
      )}
    </section>
  )
}
