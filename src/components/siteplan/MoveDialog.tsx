import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { confirmableProblem, keyHint, loadBoard, MOVE_TARGETS, moveTargetProblem, moveVehicle, needsConfirm, swapCandidate, swapProblem, swapVehicles, type BoardSlot, type MoveResult, type SwapResult } from '../../lib/siteplan'
import { Button, Dialog, ErrorList, Field, TextInput } from '../ui'
import { PlacePicker } from './PlacePicker'

const HANDOVER_ZONE = 'W-UEB'

/**
 * Auschecken / Umparken / Übergeben. Umparken geht nur über die Geländekarte: alle Parkplätze
 * (Halle, Außen) und darunter Laden, Aufbereitung, Übergabe. Auschecken bietet Übergabezone,
 * Hol- & Bringservice und Übergeben. Steht auf dem gewählten Platz schon ein Fahrzeug, wird getauscht:
 * das andere Fahrzeug kommt auf den frei werdenden Platz (oder einen anderen, frei gewählten) –
 * beide Bewegungen in einem Schritt. Die Regeln (Auslagern von unten, Belegung, Kapazität)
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
  const [result, setResult] = useState<(MoveResult & { other?: SwapResult['other'] }) | null>(null)
  const [busy, setBusy] = useState(false)
  // Platzwahl auf der Karte
  const [board, setBoard] = useState<BoardSlot[] | null>(null)
  const [pickError, setPickError] = useState<string | null>(null)
  // Platz nur über ein Fahrzeug darunter erreichbar: Rückfrage, dann mit Bestätigung buchen
  const [confirmMsg, setConfirmMsg] = useState<string | null>(null)
  const wantsMap = target === ''
  useEffect(() => {
    if (!wantsMap || board) return
    loadBoard().then(setBoard).catch((e: Error) => setError(e.message))
  }, [wantsMap, board])
  // Tausch: Platz ist belegt → das dortige Fahrzeug wird mit umgeparkt (auf from oder swapDest)
  const [swapWith, setSwapWith] = useState<BoardSlot | null>(null)
  const [swapDest, setSwapDest] = useState<BoardSlot | null>(null)
  const [pickingForOther, setPickingForOther] = useState(false)
  const fromSlot = board?.find((s) => s.booking_id === bookingId && s.code === fromCode)
    ?? board?.find((s) => s.code === fromCode) ?? null
  const chosenId = pickingForOther
    ? swapDest?.id ?? null
    : board?.find((s) => s.code === otherCode.trim().toUpperCase())?.id ?? null

  /** Hartes Problem anzeigen; bestätigbares (nur mit Umparken erreichbar) als Rückfrage. true = Wahl gilt */
  function check(problem: string | null): boolean {
    const ask = confirmableProblem(problem)
    setPickError(ask ? null : problem)
    setConfirmMsg(ask ? problem : null)
    return !problem || ask
  }

  function pickOnMap(slot: BoardSlot) {
    const slots = board ?? []
    setError(null)
    if (pickingForOther && swapWith) {
      const problem = slot.id === fromSlot?.id ? swapProblem(bookingId, fromSlot, swapWith, null, slots)
        : swapProblem(bookingId, fromSlot, swapWith, slot, slots)
      if (check(problem)) {
        setSwapDest(slot.id === fromSlot?.id ? null : slot)
        setPickingForOther(false)
      }
      return
    }
    if (swapCandidate(slot, bookingId)) {
      // ohne eigenen Parkplatz (z. B. unterwegs) zuerst einen Platz für das andere Fahrzeug wählen
      const needsOtherPlace = !fromSlot || fromSlot.area === 'transit'
      const problem = needsOtherPlace ? null : swapProblem(bookingId, fromSlot, slot, null, slots)
      if (!check(problem)) return
      setOtherCode(slot.code)
      setSwapWith(slot)
      setSwapDest(null)
      setPickingForOther(needsOtherPlace)
      return
    }
    if (check(moveTargetProblem(slot, bookingId, slots))) {
      setOtherCode(slot.code)
      setSwapWith(null)
      setSwapDest(null)
      setPickingForOther(false)
    }
  }

  function cancelSwap() {
    setSwapWith(null)
    setSwapDest(null)
    setPickingForOther(false)
    setOtherCode('')
    setPickError(null)
    setConfirmMsg(null)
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
    const force = !!confirmMsg
    try {
      if (swapWith?.booking_id) {
        const res = await swapVehicles(bookingId, swapWith.booking_id, swapDest?.code ?? null, reason.trim() || 'Umparken (Tausch)', { force })
        // Beim Tausch immer bestätigen: zwei Fahrzeuge, zwei Schlüssel
        setResult(res)
        return
      }
      const res = await moveVehicle(bookingId, toCode, reason.trim() || preset?.reason || (mode === 'relocate' ? 'Umparken' : undefined), { force })
      if (res.warnings.length || keyHint(res.from, res.to, res.key_with_customer) || res.to === HANDOVER_ZONE) setResult(res)
      else onDone(res)
    } catch (e) {
      // z. B. Auslagern von oben, solange darunter eines steht: nachfragen statt abbrechen
      if (needsConfirm(e) && !force) setConfirmMsg(e.message)
      else setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const confirmBox = confirmMsg && (
    <div role="alert" className="mt-3 rounded-lg border border-warn/50 bg-warn-soft px-3 py-2 text-sm text-warn-ink">
      <p className="font-semibold">{confirmMsg.replace(/\.$/, '')}.</p>
      <p>Das Fahrzeug darunter muss dafür kurz raus. Trotzdem so parken? Dann mit dem Knopf unten bestätigen.</p>
    </div>
  )

  if (result) {
    const hint = keyHint(result.from, result.to, result.key_with_customer)
    const other = result.other
    const otherHint = other ? keyHint(other.from, other.to, other.key_with_customer) : null
    const askProtocol = result.to === HANDOVER_ZONE
    return (
      <Dialog title={other ? 'Tausch gespeichert' : 'Bewegung gespeichert'} onClose={() => onDone(result)}
        footer={askProtocol ? (
          <>
            <Button onClick={() => onDone(result)}>Später</Button>
            <Button variant="primary" onClick={() => navigate(protocolPath)}>Übergabeprotokoll erstellen</Button>
          </>
        ) : <Button variant="primary" onClick={() => onDone(result)}>OK</Button>}>
        <p className="mb-2 text-sm">{plate}: {result.from ?? '–'} → {result.to ?? 'übergeben'}</p>
        {other && <p className="mb-2 text-sm">{other.plate}: {other.from ?? '–'} → {other.to ?? '–'}</p>}
        {hint && <p className="mb-2 rounded-lg bg-accent-soft px-4 py-2 font-semibold text-accent-dark">{other ? `${plate}: ${hint}` : hint}</p>}
        {other && otherHint && <p className="mb-2 rounded-lg bg-accent-soft px-4 py-2 font-semibold text-accent-dark">{other.plate}: {otherHint}</p>}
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
          <Button variant="primary" disabled={busy || toCode === undefined || (!!swapWith && pickingForOther)} onClick={() => void submit()}>
            {busy ? 'Speichert …' : toCode === null ? 'Zum Übergabeprotokoll'
              : swapWith ? (pickingForOther ? 'Platz wählen' : confirmMsg ? 'Trotzdem tauschen' : 'Tauschen')
              : toCode ? `${confirmMsg ? 'Trotzdem nach' : 'Nach'} ${toCode}` : 'Ziel wählen'}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-subtle">Aktueller Ort: <strong className="font-mono">{fromCode ?? '–'}</strong></p>
      {mode === 'checkout' && (
        <div className="grid gap-2 sm:grid-cols-2">
          {MOVE_TARGETS.map((t) => (
            <button key={t.code ?? 'handover'} type="button" onClick={() => { setTarget(t.code); setConfirmMsg(null) }}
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
          {swapWith ? (
            <div className="rounded-lg border-2 border-accent bg-accent-soft px-3 py-2 text-sm">
              <p className="font-semibold">Tauschen mit {swapWith.plate ?? 'Fahrzeug'} auf <span className="font-mono">{swapWith.code}</span></p>
              <p>{plate}: <span className="font-mono">{fromCode ?? '–'}</span> → <span className="font-mono">{swapWith.code}</span></p>
              <p>
                {swapWith.plate ?? 'Fahrzeug'}: <span className="font-mono">{swapWith.code}</span> →{' '}
                {pickingForOther ? <strong>Platz auf der Karte antippen</strong>
                  : <span className="font-mono">{swapDest?.code ?? fromCode}</span>}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {!pickingForOther && (
                  <Button onClick={() => { setPickingForOther(true); setPickError(null) }}>
                    Anderer Platz für {swapWith.plate ?? 'das Fahrzeug'}
                  </Button>
                )}
                {pickingForOther && fromSlot && (
                  <Button onClick={() => { setPickingForOther(false); setSwapDest(null); setPickError(null) }}>
                    Doch auf {fromCode}
                  </Button>
                )}
                <Button onClick={cancelSwap}>Kein Tausch</Button>
              </div>
            </div>
          ) : (
            <p className="text-sm">
              {otherCode ? <>Neuer Platz: <strong className="font-mono">{otherCode}</strong></>
                : 'Neuen Platz auf der Karte antippen – auf einem belegten Platz wird getauscht.'}
            </p>
          )}
          {pickError && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-ink">{pickError}</p>}
          {confirmMsg && confirmBox}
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
      {confirmMsg && target !== '' && confirmBox}
      {error && <div className="mt-3"><ErrorList errors={[error]} /></div>}
    </Dialog>
  )
}
