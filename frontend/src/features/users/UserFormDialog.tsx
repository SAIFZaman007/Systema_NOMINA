import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { Button, Dialog } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { useToast } from '../../components/Toast'
import { FormField, inputClass } from '../../components/ui/Field'
import { errorMessage } from '../../lib/api'
import { todayIso } from '../../lib/dates'
import { useCostCenters, useLocations } from '../catalog/api'
import { isValidCedula } from '../catalog/cedula'
import { ROLES, type Person } from '../catalog/types'
import { useSaveUser } from './api'

const schema = z
  .object({
    first_name: z.string().trim().min(1, { error: 'common.required' }).max(80),
    last_name: z.string().trim().min(1, { error: 'common.required' }).max(80),
    cedula: z.string().trim().refine(isValidCedula, { error: 'users.form.cedulaInvalid' }),
    email: z.union([z.literal(''), z.email({ error: 'auth.emailInvalid' }).max(120)]),
    role: z.enum(ROLES),
    hire_date: z.iso.date({ error: 'common.required' }).refine((d) => d <= todayIso(), { error: 'users.form.hireFuture' }),
    location_id: z.string().min(1, { error: 'common.required' }),
    department: z.string().trim().min(1, { error: 'common.required' }).max(80),
    cost_center_id: z.string().min(1, { error: 'common.required' }),
    salary: z.coerce.number<string>({ error: 'users.form.salaryInvalid' }).min(0, { error: 'users.form.salaryInvalid' }).max(100_000, { error: 'users.form.salaryInvalid' }),
    is_active: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.role !== 'operativo' && !v.email) ctx.addIssue({ code: 'custom', path: ['email'], message: 'users.form.emailRequired' })
  })

type FormIn = z.input<typeof schema>
type FormOut = z.output<typeof schema>

const defaults = (p: Person | null): FormIn => ({
  first_name: p?.first_name ?? '',
  last_name: p?.last_name ?? '',
  cedula: p?.cedula ?? '',
  email: p?.email ?? '',
  role: p?.role ?? 'operativo',
  hire_date: p?.hire_date ?? todayIso(),
  location_id: p?.location_id ?? '',
  department: p?.department ?? '',
  cost_center_id: p?.cost_center_id ?? '',
  salary: p ? String(p.salary) : '',
  is_active: p?.is_active ?? true,
})

export function UserFormDialog({ open, person, onClose }: { open: boolean; person: Person | null; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onClose={onClose} title={person ? t('users.form.editTitle') : t('users.form.createTitle')} size="lg">
      {open && <UserFormLoader key={person?.id ?? 'new'} person={person} onDone={onClose} />}
    </Dialog>
  )
}

/** Waits for the select catalogs so react-hook-form's defaultValues match an existing option. */
function UserFormLoader({ person, onDone }: { person: Person | null; onDone: () => void }) {
  const locations = useLocations()
  const centers = useCostCenters()
  if (!locations.data || !centers.data) {
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    )
  }
  return <UserForm person={person} onDone={onDone} />
}

function UserForm({ person, onDone }: { person: Person | null; onDone: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const save = useSaveUser()
  const locations = useLocations()
  const centers = useCostCenters()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormIn, unknown, FormOut>({ resolver: zodResolver(schema), defaultValues: defaults(person) })

  const onSubmit = handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ id: person?.id, input: { ...values, email: values.email || null } })
      toast('success', person ? t('users.updated') : t('users.created'))
      onDone()
    } catch (error) {
      toast('error', errorMessage(error))
    }
  })

  const err = (key: keyof FormIn) => {
    const message = errors[key]?.message
    return message ? t(message as 'common.required') : undefined
  }
  const text = (key: keyof FormIn, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <FormField label={label} htmlFor={`u-${key}`} error={err(key)}>
      <input id={`u-${key}`} className={inputClass} aria-invalid={!!errors[key]} {...props} {...register(key)} />
    </FormField>
  )

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-brand-navy">{t('users.form.personal')}</legend>
        {text('first_name', t('users.columns.firstName'), { autoFocus: true, maxLength: 80 })}
        {text('last_name', t('users.columns.lastName'), { maxLength: 80 })}
        {text('cedula', t('users.columns.cedula'), { inputMode: 'numeric', maxLength: 10 })}
        {text('email', t('users.form.email'), { type: 'email', maxLength: 120, autoComplete: 'off' })}
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-brand-navy">{t('users.form.work')}</legend>
        <FormField label={t('users.columns.role')} htmlFor="u-role" error={err('role')} hint={t('users.form.roleHint')}>
          <select id="u-role" className={inputClass} {...register('role')}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {t(`users.roles.${r}`)}
              </option>
            ))}
          </select>
        </FormField>
        {text('hire_date', t('users.columns.hireDate'), { type: 'date', max: todayIso() })}
        <FormField label={t('schedules.filters.location')} htmlFor="u-location_id" error={err('location_id')}>
          <select id="u-location_id" className={inputClass} aria-invalid={!!errors.location_id} {...register('location_id')}>
            <option value="">—</option>
            {(locations.data ?? []).map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </FormField>
        {text('department', t('payroll.columns.department'), { maxLength: 80 })}
        <FormField label={t('payroll.columns.cost_center')} htmlFor="u-cost_center_id" error={err('cost_center_id')}>
          <select id="u-cost_center_id" className={inputClass} aria-invalid={!!errors.cost_center_id} {...register('cost_center_id')}>
            <option value="">—</option>
            {(centers.data ?? []).filter((c) => c.is_active || c.id === person?.cost_center_id).map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.name}
              </option>
            ))}
          </select>
        </FormField>
        {text('salary', t('payroll.columns.salary'), { type: 'number', min: 0, step: '0.01', inputMode: 'decimal' })}
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" className="size-4 accent-icon" {...register('is_active')} />
          {t('users.form.active')}
        </label>
      </fieldset>
      <div className="flex justify-end gap-2 border-t border-black/5 pt-4">
        <Button variant="ghost" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Spinner className="size-4" />}
          {t('common.save')}
        </Button>
      </div>
    </form>
  )
}
