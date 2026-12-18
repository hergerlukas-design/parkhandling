import { useEffect, useState } from 'react'
import { formatMoney } from '../../lib/format'
import { completeFuelTask, getTaskFuelCost, parseEuroAmount, type BoardTask } from '../../lib/tasks'
import { Button, ErrorList, Field, TextInput } from '../ui'

/**
 * Aufgabe „Tanken“ (seit 0.78.0): Beim Erledigt den Betrag laut Tankbeleg erfassen. Er steht danach
 * offen an der Buchung und wird bei der Rückgabe kassiert (eine Tank-Pauschale steckt, falls
 * vereinbart, als Preis der Leistung „Tanken“ im Buchungspreis).
 */
export function FuelCost({ task, finishing, onCancelFinish, onChanged, onDone }: {
  task: BoardTask
  finishing: boolean
  onCancelFinish: () => void
  onChanged: () => void
  onDone: () => void
}) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cost, setCost] = useState<number | null>(null)
  useEffect(() => {
    if (task.status === 'done') getTaskFuelCost(task.id).then(setCost).catch(() => setCost(null))
  }, [task.id, task.status])

  async function finish() {
    const amount = parseEuroAmount(value)
    if (amount === null) return setError('Betrag vom Tankbeleg in Euro eintragen, z. B. 58,40.')
    setBusy(true)
    setError(null)
    try {
      await completeFuelTask(task.id, amount)
      onChanged()
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-3">
      {task.status === 'done' && cost !== null && (
        <p className="rounded-xl bg-ok-soft px-3 py-2 text-sm text-ok-ink">
          Getankt für <strong>{formatMoney(cost)}</strong> (Tankbeleg).
          <span className="block">Der Betrag steht offen an der Buchung und wird bei der Rückgabe kassiert.</span>
        </p>
      )}
      {finishing && (
        <div className="flex flex-col gap-3 rounded-xl border border-accent bg-accent-soft p-3">
          <Field label="Betrag laut Tankbeleg (€)">
            <TextInput autoFocus inputMode="decimal" value={value} placeholder="z. B. 58,40"
              onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void finish()} />
          </Field>
          <p className="text-xs text-subtle">Wird bei der Rückgabe zusammen mit der Buchung kassiert. Beleg zum Fahrzeug legen.</p>
          <span className="flex justify-end gap-2">
            <Button disabled={busy} onClick={onCancelFinish}>Abbrechen</Button>
            <Button variant="primary" disabled={busy} onClick={() => void finish()}>Speichern & erledigt</Button>
          </span>
        </div>
      )}
      <ErrorList errors={error ? [error] : []} />
    </section>
  )
}
