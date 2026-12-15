import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { keyHint, loadBoard, MOVE_TARGETS, moveTargetProblem, moveVehicle, type BoardSlot, type MoveResult } from '../../lib/siteplan'
import { Button, Dialog, ErrorList, Field, TextInput } from '../ui'
import { PlacePicker } from './PlacePicker'

const HANDOVER_ZONE = 'W-UEB'

/**
 * Auschecken / Umparken / Übergeben. Umparken geht nur über die Geländekarte: alle Parkplätze
 * (Halle, Außen) und darunter Laden, Aufbereitung, Übergabe. Auschecken bietet Übergabezone,
 * Hol- & Bringservice und Übergeben. Die Regeln (Auslagern von unten, Belegung, Kapazität)
 * prüft die Datenbank; Fehlermeldungen werden unverändert angezeigt.
 */
export function MoveDialog({
  bookingId,
  plate,
  fromCode,
  mode,
  onClose,
  onDone,
}: {
  bookingId: string
  plate: string
  fromCode: string | null
  mode: 'checkout' | 'relocate'
  onClose: () => void
  onDone: (result: MoveResult) => void
}) {
  const [target, setTarget] = useState<string | null | undefined>(mode === 'relocate' ? '' : undefined)
  const [otherCode, setOtherCode] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<MoveResult | null>(null)
  const [busy, setBusy] = useState(false)
  // Platzwahl auf der Karte
  const [board, setBoard] = useState<BoardSlot[] | null>(null)
  const [pickError, setPickError] = useState<string | null>(null)
  const wantsMap = target === ''
  useEffect(() => {
    if (!wantsMap || board) return
    loadBoard().then(setBoard).catch((e: Error) => setError(e.message))
  }, [wantsMap, board])
  const chosenId = board?.find((s) => s.code === otherCode.trim().toUpperCase())?.id ?? null

  function pickOnMap(slot: BoardSlot) {
    const problem = moveTargetProblem(slot, bookingId, board ?? [])
    setPickError(problem)
    if (!problem) {
      setOtherCode(slot.code)
      setError(null)
    }
  }
  const navigate = useNavigate()
  const protocolPath = `/protokoll/uebergabe/${bookingId}`

  const toCode = target === '' ? otherCode.trim().toUpperCase() || undefined : target
  const preset = MOVE_TARGETS.find((t) => t.code === target)

  async function submit() {
    if (toCode === undefined) return
    // Übergeben läuft über das Übergabeprotokoll: Unterschrift, dann Auschecken
    if (toCode === null) {
      navigate(`${protocolPath}?unterschrift=1`)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await moveVehicle(bookingId, toCode, reason.trim() || preset?.reason || (mode === 'relocate' ? 'Umparken' : undefined))
      if (res.warnings.length || keyHint(res.from, res.to, res.key_with_customer) || res.to === HANDOVER_ZONE) setResult(res)
      else onDone(res)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (result) {
    const hint = keyHint(result.from, result.to, result.key_with_customer)
    const askProtocol = result.to === HANDOVER_ZONE
    return (
      <Dialog title="Bewegung gespeichert" onClose={() => onDone(result)}
        footer={askProtocol ? (
          <>
            <Button onClick={() => onDone(result)}>Später</Button>
            <Button variant="primary" onClick={() => navigate(protocolPath)}>Übergabeprotokoll erstellen</Button>
          </>
        ) : <Button variant="primary" onClick={() => onDone(result)}>OK</Button>}>
        <p className="mb-2 text-sm">{plate}: {result.from ?? '–'} → {result.to ?? 'übergeben'}</p>
        {hint && <p className="mb-2 rounded-lg bg-accent-soft px-4 py-2 font-semibold text-accent-dark">{hint}</p>}
        {result.warnings.length > 0 && (
          <ul className="rounded-lg bg-warn-soft px-4 py-2 text-sm text-warn-ink">
            {result.warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
        )}
        {askProtocol && <p className="mt-2 text-sm font-semibold">Übergabeprotokoll jetzt erstellen?</p>}
      </Dialog>
    )
  }

  return (
    <Dialog
      title={`${mode === 'relocate' ? 'Umparken' : 'Auschecken'} · ${plate}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" disabled={busy || toCode === undefined} onClick={() => void submit()}>
            {busy ? 'Speichert …' : toCode === null ? 'Zum Übergabeprotokoll' : toCode ? `Nach ${toCode}` : 'Ziel wählen'}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-subtle">Aktueller Ort: <strong className="font-mono">{fromCode ?? '–'}</strong></p>
      {mode === 'checkout' && (
        <div className="grid gap-2 sm:grid-cols-2">
          {MOVE_TARGETS.map((t) => (
            <button key={t.code ?? 'handover'} type="button" onClick={() => setTarget(t.code)}
              className={`touch-target rounded-xl border-2 px-3 py-2 text-left text-sm font-medium ${
                target === t.code ? 'border-accent bg-accent-soft' : 'border-line'
              } ${t.code === fromCode ? 'opacity-40' : ''}`}
              disabled={t.code === fromCode}>
              {t.label}
              {t.code && <span className="ml-2 font-mono text-xs text-muted">{t.code}</span>}
            </button>
          ))}
        </div>
      )}
      {target === '' && (
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            {otherCode ? <>Neuer Platz: <strong className="font-mono">{otherCode}</strong></> : 'Neuen Platz auf der Karte antippen.'}
          </p>
          {pickError && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-ink">{pickError}</p>}
          {board ? (
            <PlacePicker slots={board} chosenId={chosenId} onPick={pickOnMap} />
          ) : (
            <p className="text-sm text-muted">Karte lädt …</p>
          )}
        </div>
      )}
      {target === null && (
        <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn-ink">
          Übergeben wird im Übergabeprotokoll: Kunde unterschreibt, danach wird das Fahrzeug ausgecheckt
          und die Buchung abgeschlossen. Der Schlüssel geht mit.
        </p>
      )}
      {target !== null && (mode === 'checkout' || otherCode) && (
        <Field label="Grund (optional)" className="mt-3">
          <TextInput value={reason} placeholder={preset?.reason ?? (mode === 'relocate' ? 'Umparken' : '')} onChange={(e) => setReason(e.target.value)} />
        </Field>
      )}
      {error && <div className="mt-3"><ErrorList errors={[error]} /></div>}
    </Dialog>
  )
}
