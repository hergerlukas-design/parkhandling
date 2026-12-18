import { useMemo, useState } from 'react'
import { zoneOfSlot, type MapZone } from '../../lib/siteMap'
import type { BoardSlot } from '../../lib/siteplan'
import { HallGrid } from './HallGrid'
import { OutdoorGrid, WorkAreas, WorkGrid } from './OutdoorGrid'
import { SiteMap } from './SiteMap'
import { Legend } from './SlotTile'

/**
 * Platz über die Geländekarte wählen (z. B. beim Umparken): Karte → Zone antippen → Platz antippen.
 * Laden, Aufbereitung und Übergabe stehen als Karten darunter und öffnen ebenfalls eine Platzansicht. Ob der Platz geht, entscheidet der Aufrufer
 * (onPick); der gewählte Platz ist markiert. Die offene Zone kann der Aufrufer steuern (zone/onZoneChange),
 * z. B. um beim Einchecken gleich die Zone des Vorschlags zu zeigen.
 */
export function PlacePicker({
  slots,
  chosenId,
  onPick,
  zone: zoneProp,
  onZoneChange,
}: {
  slots: BoardSlot[]
  chosenId: string | null
  onPick: (slot: BoardSlot) => void
  /** offene Zone (gesteuert); ohne Angabe verwaltet der Wähler sie selbst */
  zone?: MapZone | null
  onZoneChange?: (zone: MapZone | null) => void
}) {
  const [ownZone, setOwnZone] = useState<MapZone | null>(null)
  const zone = zoneProp !== undefined ? zoneProp : ownZone
  const setZone = (z: MapZone | null) => {
    setOwnZone(z)
    onZoneChange?.(z)
  }
  const hall = useMemo(() => slots.filter((s) => s.area === 'hall'), [slots])
  const outdoor = useMemo(() => slots.filter((s) => s.area === 'outdoor_a' || s.area === 'outdoor_b'), [slots])
  const chosen = slots.find((s) => s.id === chosenId) ?? null

  if (!zone) {
    return (
      <div className="flex flex-col gap-3">
        <SiteMap slots={slots} highlightZoneId={chosen ? zoneOfSlot(chosen, slots)?.id ?? null : null} onOpen={setZone} />
        <WorkAreas slots={slots} activeZoneId={chosen ? zoneOfSlot(chosen, slots)?.id ?? null : null} onOpen={setZone} />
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
      {zone.view === 'work' && <WorkGrid zone={zone} slots={slots} selectedId={chosenId} onSelect={(slot) => onPick(slot)} />}
    </div>
  )
}
