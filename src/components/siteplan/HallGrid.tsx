import { floorLabel, hallLayout, splitHall, type BoardSlot } from '../../lib/siteplan'
import { Icon } from '../Icon'
import { SlotTile } from './SlotTile'

/**
 * Halle 2 als Draufsicht: Duplex-Buchten an der linken Wand, Einzelplätze an der rechten Wand,
 * dazwischen die Fahrgasse mit dem Tor zum Vorplatz unten. Je Bucht eine Zeile; bei Duplex eine
 * kleine Kachel je Ebene (oberste links). Duplex und Ebenen ergeben sich aus den aktiven Plätzen
 * (Einstellungen → Stellplätze).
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
  const rows = Math.max(racks.length, floor.length)

  return (
    <div className="rounded-2xl border border-line bg-surface p-3 sm:p-4">
      <div className="relative rounded-xl border-4 border-line-strong bg-ground px-2 pt-3 pb-8 sm:px-3">
        <div className="grid items-start gap-x-2 sm:gap-x-3" style={{ gridTemplateColumns: 'minmax(0, 3fr) 2.25rem minmax(0, 2fr)' }}>
          {/* Linke Wand: Duplex */}
          <section aria-label="Duplex-Stellplätze" className="min-w-0">
            <h3 className="mb-1 text-sm font-semibold">
              Duplex <span className="font-normal text-muted">· {layout.levels} Ebenen</span>
            </h3>
            <div className="grid gap-x-1.5 gap-y-2" style={{ gridTemplateColumns: `1.75rem repeat(${levels.length}, minmax(0, 1fr))` }}>
              <span />
              {levels.map((l) => (
                <span key={l} className="text-[11px] font-semibold text-subtle">{levelName(l)}</span>
              ))}
              {racks.map((r) => (
                <div key={r} className="contents">
                  <span className={`flex h-14 items-center gap-0.5 text-xs font-bold ${conflictRacks.has(r) ? 'text-danger' : ''}`}>
                    R{r}
                    {conflictRacks.has(r) && <Icon name="warning" className="size-3" />}
                  </span>
                  {levels.map((l) => {
                    const slot = at(r, l)
                    return slot ? (
                      <SlotTile key={l} slot={slot} mini selected={slot.id === selectedId} onSelect={onSelect}
                        className={conflictRacks.has(r) ? 'outline-2 outline-offset-1 outline-danger' : ''} />
                    ) : (
                      <span key={l} className="h-14" />
                    )
                  })}
                </div>
              ))}
            </div>
          </section>

          {/* Fahrgasse */}
          <div className="flex flex-col items-center self-stretch pt-6" aria-hidden="true">
            <div className="w-0 flex-1 border-l-2 border-dashed border-line-strong" />
            <span className="my-2 text-[10px] font-semibold tracking-widest text-muted [writing-mode:vertical-rl] rotate-180">FAHRGASSE</span>
            <div className="w-0 flex-1 border-l-2 border-dashed border-line-strong" />
          </div>

          {/* Rechte Wand: Einzelplätze */}
          <section aria-label="Einzelplätze" className="min-w-0">
            <h3 className="mb-1 text-sm font-semibold">Einzelplätze</h3>
            <div className="grid gap-y-2" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
              <span className="text-[11px] font-semibold text-subtle">&nbsp;</span>
              {floor.map((s) => (
                <div key={s.id} className="flex h-14 min-w-0 items-stretch gap-1.5">
                  <SlotTile slot={s} mini selected={s.id === selectedId} onSelect={onSelect} />
                  <span className="flex w-5 shrink-0 items-center justify-center text-[10px] font-bold text-subtle [writing-mode:vertical-rl]">
                    {floorLabel(s, layout)}
                  </span>
                </div>
              ))}
              {Array.from({ length: rows - floor.length }, (_, i) => <span key={`pad${i}`} className="h-14" />)}
            </div>
          </section>
        </div>

        {/* Tor zum Vorplatz, unten an der Fahrgasse */}
        <div className="absolute inset-x-[25%] -bottom-1 flex h-6 items-center justify-center rounded-t-md bg-surface text-[11px] font-semibold tracking-wide text-muted ring-1 ring-line">
          Tor · Vorplatz
        </div>
      </div>
      <p className="mt-2 text-xs text-subtle">Duplex: oben zuerst einlagern, unten zuerst auslagern. Früheste Abholung gehört nach unten.</p>
    </div>
  )
}
