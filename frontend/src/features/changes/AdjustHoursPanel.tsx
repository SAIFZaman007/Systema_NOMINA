import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { addDays, formatDmy } from '../../lib/dates'
import { initialDraft, validateAdjustment, type AdjustDraft, type AdjustError, type AdjustField } from './adjust'
import type { AdjustInput, ScheduleChange } from './types'

interface Props {
  change: ScheduleChange
  workerName: string
  busy: boolean
  onSave: (input: AdjustInput) => void
  onClose: () => void
}

const COLUMNS = ['entry_date', 'entry_time', 'exit_date', 'exit_time'] as const satisfies readonly AdjustField[]

/**
 * "Editar Horas" from the Novedades redesign: the double chevron opens a small table with Nueva Fecha
 * Entrada, Nueva Hora Entrada, Nueva Fecha Salida and Nueva Hora Salida under the row. A short reason is
 * still required so every manual correction of the biometric marks keeps its audit trail.
 */
export function AdjustHoursPanel({ change, workerName, busy, onSave, onClose }: Props) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<AdjustDraft>(() => initialDraft(change))
  const [errors, setErrors] = useState<Partial<Record<AdjustField, AdjustError>>>({})
  const id = (field: AdjustField) => `adj-${change.id}-${field}`
  const message = (field: AdjustField) => errors[field] && t(`changes.adjust.errors.${errors[field]}`)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const result = validateAdjustment(change, draft)
    if ('errors' in result) {
      setErrors(result.errors)
      document.getElementById(id(Object.keys(result.errors)[0] as AdjustField))?.focus()
      return
    }
    setErrors({})
    onSave(result.input)
  }

  const input = (field: (typeof COLUMNS)[number]) => {
    const isDate = field.endsWith('date')
    return (
      <input
        id={id(field)}
        type={isDate ? 'date' : 'text'}
        inputMode={isDate ? undefined : 'numeric'}
        maxLength={isDate ? undefined : 5}
        placeholder={isDate ? undefined : 'HH:MM'}
        min={field === 'entry_date' ? addDays(change.date, -1) : field === 'exit_date' ? draft.entry_date || change.date : undefined}
        max={field === 'entry_date' ? addDays(change.date, 1) : undefined}
        value={draft[field]}
        onChange={(e) => setDraft((d) => ({ ...d, [field]: e.target.value }))}
        aria-invalid={!!errors[field]}
        aria-describedby={errors[field] ? `${id(field)}-error` : undefined}
        className="h-8 w-full rounded-md border border-line bg-white px-2 text-[12px] tabular-nums focus:border-accent focus:outline-none aria-invalid:border-red-600"
      />
    )
  }

  return (
    <form onSubmit={submit} noValidate aria-label={t('changes.adjust.open', { name: workerName, date: formatDmy(change.date) })} className="space-y-2 rounded-lg bg-white p-3 shadow-[0_2px_8px_rgba(0,0,0,.12)] ring-1 ring-black/10">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse">
          <thead>
            <tr>
              {COLUMNS.map((field) => (
                <th key={field} scope="col" className="border border-black/40 bg-[#f0f0f0] px-2 py-1.5 text-left text-[11px] font-semibold text-ink-soft">
                  <label htmlFor={id(field)}>{t(`changes.adjust.columns.${field}`)}</label>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {COLUMNS.map((field) => (
                <td key={field} className="border border-black/40 px-1.5 py-1.5 align-top">
                  {input(field)}
                  {errors[field] && (
                    <p id={`${id(field)}-error`} className="mt-1 text-[11px] text-red-700">
                      {message(field)}
                    </p>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[220px] flex-1">
          <label htmlFor={id('note')} className="mb-1 block text-[11px] font-medium text-ink-soft">
            {t('changes.adjust.note')} <span className="font-normal text-ink/55">· {t('changes.adjust.noteHint')}</span>
          </label>
          <input
            id={id('note')}
            maxLength={300}
            value={draft.note}
            onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
            aria-invalid={!!errors.note}
            aria-describedby={errors.note ? `${id('note')}-error` : undefined}
            className="h-8 w-full rounded-md border border-line bg-white px-2 text-[12px] focus:border-accent focus:outline-none aria-invalid:border-red-600"
          />
          {errors.note && (
            <p id={`${id('note')}-error`} className="mt-1 text-[11px] text-red-700">
              {message('note')}
            </p>
          )}
        </div>
        <Button variant="ghost" className="h-8" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" className="h-8" disabled={busy}>
          {busy && <Spinner className="size-4" />}
          {t('common.save')}
        </Button>
      </div>
      {change.adjustment && <p className="text-[11px] text-ink/55">{t('changes.adjust.previous', { by: change.adjustment.adjusted_by, note: change.adjustment.note })}</p>}
    </form>
  )
}
