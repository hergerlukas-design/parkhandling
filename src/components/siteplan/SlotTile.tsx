import { useRef } from 'react'
import { DUE_STYLE, dueCategory } from '../../lib/due'
import { formatDate } from '../../lib/format'
import type { BoardSlot } from '../../lib/siteplan'
import { Icon } from '../Icon'

/** Gedrückt halten (ab 550 ms) löst onLongPress aus; der folgende Klick wird dann verschluckt. */
const LONG_PRESS_MS = 550

function useLongPress(onLongPress: (() => void) | undefined) {
  const timer = useRef<number | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)
  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    start.current = null
  }
  if (!onLongPress) return { handlers: {}, consumeClick: () => false }
  return {
    handlers: {
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button !== 0) return
        fired.current = false
        start.current = { x: e.clientX, y: e.clientY }
        timer.current = window.setTimeout(() => {
          fired.current = true
          timer.current = null
          navigator.vibrate?.(30)
          onLongPress()
        }, LONG_PRESS_MS)
      },
      onPointerMove: (e: React.PointerEvent) => {
        // Scrollen/Wischen bricht ab
        if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) clear()
      },
      onPointerUp: clear,
      onPointerLeave: clear,
      onPointerCancel: clear,
      // Rechtsklick am Desktop und Systemmenü bei langem Druck: stattdessen sperren/entsperren
      onContextMenu: (e: React.MouseEvent) => {
        e.preventDefault()
        if (!fired.current) {
          clear()
          fired.current = true
          onLongPress()
        }
      },
    },
    consumeClick: () => {
      const was = fired.current
      fired.current = false
      return was
    },
  }
}

/** Ein Stellplatz im Raster – Farbe nach Abholdatum, frei gestrichelt, „nur mit Umparken“ grau,
 * von Hand gesperrt schraffiert mit Schloss. Gedrückt halten sperrt/entsperrt (onLongPress). */
export function SlotTile({
  slot,
  selected,
  compact = false,
  mini = false,
  className = '',
  onSelect,
  onLongPress,
}: {
  slot: BoardSlot
  selected: boolean
  compact?: boolean
  /** kleine Kachel (Hallen-Draufsicht): nur Kennzeichen und Datum */
  mini?: boolean
  className?: string
  onSelect: (slot: BoardSlot) => void
  onLongPress?: (slot: BoardSlot) => void
}) {
  const press = useLongPress(onLongPress ? () => onLongPress(slot) : undefined)
  const locked = !!slot.locked
  const occupied = !!slot.booking_id && !!slot.end_at
  const due = occupied ? dueCategory(slot.end_at!) : null
  const base = `relative flex w-full flex-col border-2 text-left transition focus-visible:outline-3 focus-visible:outline-accent ${mini ? 'rounded-lg px-1.5 py-1' : 'rounded-xl p-2'}`
  const style = occupied
    ? `${DUE_STYLE[due!].tile} ${DUE_STYLE[due!].text}`
    : locked
      ? 'border-solid border-line-strong bg-[repeating-linear-gradient(135deg,var(--color-chip)_0_5px,transparent_5px_10px)] text-muted'
      : slot.status === 'blocked'
      ? 'border-dashed border-slot-blocked bg-slot-blocked-bg text-muted'
      : slot.status === 'reserved'
        ? 'border-dashed border-accent bg-accent-soft/40 text-accent-dark'
        : 'border-dashed border-slot-free bg-surface text-subtle'
  const freeLabel = locked ? (
    <span className="inline-flex items-center gap-0.5"><Icon name="lock" className="size-3 shrink-0" />gesperrt</span>
  ) : slot.status === 'blocked' ? 'Umparken' : slot.status === 'reserved' ? 'reserviert' : 'frei'
  // kleine Kachel: Schloss über dem Wort, damit „gesperrt“ nicht mitten im Wort umbricht
  const miniLocked = (
    <span className="flex flex-col items-start"><Icon name="lock" className="size-3.5" />gesperrt</span>
  )
  const ring = selected ? 'ring-3 ring-ink ring-offset-1' : ''
  const height = mini ? 'min-h-14' : compact ? 'min-h-16' : 'min-h-28'

  return (
    <button type="button" {...press.handlers}
      onClick={() => { if (!press.consumeClick()) onSelect(slot) }}
      className={`${base} ${style} ${ring} ${height} ${onLongPress ? 'select-none [-webkit-touch-callout:none]' : ''} ${className}`}
      title={locked && slot.locked_reason ? `Gesperrt: ${slot.locked_reason}` : undefined}
      aria-label={`${slot.code}${occupied ? ` ${slot.plate}` : ''}${locked ? ` gesperrt${slot.locked_reason ? ` (${slot.locked_reason})` : ''}` : occupied ? '' : slot.status === 'blocked' ? ' nur mit Umparken' : ' frei'}`}>
      {locked && occupied && <Icon name="lock" className="absolute top-1 right-1 size-3" />}
      {mini ? (
        occupied ? (
          <>
            <span className="font-mono text-[10px] leading-tight font-semibold [overflow-wrap:anywhere] sm:truncate sm:text-xs">{slot.plate}</span>
            <span className="mt-auto pt-0.5 text-[10px] leading-tight font-bold sm:text-[11px]">{formatDate(slot.end_at!).slice(0, 6)}</span>
          </>
        ) : (
          <>
            <span className="text-[11px] leading-tight font-semibold hyphens-auto sm:text-xs">{mini && locked ? miniLocked : freeLabel}</span>
            <span className="mt-auto pt-0.5 text-[10px] leading-tight opacity-80">{slot.code}</span>
          </>
        )
      ) : occupied ? (
        <>
          {/* Smartphone, kleine Kachel: Kennzeichen bricht um statt abgeschnitten zu werden, Datum ohne „Abholung“ */}
          <span className={`font-mono text-[13px] font-semibold ${compact ? 'leading-tight break-words sm:truncate' : 'truncate'}`}>{slot.plate}</span>
          {!compact && <span className="truncate text-xs opacity-80">{slot.vehicle_model}</span>}
          <span className="mt-auto text-xs font-bold">
            <span className={compact ? 'hidden sm:inline' : ''}>Abholung </span>
            {formatDate(slot.end_at!).slice(0, 6)}
          </span>
          {!compact && (
            <span className="text-[11px] opacity-80">
              {slot.open_task_count > 0 ? `${slot.open_task_count} offen` : 'fertig'}
            </span>
          )}
        </>
      ) : (
        <>
          <span className="text-[13px] font-semibold">{freeLabel}</span>
          <span className="mt-auto text-[11px] opacity-80">{slot.code}</span>
        </>
      )}
    </button>
  )
}

export function Legend() {
  const items: [string, string][] = [
    ['border-due-today bg-due-today-bg', 'Heute'],
    ['border-due-tomorrow bg-due-tomorrow-bg', 'Morgen'],
    ['border-due-week bg-due-week-bg', 'Diese Woche'],
    ['border-due-later bg-due-later-bg', 'Später'],
    ['border-dashed border-slot-free bg-surface', 'Frei'],
    ['border-dashed border-slot-blocked bg-slot-blocked-bg', 'Nur mit Umparken'],
    ['border-line-strong bg-[repeating-linear-gradient(135deg,var(--color-chip)_0_2px,transparent_2px_4px)]', 'Gesperrt'],
  ]
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-subtle">
      {items.map(([cls, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className={`size-3 rounded-[3px] border-2 ${cls}`} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  )
}
