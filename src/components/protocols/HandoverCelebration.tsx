import { useEffect, useRef, useState } from 'react'

const VIDEO = '/media/uebergabe.mp4'
const POSTER = '/media/uebergabe-start.jpg'
const STILL = '/media/uebergabe-ende.jpg'
/** Höchstdauer, falls das Video hängt oder nicht lädt */
const MAX_MS = 4500
/** Standbild bei „Bewegung reduzieren“ */
const STILL_MS = 1800

let preloaded = false
/** Video und Standbilder in den Browser-Cache holen (auf der Übergabeseite, vor dem Abschließen) */
export function preloadHandoverCelebration() {
  if (preloaded || typeof fetch === 'undefined') return
  preloaded = true
  for (const url of [VIDEO, POSTER, STILL]) void fetch(url, { cache: 'force-cache' }).catch(() => { preloaded = false })
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/**
 * Kurze Abschluss-Animation nach der Übergabe: das Fahrzeug fährt aus der Halle.
 * Antippen schließt sofort; ohne Video (offline, Fehler) bleibt nur der Text mit Haken.
 */
export function HandoverCelebration({ plate, onDone }: { plate: string; onDone: () => void }) {
  const [reduced] = useState(prefersReducedMotion)
  const [videoFailed, setVideoFailed] = useState(false)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    const t = window.setTimeout(() => done.current(), reduced || videoFailed ? STILL_MS : MAX_MS)
    return () => window.clearTimeout(t)
  }, [reduced, videoFailed])

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black"
      role="status"
      aria-live="polite"
      onClick={() => done.current()}
    >
      {!videoFailed && (
        reduced ? (
          <img src={STILL} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" />
        ) : (
          <video
            className="absolute inset-0 h-full w-full object-cover"
            src={VIDEO}
            poster={POSTER}
            autoPlay
            muted
            playsInline
            preload="auto"
            onEnded={() => window.setTimeout(() => done.current(), 600)}
            onError={() => setVideoFailed(true)}
          />
        )
      )}
      <div className="handover-done-text relative mt-auto mb-[max(4rem,env(safe-area-inset-bottom))] px-6 text-center text-white">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-white/15 text-3xl backdrop-blur" aria-hidden>✓</div>
        <p className="text-xl font-semibold drop-shadow">Fahrzeug übergeben</p>
        <p className="mt-1 text-sm text-white/80 drop-shadow">{plate} · Gute Fahrt!</p>
      </div>
    </div>
  )
}
