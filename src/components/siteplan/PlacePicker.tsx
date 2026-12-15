import { useMemo, useState } from 'react'
import { zoneOfSlot, type MapZone } from '../../lib/siteMap'
import type { BoardSlot } from '../../lib/siteplan'
import { HallGrid } from './HallGrid'
import { OutdoorGrid, WorkAreas } from './OutdoorGrid'
import { SiteMap } from './SiteMap'
import { Legend } from './SlotTile'

/**
 * Platz über die Geländekarte wählen (z. B. beim Umparken): Karte → Zone antippen → Platz antippen.
 * Laden, Aufbereitung und Übergabe stehen unter der Karte. Ob der Platz geht, entscheidet der Aufrufer
 * (onPick); der gewählte Platz ist markiert.
 */
export function PlacePicker({
  slots,
  chosenId,
  onPick,
}: {
  slots: BoardSlot[]
  chosenId: string | null
  onPick: (slot: BoardSlot) => void
}) {
  const [zone, setZone] = useState<MapZone | null>(null)
  const hall = useMemo(() => slots.filter((s) => s.area === 'hall'), [slots])
  const outdoor = useMemo(() => slots.filter((s) => s.area === 'outdoor_a' || s.area === 'outdoor_b'), [slots])
  const chosen = slots.find((s) => s.id === chosenId) ?? null

  if (!zone) {
    return (
      <div className="flex flex-col gap-3">
        <SiteMap slots={slots} highlightZoneId={chosen ? zoneOfSlot(chosen, slots)?.id ?? null : null} onOpen={setZone} />
        <WorkAreas slots={slots} selectedId={chosenId} onSelect={onPick} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => setZone(null)}
          className="touch-target -ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-accent-dark">
          ← Karte · {zone.label}
        </button>
        <Legend />
      </div>
      {zone.view === 'hall' && <HallGrid slots={hall} conflictRacks={new Set()} selectedId={chosenId} onSelect={onPick} />}
      {zone.view === 'outdoor' && <OutdoorGrid slots={outdoor} selectedId={chosenId} onSelect={onPick} only={zone.areas} />}
    </div>
  )
}
