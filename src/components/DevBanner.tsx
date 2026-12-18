import { IS_DEV_ENV } from '../lib/version'

/**
 * Hinweisbalken der Dev-Umgebung: steht über allem (auch über der Anmeldung), damit niemand
 * Dev und Live verwechselt. Im Live-Build wird nichts angezeigt.
 */
export function DevBanner() {
  if (!IS_DEV_ENV) return null
  return (
    <div
      role="note"
      className="shrink-0 px-4 pb-1 text-center text-xs font-semibold"
      // Feste Farben (nicht --color-warn), damit der Balken in jedem Design gleich und gut lesbar ist
      style={{ background: '#b54708', color: '#fff', paddingTop: 'max(0.25rem, env(safe-area-inset-top))' }}
    >
      DEV-Umgebung · nur Testdaten<span className="hidden sm:inline"> · Mails gehen nur an die Testadresse</span>
    </div>
  )
}
