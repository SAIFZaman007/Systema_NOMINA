import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '../../components/Toast'
import { ErrorState, SkeletonRows } from '../../components/ui/States'
import { errorMessage } from '../../lib/api'
import { normalizeTime } from '../../lib/time'
import { useHourRules, usePayrollSettings, useSaveHourRule, type HourRuleSave } from './api'
import { parseNumber, validateHourRule, type RuleErrors } from './rules'
import { NIGHT_SURCHARGE_FACTOR, type HourRuleKey } from './types'
import { Card, FilledField, SaveButton, SectionTitle, Switch } from './ui'

/** Field of a rule row: its key in the rule, whether it may be empty ("Hasta" open-ended) and its kind. */
type FieldKey = 'amount_per_minute' | 'from_hours' | 'to_hours' | 'discount_hours' | 'start' | 'end' | 'max_daily_hours' | 'max_weekly_hours' | 'min_rest_hours'
type FieldSpec = { key: FieldKey; optional?: boolean; kind?: 'number' | 'time' | 'money' }

const ROWS: { key: Exclude<HourRuleKey, 'schedule_limits'>; fields: FieldSpec[] }[] = [
  { key: 'late_charge', fields: [{ key: 'amount_per_minute', kind: 'money' }] },
  { key: 'break_discount_1', fields: [{ key: 'from_hours' }, { key: 'to_hours', optional: true }, { key: 'discount_hours' }] },
  { key: 'break_discount_2', fields: [{ key: 'from_hours' }, { key: 'to_hours', optional: true }, { key: 'discount_hours' }] },
  { key: 'night', fields: [{ key: 'start', kind: 'time' }, { key: 'end', kind: 'time' }] },
  { key: 'supplementary', fields: [{ key: 'from_hours' }, { key: 'to_hours', optional: true }] },
  { key: 'extraordinary', fields: [{ key: 'from_hours' }, { key: 'to_hours', optional: true }] },
]
const LIMIT_FIELDS: FieldSpec[] = [{ key: 'max_daily_hours' }, { key: 'max_weekly_hours' }, { key: 'min_rest_hours' }]

const toText = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const toTimeText = (v: unknown) => (typeof v === 'string' ? (v.length === 8 ? v : `${v}:00`) : '')

/** "Reglas de Horas" (redesign): one row per rule, each with its own Activo switch and Guardar. */
export function HourRulesTab({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation()
  const query = useHourRules()
  const payroll = usePayrollSettings()
  if (query.isError) return <ErrorState message={t('settings.loadError')} onRetry={() => void query.refetch()} />
  if (!query.data) return <SkeletonRows rows={6} />
  const factors = { supplementary: payroll.data?.overtime_50_factor ?? 1.5, extraordinary: payroll.data?.overtime_100_factor ?? 2, night: NIGHT_SURCHARGE_FACTOR }
  return (
    <div className="space-y-5">
      <Card>
        <SectionTitle>{t('settings.hours.title')}</SectionTitle>
        <div className="divide-y divide-black/5">
          {ROWS.map((row) => (
            <RuleRow
              key={`${row.key}-${JSON.stringify(query.data[row.key])}`}
              ruleKey={row.key}
              value={query.data[row.key] as unknown as Record<string, unknown>}
              fields={row.fields}
              canEdit={canEdit}
              hint={t(`settings.hours.rules.${row.key}.hint`, { factor: factors[row.key as keyof typeof factors] ?? '' })}
            />
          ))}
        </div>
      </Card>
      <Card>
        <SectionTitle>{t('settings.hours.limits.title')}</SectionTitle>
        <p className="mb-3 text-xs text-ink/60">{t('settings.hours.limits.hint')}</p>
        <RuleRow
          key={JSON.stringify(query.data.schedule_limits)}
          ruleKey="schedule_limits"
          value={query.data.schedule_limits as unknown as Record<string, unknown>}
          fields={LIMIT_FIELDS}
          canEdit={canEdit}
          noSwitch
        />
      </Card>
    </div>
  )
}

function RuleRow({
  ruleKey,
  value,
  fields,
  canEdit,
  hint,
  noSwitch = false,
}: {
  ruleKey: HourRuleKey
  value: Record<string, unknown>
  fields: FieldSpec[]
  canEdit: boolean
  hint?: string
  noSwitch?: boolean
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const save = useSaveHourRule()
  const initial = () => Object.fromEntries(fields.map((f) => [f.key, f.kind === 'time' ? toTimeText(value[f.key]) : toText(value[f.key])]))
  const [draft, setDraft] = useState<Record<string, string>>(initial)
  const [active, setActive] = useState<boolean>(value.active === true)
  const [errors, setErrors] = useState<RuleErrors>({})
  const dirty = active !== (value.active === true) || fields.some((f) => draft[f.key] !== initial()[f.key])
  const labelId = `rule-${ruleKey}`

  const submit = () => {
    const next: Record<string, unknown> = noSwitch ? {} : { active }
    const parseErrors: RuleErrors = {}
    for (const f of fields) {
      const raw = (draft[f.key] ?? '').trim()
      if (f.kind === 'time') {
        const time = normalizeTime(raw.length === 8 ? raw.slice(0, 5) : raw)
        if (!time) parseErrors[f.key] = 'time'
        next[f.key] = time ?? ''
        continue
      }
      const n = parseNumber(f.kind === 'money' ? raw.replace(/^\$/, '') : raw)
      if (n === undefined || (n === null && !f.optional)) parseErrors[f.key] = 'number'
      next[f.key] = n ?? null
    }
    const all = { ...parseErrors, ...(Object.keys(parseErrors).length ? {} : validateHourRule(ruleKey, next as never)) }
    setErrors(all)
    if (Object.keys(all).length) return
    save.mutate({ key: ruleKey, value: next } as HourRuleSave, {
      onSuccess: () => toast('success', t('settings.hours.saved', { rule: t(`settings.hours.rules.${ruleKey}.name`) })),
      onError: (e) => toast('error', errorMessage(e)),
    })
  }

  return (
    <section aria-labelledby={labelId} className="grid grid-cols-1 items-start gap-3 py-3 sm:grid-cols-[8.5rem_12rem_1fr_auto] sm:gap-4">
      <h3 id={labelId} className="pt-1 text-sm font-medium text-ink">
        {t(`settings.hours.rules.${ruleKey}.name`)}
      </h3>
      {noSwitch ? <span className="hidden sm:block" /> : <Switch label={t('settings.hours.active')} hint={hint} checked={active} disabled={!canEdit} onChange={setActive} />}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {fields.map((f) => {
          const error = errors[f.key]
          return (
            <FilledField
              key={f.key}
              label={t(`settings.hours.fields.${f.key}`)}
              value={draft[f.key] ?? ''}
              prefix={f.kind === 'money' ? '$' : undefined}
              inputMode={f.kind === 'time' ? 'numeric' : 'decimal'}
              placeholder={f.kind === 'time' ? 'HH:MM:SS' : f.optional ? t('settings.hours.noLimit') : undefined}
              maxLength={f.kind === 'time' ? 8 : 10}
              disabled={!canEdit}
              onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))}
              error={error && t(`settings.hours.errors.${error}`)}
            />
          )
        })}
      </div>
      {canEdit && (
        <div className="flex sm:justify-end">
          <SaveButton busy={save.isPending} disabled={!dirty} onClick={submit} />
        </div>
      )}
    </section>
  )
}
