import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Dialog } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { FormField, inputClass } from '../../components/ui/Field'
import { addDays, formatDmy } from '../../lib/dates'
import { initialDraft, validateAdjustment, type AdjustDraft, type AdjustError, type AdjustField } from './adjust'
import type { AdjustInput, ScheduleChange } from './types'

interface Props {
  change: ScheduleChange | null
  workerName: string
  busy: boolean
  onSave: (input: AdjustInput) => void
  onClose: () => void
}

const FIELDS = ['entry_date', 'entry_time', 'exit_date', 'exit_time'] as const satisfies readonly AdjustField[]

/**
 * "Editar Horas" popup (the client asked to keep the popup): the double chevron opens a modal with the
 * four fields of the Novedades design (Nueva Fecha/Hora Entrada, Nueva Fecha/Hora Salida) and the
 * required reason, so every manual correction of the biometric marks keeps its audit trail.
 */
export function AdjustHoursDialog({ change, workerName, busy, onSave, onClose }: Props) {
  const { t } = useTranslation()
  return (
    <Dialog open={!!change} onClose={onClose} title={t('changes.adjust.title')} size="lg">
      {change && <AdjustForm key={change.id} {...{ change, workerName, busy, onSave, onClose }} />}
    </Dialog>
  )
}

function AdjustForm({ change, workerName, busy, onSave, onClose }: Omit<Props, 'change'> & { change: ScheduleChange }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<AdjustDraft>(() => initialDraft(change))
  const [errors, setErrors] = useState<Partial<Record<AdjustField, AdjustError>>>({})
  const id = (field: AdjustField) => `adj-${field}`
  const message = (field: AdjustField) => (errors[field] ? t(`changes.adjust.errors.${errors[field]}`) : undefined)
  const update = (field: AdjustField, value: string) => setDraft((d) => ({ ...d, [field]: value }))

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const result = validateAdjustment(change, draft)
    if ('errors' in result) {
      setErrors(result.errors)
      const first = [...FIELDS, 'note' as const].find((f) => result.errors[f])
      if (first) document.getElementById(id(first))?.focus()
      return
    }
    setErrors({})
    onSave(result.input)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl bg-black/[.03] p-3 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
        <dt className="text-ink/60">{t('changes.columns.worker')}</dt>
        <dd className="font-medium">{workerName}</dd>
        <dt className="text-ink/60">{t('changes.columns.date')}</dt>
        <dd className="tabular-nums">{formatDmy(change.date)}</dd>
        <dt className="text-ink/60">{t('changes.columns.assigned')}</dt>
        <dd className="tabular-nums">{change.assigned}</dd>
        <dt className="text-ink/60">{t('changes.adjust.bioMarks')}</dt>
        <dd className="tabular-nums">
          {change.bio_entry_time ?? '—'} → {change.bio_exit_time ?? '—'}
        </dd>
      </dl>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {FIELDS.map((field) => {
          const isDate = field.endsWith('date')
          return (
            <FormField key={field} label={t(`changes.adjust.columns.${field}`)} htmlFor={id(field)} error={message(field)}>
              <input
                id={id(field)}
                type={isDate ? 'date' : 'text'}
                inputMode={isDate ? undefined : 'numeric'}
                maxLength={isDate ? undefined : 5}
                placeholder={isDate ? undefined : 'HH:MM'}
                min={field === 'entry_date' ? addDays(change.date, -1) : field === 'exit_date' ? draft.entry_date || change.date : undefined}
                max={field === 'entry_date' ? addDays(change.date, 1) : undefined}
                className={`${inputClass} tabular-nums`}
                value={draft[field]}
                onChange={(e) => update(field, e.target.value)}
                aria-invalid={!!errors[field]}
                aria-describedby={errors[field] ? `${id(field)}-error` : undefined}
              />
            </FormField>
          )
        })}
      </div>

      <FormField label={t('changes.adjust.note')} htmlFor={id('note')} error={message('note')} hint={t('changes.adjust.noteHint')}>
        <textarea
          id={id('note')}
          rows={3}
          maxLength={300}
          className={`${inputClass} h-auto py-2`}
          value={draft.note}
          onChange={(e) => update('note', e.target.value)}
          aria-invalid={!!errors.note}
          aria-describedby={errors.note ? `${id('note')}-error` : undefined}
        />
      </FormField>

      {change.adjustment && <p className="text-xs text-ink/55">{t('changes.adjust.previous', { by: change.adjustment.adjusted_by, note: change.adjustment.note })}</p>}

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
