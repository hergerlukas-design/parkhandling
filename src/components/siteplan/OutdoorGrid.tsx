import { formatDate, formatTime } from '../../lib/format'
import { vehiclesAt, type BoardSlot } from '../../lib/siteplan'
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

/** „14:00“ heute, sonst „19.12. 14:00“ */
function shortPickup(iso: string): string {
  const today = formatDate(new Date())
  return formatDate(iso) === today ? formatTime(iso) : `${formatDate(iso).slice(0, 6)} ${formatTime(iso)}`
}

/** Die drei Arbeitsorte unter der Karte, jeweils als kleine Karte. */
const WORK_GROUPS = [
  { label: 'Laden', prefix: 'W-LAD' },
  { label: 'Aufbereitung', prefix: 'W-AUF' },
  { label: 'Übergabe', prefix: 'W-UEB' },
] as const

/**
 * Laden, Aufbereitung und Übergabe als drei kleine Karten in einer Zeile. Jedes Fahrzeug dort steht
 * einzeln drin (Kennzeichen, Abholung) und lässt sich antippen; die Übergabezone fasst mehrere.
 */
export function WorkAreas({
  slots,
  selectedId,
  selectedBookingId,
  onSelect,
}: {
  slots: BoardSlot[]
  selectedId: string | null
  /** angetipptes Fahrzeug (Übergabezone: mehrere auf einem Ort) */
  selectedBookingId?: string | null
  onSelect: (slot: BoardSlot, bookingId?: string | null) => void
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {WORK_GROUPS.map((g) => {
        const places = slots.filter((s) => s.area === 'work' && s.code.startsWith(g.prefix))
        const used = places.reduce((n, s) => n + s.occupancy, 0)
        const total = places.reduce((n, s) => n + s.capacity, 0)
        const cars = places.flatMap((s) => vehiclesAt(s).map((v) => ({ slot: s, v })))
        const firstFree = places.find((s) => s.occupancy < s.capacity && !s.locked) ?? places[0]
        const selected = places.some((s) => s.id === selectedId)
        return (
          <section
            key={g.prefix}
            className={`flex min-w-0 flex-col rounded-xl border p-2 ${
              used > 0 ? 'border-accent bg-accent-soft/40' : 'border-line bg-surface'
            } ${selected && !selectedBookingId ? 'ring-3 ring-ink ring-offset-1' : ''}`}
          >
            <button
              type="button"
              disabled={!firstFree}
              onClick={() => firstFree && onSelect(firstFree)}
              className="flex flex-col text-left sm:flex-row sm:items-baseline sm:justify-between sm:gap-1"
            >
              <span className="truncate text-[13px] font-semibold sm:text-sm">{g.label}</span>
              <span className="shrink-0 text-xs tabular-nums text-subtle">
                {used}/{total}
              </span>
            </button>
            {cars.length > 0 ? (
              <ul className="mt-1 flex flex-col gap-1">
                {cars.map(({ slot, v }) => {
                  const active = slot.id === selectedId && (selectedBookingId ? selectedBookingId === v.booking_id : slot.booking_id === v.booking_id)
                  return (
                    <li key={v.booking_id ?? slot.id} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelect(slot, v.booking_id)}
                        title={[v.vehicle_model, slot.code].filter(Boolean).join(' · ')}
                        className={`flex w-full min-w-0 flex-col rounded-md bg-surface px-1.5 py-1 text-left ${active ? 'ring-2 ring-ink' : ''}`}
                      >
                        <span className="truncate font-mono text-xs font-semibold">{v.plate ?? slot.code}</span>
                        {v.end_at && <span className="truncate text-[11px] text-subtle">Abholung {shortPickup(v.end_at)}</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <span className="mt-1 text-xs text-subtle">frei</span>
            )}
          </section>
        )
      })}
    </div>
  )
}
