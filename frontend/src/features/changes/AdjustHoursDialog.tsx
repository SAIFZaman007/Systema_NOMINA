import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Dialog } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { FormField, inputClass } from '../../components/ui/Field'
import { formatDmy } from '../../lib/dates'
import { hhmmToMinutes, normalizeTime } from '../../lib/time'
import type { AdjustInput, ScheduleChange } from './types'

interface Props {
  change: ScheduleChange | null
  workerName: string
  busy: boolean
  onSave: (input: AdjustInput) => void
  onClose: () => void
}

/** "Editar Horas": corrects the biometric marks with a mandatory note (audit trail). */
export function AdjustHoursDialog({ change, workerName, busy, onSave, onClose }: Props) {
  const { t } = useTranslation()
  return (
    <Dialog open={!!change} onClose={onClose} title={t('changes.adjust.title')}>
      {change && <AdjustForm key={change.id} {...{ change, workerName, busy, onSave, onClose }} />}
    </Dialog>
  )
}

function AdjustForm({ change, workerName, busy, onSave, onClose }: Omit<Props, 'change'> & { change: ScheduleChange }) {
  const { t } = useTranslation()
  const base = change.adjustment
  const [entry, setEntry] = useState(base?.entry_time ?? change.bio_entry_time ?? '')
  const [exitDate, setExitDate] = useState(base?.exit_date ?? change.bio_exit_date ?? change.date)
  const [exit, setExit] = useState(base?.exit_time ?? change.bio_exit_time ?? '')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    const entryValue = normalizeTime(entry)
    const exitValue = normalizeTime(exit)
    if (entryValue === null) next.entry = t('shifts.invalidTime')
    if (exitValue === null) next.exit = t('shifts.invalidTime')
    if (exitDate < change.date) next.exitDate = t('changes.adjust.exitDateBefore')
    if (entryValue && exitValue && exitDate === change.date && hhmmToMinutes(exitValue) <= hhmmToMinutes(entryValue))
      next.exit = t('shifts.form.exitAfterEntry')
    if (!note.trim()) next.note = t('changes.adjust.noteRequired')
    setErrors(next)
    if (Object.keys(next).length) return
    onSave({ entry_time: entryValue || null, exit_date: exitValue ? exitDate : null, exit_time: exitValue || null, note: note.trim() })
  }

  const err = (key: string) => errors[key]
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl bg-black/[.03] p-3 text-sm">
        <dt className="text-ink/60">{t('changes.columns.worker')}</dt>
        <dd className="font-medium">{workerName}</dd>
        <dt className="text-ink/60">{t('changes.columns.date')}</dt>
        <dd>{formatDmy(change.date)}</dd>
        <dt className="text-ink/60">{t('changes.columns.assigned')}</dt>
        <dd>{change.assigned}</dd>
        <dt className="text-ink/60">{t('changes.adjust.bioMarks')}</dt>
        <dd>
          {change.bio_entry_time ?? '—'} → {change.bio_exit_time ?? '—'}
        </dd>
      </dl>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label={t('changes.columns.bioEntry')} htmlFor="adj-entry" error={err('entry')}>
          <input id="adj-entry" className="field" inputMode="numeric" maxLength={5} placeholder="HH:MM" value={entry} onChange={(e) => setEntry(e.target.value)} aria-invalid={!!err('entry')} />
        </FormField>
        <FormField label={t('changes.columns.bioExitDate')} htmlFor="adj-exit-date" error={err('exitDate')}>
          <input id="adj-exit-date" type="date" className="field" min={change.date} value={exitDate} onChange={(e) => setExitDate(e.target.value)} aria-invalid={!!err('exitDate')} />
        </FormField>
        <FormField label={t('changes.columns.bioExit')} htmlFor="adj-exit" error={err('exit')}>
          <input id="adj-exit" className="field" inputMode="numeric" maxLength={5} placeholder="HH:MM" value={exit} onChange={(e) => setExit(e.target.value)} aria-invalid={!!err('exit')} />
        </FormField>
      </div>
      <FormField label={t('changes.adjust.note')} htmlFor="adj-note" error={err('note')} hint={t('changes.adjust.noteHint')}>
        <textarea id="adj-note" rows={3} maxLength={300} className={`${inputClass} h-auto py-2`} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={!!err('note')} />
      </FormField>
      {base && (
        <p className="text-xs text-ink/55">
          {t('changes.adjust.previous', { by: base.adjusted_by, note: base.note })}
        </p>
      )}
      <div className="flex justify-end gap-2 border-t border-black/5 pt-4">
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={busy}>
          {busy && <Spinner className="size-4" />}
          {t('common.save')}
        </Button>
      </div>
    </form>
  )
}
