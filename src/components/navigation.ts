import type { IconName } from './Icon'

export interface NavItem {
  to: string
  label: string
  icon: IconName
}

/** Hauptnavigation */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Übersicht', icon: 'today' },
  { to: '/lageplan', label: 'Parkplätze', icon: 'map' },
  { to: '/fahrzeuge', label: 'Buchungen', icon: 'car' },
  { to: '/aufgaben', label: 'Aufgaben', icon: 'tasks' },
  { to: '/shuttle', label: 'Shuttle', icon: 'shuttle' },
]

/** Reiner Fahrer: nur Shuttle (Einstellungen über das Zahnrad bzw. die Seitenleiste) */
export const DRIVER_ITEMS: NavItem[] = [{ to: '/shuttle', label: 'Shuttle', icon: 'shuttle' }]

/** Seiten, die ein reiner Fahrer öffnen darf */
export const DRIVER_PATHS = ['/shuttle', '/einstellungen', '/changelog', '/passwort']

export function driverMayOpen(pathname: string): boolean {
  return DRIVER_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

/** Aushilfe: Scannen und Einchecken (Annahme/Rückgabe starten über den Kunden-QR) */
export const HELPER_ITEMS: NavItem[] = [
  { to: '/scan', label: 'Scannen', icon: 'scan' },
  { to: '/einchecken', label: 'Parken', icon: 'car' },
]

/** Seiten, die eine Aushilfe öffnen darf */
export const HELPER_PATHS = ['/scan', '/einchecken', '/annahme', '/rueckgabe', '/protokoll', '/changelog']

export function helperMayOpen(pathname: string): boolean {
  return HELPER_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

export const SETTINGS_ITEM: NavItem = { to: '/einstellungen', label: 'Einstellungen', icon: 'settings' }

/** Zentraler Scan-Button (Kopfzeile und Smartphone-Leiste): Stellplatz- und Kunden-QR (seit 0.40.0 an) */
export const SCAN_ENABLED = true

const navItem = (to: string): NavItem => NAV_ITEMS.find((i) => i.to === to)!

/**
 * Smartphone-Leiste: Übersicht, Scan-Button (falls aktiv), Buchungen, Aufgaben, Parkplätze, Shuttle.
 * Einstellungen über das Zahnrad oben rechts.
 */
const BOTTOM_ORDER = ['/', 'scan', '/fahrzeuge', '/aufgaben', '/lageplan', '/shuttle'] as const

export const BOTTOM_ITEMS: (NavItem | 'scan')[] = BOTTOM_ORDER.filter((x) => x !== 'scan' || SCAN_ENABLED).map((x) =>
  x === 'scan' ? 'scan' : navItem(x),
)
