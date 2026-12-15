import { floorLabel, hallLayout, splitHall, type BoardSlot } from '../../lib/siteplan'
import { Icon } from '../Icon'
import { SlotTile } from './SlotTile'

/**
 * Halle als Regalraster. Tablet: Spalten R1–Rn nebeneinander, Ebenen von oben (höchste) bis E1 (unten).
 * Smartphone: eine Zeile je Regalspalte mit E1 links bis zur obersten Ebene rechts.
 * Regale und Ebenen ergeben sich aus den aktiven Plätzen (Einstellungen → Halle).
 * Bodenplätze (nur eine Ebene) stehen rechts daneben, wie in Halle 2.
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
  const rackSlots = slots.filter((s) => racks.includes(s.rack!))
  const levels = [...new Set(rackSlots.map((s) => s.level!))].sort((a, b) => a - b)
  const top = levels[levels.length - 1]
  const at = (rack: number, level: number) => slots.find((s) => s.rack === rack && s.level === level)
  const cols = { gridTemplateColumns: `2.5rem repeat(${levels.length}, minmax(0, 1fr))` }

  return (
    <>
      {/* Tablet/Desktop */}
      <div className="hidden gap-4 overflow-x-auto rounded-2xl border border-line bg-surface p-4 md:flex">
        {racks.length > 0 && (
        <div className="min-w-0 flex-[2]">
        <h3 className="mb-1 px-2 text-sm font-semibold text-subtle">Regale</h3>
        <table className="w-full border-separate border-spacing-2">
          <thead>
            <tr>
              <th className="w-14" />
              {racks.map((r) => (
                <th key={r} className={`text-center text-sm font-semibold ${conflictRacks.has(r) ? 'text-danger' : ''}`}>
                  <span className="inline-flex items-center gap-1">
                    R{r}
                    {conflictRacks.has(r) && <Icon name="warning" className="size-4" />}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...levels].reverse().map((level) => (
              <tr key={level}>
                <th className="text-left align-middle text-sm font-semibold">
                  E{level}
                  <span className="block text-[11px] font-normal text-muted">{level === 1 ? 'unten' : level === top ? 'oben' : ''}</span>
                </th>
                {racks.map((r) => {
                  const slot = at(r, level)
                  return (
                    <td key={r} className="min-w-24 align-top">
                      {slot && <SlotTile slot={slot} selected={slot.id === selectedId} onSelect={onSelect} />}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        )}
        {floor.length > 0 && (
          <div className="min-w-0 flex-1 border-l border-line pl-4">
            <h3 className="mb-1 px-2 text-sm font-semibold text-subtle">Bodenplätze</h3>
            <div className="grid grid-cols-2 gap-2 p-2">
              {floor.map((s) => (
                <div key={s.id}>
                  <div className="mb-1 text-xs font-semibold text-subtle">{floorLabel(s, layout)}</div>
                  <SlotTile slot={s} selected={s.id === selectedId} onSelect={onSelect} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Smartphone */}
      <div className="md:hidden">
        <div className="grid gap-2 px-1 pb-1 text-xs font-semibold text-subtle" style={cols}>
          <span />
          {levels.map((level) => (
            <span key={level}>E{level}{level === 1 ? ' unten' : level === top ? ' oben' : ''}</span>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          {racks.map((r) => (
            <div key={r} className="grid items-stretch gap-2" style={cols}>
              <span className={`self-center text-sm font-bold ${conflictRacks.has(r) ? 'text-danger' : ''}`}>R{r}</span>
              {levels.map((level) => {
                const slot = at(r, level)
                return slot ? <SlotTile key={level} slot={slot} compact selected={slot.id === selectedId} onSelect={onSelect} /> : <span key={level} />
              })}
            </div>
          ))}
        </div>
        {floor.length > 0 && (
          <>
            <div className="mt-4 mb-1 px-1 text-xs font-semibold text-subtle">Bodenplätze</div>
            <div className="grid grid-cols-2 gap-2">
              {floor.map((s) => (
                <div key={s.id}>
                  <div className="mb-0.5 text-[11px] font-semibold text-subtle">{floorLabel(s, layout)}</div>
                  <SlotTile slot={s} compact selected={s.id === selectedId} onSelect={onSelect} />
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  )
}
