import { WORK_ZONES, zoneSlots, zoneSummary, type MapZone } from '../../lib/siteMap'
import { slotForVehicle, vehiclesAt, type BoardSlot } from '../../lib/siteplan'
import { SlotTile } from './SlotTile'

/** Außenbereiche als Reihen mit Platznummern (Code H1-07 Hof, N1-07 Parkplatz Nord). */
export function OutdoorGrid({
  slots,
  selectedId,
  onSelect,
  onLongPress,
  only,
}: {
  slots: BoardSlot[]
  selectedId: string | null
  onSelect: (slot: BoardSlot) => void
  /** gedrückt halten: sperren/entsperren */
  onLongPress?: (slot: BoardSlot) => void
  /** nur diese Bereiche zeigen (aus der Geländekarte gewählt) */
  only?: BoardSlot['area'][]
}) {
  const areas = ([
    { area: 'outdoor_a', title: 'Hof' },
    { area: 'outdoor_b', title: 'Parkplatz Nord' },
  ] as { area: BoardSlot['area']; title: string }[]).filter((a) => !only || only.includes(a.area))
  return (
    <div className="flex flex-col gap-4">
      {areas.map(({ area, title }) => {
        const inArea = slots.filter((s) => s.area === area)
        const rows = [...new Set(inArea.map((s) => s.row!))].sort()
        const used = inArea.filter((s) => s.booking_id).length
        return (
          <section key={area} className="@container rounded-2xl border border-line bg-surface p-4">
            <h2 className="mb-3 flex items-baseline justify-between text-base font-semibold">
              {title}
              <span className="text-sm font-normal text-muted">{used}/{inArea.length} belegt</span>
            </h2>
            <div className="flex flex-col gap-3">
              {rows.map((row) => (
                <div key={row}>
                  <div className="mb-1 text-xs font-semibold text-subtle">Reihe {row}</div>
                  <div className="grid grid-cols-4 gap-2 @lg:grid-cols-6 @3xl:grid-cols-8 @6xl:grid-cols-12">
                    {inArea
                      .filter((s) => s.row === row)
                      .sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
                      .map((s) => (
                        <SlotTile key={s.id} slot={s} compact selected={s.id === selectedId} onSelect={onSelect} onLongPress={onLongPress} />
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

/**
 * Laden, Aufbereitung und Übergabe als drei kleine Karten unter der Geländekarte: Belegung und roter
 * Punkt bei Abholung heute. Antippen öffnet die Platzansicht (WorkGrid) – wie Halle und Hof.
 */
export function WorkAreas({
  slots,
  activeZoneId,
  onOpen,
}: {
  slots: BoardSlot[]
  /** Zone des gewählten Platzes bzw. geöffnete Zone: Karte hervorheben */
  activeZoneId?: string | null
  onOpen: (zone: MapZone) => void
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {WORK_ZONES.map((z) => {
        const { used, total, dueToday } = zoneSummary(z, slots)
        return (
          <button
            key={z.id}
            type="button"
            onClick={() => onOpen(z)}
            className={`touch-target flex min-w-0 flex-col rounded-xl border p-2 text-left ${
              used > 0 ? 'border-accent bg-accent-soft/40' : 'border-line bg-surface'
            } ${activeZoneId === z.id ? 'ring-3 ring-ink ring-offset-1' : ''}`}
          >
            <span className="truncate text-[13px] font-semibold sm:text-sm">{z.label}</span>
            <span className="flex items-center gap-1.5 text-xs tabular-nums text-subtle">
              {used}/{total}
              {dueToday > 0 && <span className="size-2.5 rounded-full bg-danger" aria-label={`${dueToday} Abholung heute`} />}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/**
 * Platzansicht eines Arbeitsorts: jedes Fahrzeug als eigene Kachel (Farbe nach Abholung), freie
 * Plätze gestrichelt. In der Übergabezone (ein Ort, mehrere Fahrzeuge) steht jedes Fahrzeug einzeln.
 */
export function WorkGrid({
  zone,
  slots,
  selectedId,
  selectedBookingId,
  onSelect,
  onLongPress,
}: {
  zone: MapZone
  slots: BoardSlot[]
  selectedId: string | null
  selectedBookingId?: string | null
  onSelect: (slot: BoardSlot, bookingId?: string | null) => void
  onLongPress?: (slot: BoardSlot) => void
}) {
  const places = zoneSlots(zone, slots)
  const { used, total } = zoneSummary(zone, slots)
  const tiles = places.flatMap((s) => {
    const cars = vehiclesAt(s).map((v) => ({ key: `${s.id}-${v.booking_id}`, base: s, tile: slotForVehicle(s, v.booking_id), bookingId: v.booking_id }))
    const free = Array.from({ length: Math.max(0, s.capacity - Math.max(s.occupancy, cars.length)) }, (_, i) => ({
      key: `${s.id}-frei-${i}`,
      base: s,
      tile: { ...s, booking_id: null, plate: null, end_at: null, vehicles: undefined, status: s.locked ? s.status : 'free' } as BoardSlot,
      bookingId: null,
    }))
    return [...cars, ...free]
  })
  return (
    <section className="@container rounded-2xl border border-line bg-surface p-4">
      <h2 className="mb-3 flex items-baseline justify-between text-base font-semibold">
        {zone.label}
        <span className="text-sm font-normal text-muted">{used}/{total} belegt</span>
      </h2>
      <div className="grid grid-cols-3 gap-2 @lg:grid-cols-4 @3xl:grid-cols-6">
        {tiles.map(({ key, base, tile, bookingId }) => (
          <SlotTile key={key} slot={tile} compact
            selected={base.id === selectedId && (bookingId ? (selectedBookingId ?? base.booking_id) === bookingId : !selectedBookingId)}
            onSelect={() => onSelect(base, bookingId)}
            onLongPress={onLongPress ? () => onLongPress(base) : undefined} />
        ))}
      </div>
    </section>
  )
}
