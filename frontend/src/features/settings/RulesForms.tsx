import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { useToast } from '../../components/Toast'
import { FormField, inputClass } from '../../components/ui/Field'
import { ErrorState, SkeletonRows } from '../../components/ui/States'
import { errorMessage } from '../../lib/api'
import { normalizeTime } from '../../lib/time'
import { useHourRules, usePayrollSettings, useSaveHourRules, useSavePayrollSettings } from './api'
import type { HourRules, PayrollSettings } from './types'

type Field<T> = { key: keyof T; min?: number; max?: number; step?: string; kind?: 'number' | 'time' | 'select'; options?: { value: string; label: string }[] }

/** Small generic settings form: numbers / HH:MM / selects, with range validation. */
function SettingsForm<T extends object>({
  value,
  fields,
  label,
  hint,
  canEdit,
  saving,
  onSave,
}: {
  value: T
  fields: Field<T>[]
  label: (key: keyof T) => string
  hint?: (key: keyof T) => string | undefined
  canEdit: boolean
  saving: boolean
  onSave: (v: T) => void
}) {
  const { t } = useTranslation()
  const initial = () => Object.fromEntries(Object.entries(value).map(([k, v]) => [k, String(v)]))
  // The parent re-mounts this form (key) whenever the saved value changes.
  const [draft, setDraft] = useState<Record<string, string>>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const dirty = fields.some((f) => draft[f.key as string] !== String(value[f.key]))

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    const out: Record<string, unknown> = { ...(value as Record<string, unknown>) }
    for (const f of fields) {
      const raw = (draft[f.key as string] ?? '').trim()
      if (f.kind === 'time') {
        const v = normalizeTime(raw)
        if (!v) next[f.key as string] = t('shifts.invalidTime')
        else out[f.key as string] = v
      } else if (f.kind === 'select') out[f.key as string] = raw
      else {
        const n = Number(raw.replace(',', '.'))
        if (raw === '' || !Number.isFinite(n) || (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max))
          next[f.key as string] = t('settings.rangeError', { min: f.min, max: f.max })
        else out[f.key as string] = n
      }
    }
    setErrors(next)
    if (!Object.keys(next).length) onSave(out as T)
  }

  return (
    <form onSubmit={submit} noValidate className="mx-auto w-full max-w-xl rounded-xl bg-white p-5">
      <fieldset disabled={!canEdit} className="grid gap-4 sm:grid-cols-2">
        {fields.map((f) => {
          const id = `set-${String(f.key)}`
          return (
            <FormField key={String(f.key)} label={label(f.key)} htmlFor={id} error={errors[f.key as string]} hint={hint?.(f.key)}>
              {f.kind === 'select' ? (
                <select id={id} className={inputClass} value={draft[f.key as string] ?? ''} onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}>
                  {f.options!.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={id}
                  className={inputClass}
                  inputMode={f.kind === 'time' ? 'numeric' : 'decimal'}
                  type={f.kind === 'time' ? 'text' : 'number'}
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  maxLength={f.kind === 'time' ? 5 : undefined}
                  aria-invalid={!!errors[f.key as string]}
                  value={draft[f.key as string] ?? ''}
                  onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                />
              )}
            </FormField>
          )
        })}
      </fieldset>
      {canEdit && (
        <div className="mt-5 flex items-center justify-end gap-2 border-t border-black/5 pt-4">
          {dirty && <span className="mr-auto text-xs text-ink/60">{t('common.unsaved')}</span>}
          <Button variant="ghost" disabled={!dirty || saving} onClick={() => (setErrors({}), setDraft(initial()))}>
            {t('common.discard')}
          </Button>
          <Button type="submit" disabled={!dirty || saving}>
            {saving && <Spinner className="size-4" />}
            {t('common.save')}
          </Button>
        </div>
      )}
    </form>
  )
}

export function PayrollSettingsTab({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const query = usePayrollSettings()
  const save = useSavePayrollSettings()
  if (query.isError) return <ErrorState message={t('settings.loadError')} onRetry={() => void query.refetch()} />
  if (!query.data) return <SkeletonRows rows={4} />
  return (
    <SettingsForm<PayrollSettings>
      key={JSON.stringify(query.data)}
      value={query.data}
      canEdit={canEdit}
      saving={save.isPending}
      label={(k) => t(`settings.payroll.${k}`)}
      hint={(k) => (k === 'monthly_hours' ? t('settings.payroll.monthlyHoursHint') : undefined)}
      fields={[
        { key: 'frequency', kind: 'select', options: [{ value: 'monthly', label: t('settings.payroll.monthly') }, { value: 'biweekly', label: t('settings.payroll.biweekly') }] },
        { key: 'pay_day', min: 1, max: 31, step: '1' },
        { key: 'monthly_hours', min: 1, max: 744, step: '1' },
        { key: 'iess_personal_rate', min: 0, max: 100, step: '0.01' },
        { key: 'overtime_50_factor', min: 1, max: 5, step: '0.01' },
        { key: 'overtime_100_factor', min: 1, max: 5, step: '0.01' },
      ]}
      onSave={(v) => save.mutate(v, { onSuccess: () => toast('success', t('common.saved')), onError: (e) => toast('error', errorMessage(e)) })}
    />
  )
}

export function HourRulesTab({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const query = useHourRules()
  const save = useSaveHourRules()
  if (query.isError) return <ErrorState message={t('settings.loadError')} onRetry={() => void query.refetch()} />
  if (!query.data) return <SkeletonRows rows={4} />
  return (
    <SettingsForm<HourRules>
      key={JSON.stringify(query.data)}
      value={query.data}
      canEdit={canEdit}
      saving={save.isPending}
      label={(k) => t(`settings.hours.${k}`)}
      hint={(k) => (k === 'min_rest_hours' ? t('settings.hours.restHint') : k === 'night_start' ? t('settings.hours.nightHint') : undefined)}
      fields={[
        { key: 'max_daily_hours', min: 1, max: 24, step: '0.5' },
        { key: 'max_weekly_hours', min: 1, max: 168, step: '0.5' },
        { key: 'min_rest_hours', min: 0, max: 24, step: '0.5' },
        { key: 'night_start', kind: 'time' },
        { key: 'night_end', kind: 'time' },
      ]}
      onSave={(v) => save.mutate(v, { onSuccess: () => toast('success', t('common.saved')), onError: (e) => toast('error', errorMessage(e)) })}
    />
  )
}
