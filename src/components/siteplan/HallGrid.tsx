import { floorLabel, hallLayout, splitHall, type BoardSlot } from '../../lib/siteplan'
import { Icon } from '../Icon'
import { SlotTile } from './SlotTile'

/**
 * Halle 2 als Draufsicht: Duplex-Buchten an der linken Wand, Einzelplätze an der rechten Wand,
 * dazwischen die Fahrgasse mit dem Tor zum Vorplatz unten. Gezählt wird vom Tor aus: R1 und
 * Einzel 1 stehen unten am Tor. Je Bucht eine Zeile; bei Duplex eine kleine Kachel je Ebene
 * (oberste links). Ein gemeinsames Raster hält Duplex und Einzelplätze auf gleicher Höhe, auch
 * wenn Kacheln bei großer Schrift höher werden. Duplex und Ebenen ergeben sich aus den aktiven
 * Plätzen (Einstellungen → Stellplätze).
 */
export function HallGrid({
  slots,
  conflictRacks,
  selectedId,
  onSelect,
  onLongPress,
}: {
  slots: BoardSlot[]
  conflictRacks: Set<number>
  selectedId: string | null
  onSelect: (slot: BoardSlot) => void
  /** gedrückt halten: sperren/entsperren */
  onLongPress?: (slot: BoardSlot) => void
}) {
  const { racks, floor } = splitHall(slots)
  const layout = hallLayout(slots)
  const levels = Array.from({ length: layout.levels }, (_, i) => layout.levels - i) // oben → unten
  const at = (rack: number, level: number) => slots.find((s) => s.rack === rack && s.level === level)
  const levelName = (level: number) => (level === 1 ? 'unten' : level === layout.levels ? 'oben' : `E${level}`)
  const rows = Math.max(racks.length, floor.length)
  // Zeile 0 = oben (hinten in der Halle), letzte Zeile = am Tor; beide Wände zählen ab dem Tor
  const fromGate = <T,>(list: T[], row: number): T | undefined => list[rows - 1 - row]
  const nLevels = levels.length
  const cols = `1.75rem repeat(${nLevels}, minmax(0, 1fr)) 2rem minmax(0, ${Math.max(1, nLevels * 0.7)}fr) 1.25rem`
  const aisleCol = nLevels + 2
  const floorCol = nLevels + 3

  return (
    <div className="rounded-2xl border border-line bg-surface p-3 sm:p-4">
      <div className="relative rounded-xl border-4 border-line-strong bg-ground px-2 pt-3 pb-8 sm:px-3">
        <div className="grid items-stretch gap-x-1.5 gap-y-2 sm:gap-x-2" style={{ gridTemplateColumns: cols }}>
          {/* Kopf: Duplex links, Einzelplätze rechts */}
          <h3 className="text-sm font-semibold" style={{ gridColumn: `1 / span ${nLevels + 1}` }}>
            Duplex <span className="font-normal text-muted">· {layout.levels} Ebenen</span>
          </h3>
          <h3 className="text-sm font-semibold" style={{ gridColumn: `${floorCol} / span 2` }}>Einzelplätze</h3>

          <span style={{ gridColumn: 1 }} />
          {levels.map((l) => (
            <span key={l} className="-mb-1 text-[11px] font-semibold text-subtle">{levelName(l)}</span>
          ))}

          {/* Fahrgasse über alle Platzzeilen */}
          <div className="flex flex-col items-center" style={{ gridColumn: aisleCol, gridRow: `3 / span ${rows}` }} aria-hidden="true">
            <div className="w-0 flex-1 border-l-2 border-dashed border-line-strong" />
            <span className="my-2 text-[10px] font-semibold tracking-widest text-muted [writing-mode:vertical-rl] rotate-180">FAHRGASSE</span>
            <div className="w-0 flex-1 border-l-2 border-dashed border-line-strong" />
          </div>

          {Array.from({ length: rows }, (_, row) => {
            const r = fromGate(racks, row)
            const f = fromGate(floor, row)
            const gridRow = row + 3
            return (
              <div key={row} className="contents">
                {r !== undefined ? (
                  <>
                    <span className={`flex items-center gap-0.5 text-xs font-bold ${conflictRacks.has(r) ? 'text-danger' : ''}`} style={{ gridColumn: 1, gridRow }}>
                      R{r}
                      {conflictRacks.has(r) && <Icon name="warning" className="size-3" />}
                    </span>
                    {levels.map((l, li) => {
                      const slot = at(r, l)
                      return (
                        <div key={l} className="flex min-w-0" style={{ gridColumn: li + 2, gridRow }}>
                          {slot && (
                            <SlotTile slot={slot} mini selected={slot.id === selectedId} onSelect={onSelect} onLongPress={onLongPress}
                              className={conflictRacks.has(r) ? 'outline-2 outline-offset-1 outline-danger' : ''} />
                          )}
                        </div>
                      )
                    })}
                  </>
                ) : (
                  <span className="min-h-14" style={{ gridColumn: 1, gridRow }} />
                )}
                {f && (
                  <>
                    <div className="flex min-w-0" style={{ gridColumn: floorCol, gridRow }}>
                      <SlotTile slot={f} mini selected={f.id === selectedId} onSelect={onSelect} onLongPress={onLongPress} />
                    </div>
                    <span className="flex items-center justify-center text-[10px] font-bold text-subtle [writing-mode:vertical-rl]" style={{ gridColumn: floorCol + 1, gridRow }}>
                      {floorLabel(f, layout)}
                    </span>
                  </>
                )}
              </div>
            )
          })}
        </div>

        {/* Tor zum Vorplatz, unten an der Fahrgasse */}
        <div className="absolute inset-x-[25%] -bottom-1 flex h-6 items-center justify-center rounded-t-md bg-surface text-[11px] font-semibold tracking-wide text-muted ring-1 ring-line">
          Tor · Vorplatz
        </div>
      </div>
      <p className="mt-2 text-xs text-subtle">Duplex: oben zuerst einlagern, unten zuerst auslagern. Früheste Abholung gehört nach unten. Gezählt wird vom Tor aus.</p>
    </div>
  )
}
