import { floorLabel, hallLayout, splitHall, type BoardSlot } from '../../lib/siteplan'
import { Icon } from '../Icon'
import { SlotTile } from './SlotTile'

/**
 * Halle 2 als Draufsicht: links die Duplex-Stellplätze (je Bucht eine kleine Kachel pro Ebene,
 * oberste Ebene oben), rechts die Einzelplätze. Unten liegt das Tor zum Vorplatz.
 * Duplex und Ebenen ergeben sich aus den aktiven Plätzen (Einstellungen → Stellplätze).
 * Smartphone: Duplex und Einzelplätze untereinander.
 */
export function HallGrid({
  slots,
  conflictRacks,
  selectedId,
  onSelect,
}: {
  slots: BoardSlot[]
  conflictRacks: Set<number>
  selectedId: string | null
  onSelect: (slot: BoardSlot) => void
}) {
  const { racks, floor } = splitHall(slots)
  const layout = hallLayout(slots)
  const levels = Array.from({ length: layout.levels }, (_, i) => layout.levels - i) // oben → unten
  const at = (rack: number, level: number) => slots.find((s) => s.rack === rack && s.level === level)
  const levelName = (level: number) => (level === 1 ? 'unten' : level === layout.levels ? 'oben' : `E${level}`)
  // Einzelplatz so hoch wie eine Duplex-Bucht: Ebenen × 3.5rem + Abstände
  const bayHeight = `calc(${levels.length} * 3.5rem + ${Math.max(0, levels.length - 1)} * 0.25rem)`

  return (
    <div className="rounded-2xl border border-line bg-surface p-3 sm:p-4">
      <div className="relative rounded-xl border-4 border-line-strong bg-ground px-3 pt-3 pb-7">
        <div className="flex flex-col gap-4 md:flex-row md:gap-6">
          {racks.length > 0 && (
            <section className="min-w-0 flex-1" aria-label="Duplex-Stellplätze">
              <h3 className="mb-2 text-sm font-semibold">
                Duplex <span className="font-normal text-muted">· {layout.levels} Ebenen</span>
              </h3>
              <div className="flex gap-2">
                {/* Ebenen-Beschriftung links */}
                <div className="flex shrink-0 flex-col gap-1 pt-5 text-[11px] font-semibold text-subtle">
                  {levels.map((l) => (
                    <span key={l} className="flex h-14 items-center">{levelName(l)}</span>
                  ))}
                </div>
                <div className="grid min-w-0 flex-1 gap-2" style={{ gridTemplateColumns: `repeat(${racks.length}, minmax(0, 1fr))` }}>
                  {racks.map((r) => (
                    <div key={r} className="min-w-0">
                      <div className={`mb-1 flex h-4 items-center gap-1 text-xs font-bold ${conflictRacks.has(r) ? 'text-danger' : ''}`}>
                        R{r}
                        {conflictRacks.has(r) && <Icon name="warning" className="size-3.5" />}
                      </div>
                      <div className={`flex flex-col gap-1 rounded-lg ${conflictRacks.has(r) ? 'outline-2 outline-offset-2 outline-danger' : ''}`}>
                        {levels.map((l) => {
                          const slot = at(r, l)
                          return slot
                            ? <SlotTile key={l} slot={slot} mini selected={slot.id === selectedId} onSelect={onSelect} />
                            : <span key={l} className="h-14" />
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {racks.length > 0 && floor.length > 0 && <div className="border-t border-dashed border-line-strong md:border-t-0 md:border-l" aria-hidden="true" />}

          {floor.length > 0 && (
            <section className="min-w-0 flex-1" aria-label="Einzelplätze">
              <h3 className="mb-2 text-sm font-semibold">Einzelplätze</h3>
              <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${floor.length}, minmax(0, 1fr))` }}>
                {floor.map((s) => (
                  <div key={s.id} className="min-w-0">
                    <div className="mb-1 flex h-4 items-center text-xs font-bold">{floorLabel(s, layout)}</div>
                    <div style={{ height: bayHeight }}>
                      <SlotTile slot={s} compact tall className="h-full" selected={s.id === selectedId} onSelect={onSelect} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Tor zum Vorplatz */}
        <div className="absolute inset-x-[20%] -bottom-1 flex h-6 items-center justify-center rounded-t-md bg-surface text-[11px] font-semibold tracking-wide text-muted ring-1 ring-line">
          Tor · Vorplatz
        </div>
      </div>
      <p className="mt-2 text-xs text-subtle">Duplex: oben zuerst einlagern, unten zuerst auslagern. Früheste Abholung gehört nach unten.</p>
    </div>
  )
}
