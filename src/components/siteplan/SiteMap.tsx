import { useState } from 'react'
import { MAP_ZONES, SITE_MAP_IMAGE, zoneSummary, type MapZone } from '../../lib/siteMap'
import type { BoardSlot } from '../../lib/siteplan'

/** Farbe nach Auslastung: unter 70 % grün, bis 90 % orange, darüber rot */
function loadColor(used: number, total: number): string {
  const ratio = total ? used / total : 0
  if (ratio >= 0.9) return 'var(--color-danger)'
  if (ratio >= 0.7) return 'var(--color-warn)'
  return 'var(--color-ok)'
}

/**
 * Luftbild des Geländes mit antippbaren Zonen (Hallen, Außen vorne, Außen rechts).
 * Jede Zone zeigt ihre Belegung; Antippen öffnet die passende Platzansicht.
 */
export function SiteMap({
  slots,
  highlightZoneId,
  onOpen,
}: {
  slots: BoardSlot[]
  highlightZoneId?: string | null
  onOpen: (zone: MapZone) => void
}) {
  const [hover, setHover] = useState<string | null>(null)
  const { width: W, height: H } = SITE_MAP_IMAGE

  return (
    <figure className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="relative w-full select-none" style={{ aspectRatio: `${W} / ${H}` }}>
        <img src={SITE_MAP_IMAGE.src} alt="Luftbild des Geländes Münchner Str. 60" width={W} height={H}
          className="absolute inset-0 size-full object-cover" draggable={false} />
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full" aria-hidden="true">
          {MAP_ZONES.map((z) => {
            const s = zoneSummary(z, slots)
            const empty = z.areas.length === 0
            const color = empty ? '#9c958c' : loadColor(s.used, s.total)
            const active = !empty && (hover === z.id || highlightZoneId === z.id)
            return (
              <polygon key={z.id} points={z.points.map((p) => p.join(',')).join(' ')}
                fill={color} fillOpacity={empty ? 0.35 : active ? 0.5 : 0.28}
                stroke={active ? '#fff' : color} strokeWidth={active ? 8 : 4} strokeLinejoin="round"
                className={empty ? '' : 'cursor-pointer transition-[fill-opacity]'}
                onPointerEnter={() => setHover(z.id)} onPointerLeave={() => setHover(null)}
                onClick={() => !empty && onOpen(z)} />
            )
          })}
        </svg>
        {MAP_ZONES.map((z) => {
          const s = zoneSummary(z, slots)
          const empty = z.areas.length === 0
          return (
            <button key={z.id} type="button" onClick={() => onOpen(z)} disabled={empty}
              onPointerEnter={() => setHover(z.id)} onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(z.id)} onBlur={() => setHover(null)}
              aria-label={empty ? `${z.label}, ${z.hint}` : `${z.label}, ${z.hint}: ${s.used} von ${s.total} belegt${s.dueToday ? `, ${s.dueToday} Abholungen heute` : ''}`}
              className={`absolute ${empty ? 'hidden sm:flex' : 'flex'} -translate-x-1/2 -translate-y-1/2 flex-col items-center whitespace-nowrap rounded-lg bg-surface/90 px-1.5 py-0.5 text-center sm:rounded-xl text-ink shadow-md ring-1 ring-black/10 backdrop-blur-sm disabled:opacity-75 focus-visible:outline-3 focus-visible:outline-accent sm:px-3 sm:py-1.5`}
              style={{ left: `${(z.labelAt[0] / W) * 100}%`, top: `${(z.labelAt[1] / H) * 100}%` }}>
              <span className="text-[11px] font-bold leading-tight sm:text-sm">{z.label}</span>
              <span className="font-mono text-[10px] leading-tight sm:text-xs">
                {empty ? '–' : `${s.used}/${s.total}`}
                {s.dueToday > 0 && <span className="ml-1 inline-block size-2 rounded-full bg-due-today align-middle" aria-hidden="true" />}
              </span>
              <span className="hidden text-[11px] leading-tight text-muted sm:block">{z.hint}</span>
            </button>
          )
        })}
      </div>
      <figcaption className="px-4 py-2 text-xs text-muted">
        Zone antippen, um die Stellplätze zu sehen. Roter Punkt: Abholung heute.
      </figcaption>
    </figure>
  )
}
