import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { Button, Dialog } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { useToast } from '../../components/Toast'
import { errorMessage } from '../../lib/api'
import { hhmmToMinutes, minutesToHHMM, normalizeTime, toHHMM } from '../../lib/time'
import { useCreateShift, useUpdateShift, type Shift, type ShiftInput } from './api'
import { TagPicker } from './TagsPopover'

const time = (optional: boolean) =>
  z
    .string()
    .transform((v) => normalizeTime(v))
    .refine((v) => v !== null && (optional || v !== ''), { error: 'shifts.invalidTime' })
    .transform((v) => v as string)

const schema = z
  .object({
    name: z.string().trim().min(1, { error: 'shifts.form.nameRequired' }).max(80),
    entry_time: time(false),
    exit_time: time(false),
    entry_time_2: time(true),
    exit_time_2: time(true),
    break_time: time(true),
    has_transport: z.boolean(),
    is_active: z.boolean(),
    tag_ids: z.array(z.string()),
  })
  .superRefine((v, ctx) => {
    if (v.exit_time <= v.entry_time) ctx.addIssue({ code: 'custom', path: ['exit_time'], message: 'shifts.form.exitAfterEntry' })
    if (!v.entry_time_2 !== !v.exit_time_2)
      ctx.addIssue({ code: 'custom', path: [v.entry_time_2 ? 'exit_time_2' : 'entry_time_2'], message: 'shifts.form.bothOrNone' })
    if (v.entry_time_2 && v.exit_time_2) {
      if (v.entry_time_2 < v.exit_time)
        ctx.addIssue({ code: 'custom', path: ['entry_time_2'], message: 'shifts.form.secondAfterFirst' })
      if (v.exit_time_2 <= v.entry_time_2)
        ctx.addIssue({ code: 'custom', path: ['exit_time_2'], message: 'shifts.form.exitAfterEntry' })
    }
  })

type FormIn = z.input<typeof schema>
type FormOut = z.output<typeof schema>

const toDefaults = (shift?: Shift | null): FormIn => ({
  name: shift?.name ?? '',
  entry_time: toHHMM(shift?.entry_time) || '08:00',
  exit_time: toHHMM(shift?.exit_time) || '12:00',
  entry_time_2: toHHMM(shift?.entry_time_2),
  exit_time_2: toHHMM(shift?.exit_time_2),
  break_time: minutesToHHMM(shift?.break_minutes ?? 60),
  has_transport: shift?.has_transport ?? false,
  is_active: shift?.is_active ?? true,
  tag_ids: shift?.tags.map((tag) => tag.id) ?? [],
})

interface Props {
  open: boolean
  shift: Shift | null
  onClose: () => void
}

export function ShiftFormDialog({ open, shift, onClose }: Props) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onClose={onClose} title={shift ? t('shifts.form.editTitle') : t('shifts.form.createTitle')}>
      {/* Re-mount per shift so defaults are always fresh. */}
      {open && <ShiftForm key={shift?.id ?? 'new'} shift={shift} onDone={onClose} />}
    </Dialog>
  )
}

function ShiftForm({ shift, onDone }: { shift: Shift | null; onDone: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const create = useCreateShift()
  const update = useUpdateShift()
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormIn, unknown, FormOut>({ resolver: zodResolver(schema), defaultValues: toDefaults(shift) })
  const tagIds = useWatch({ control, name: 'tag_ids' })

  const onSubmit = handleSubmit(async ({ break_time, entry_time_2, exit_time_2, ...values }) => {
    const body: ShiftInput = {
      ...values,
      entry_time_2: entry_time_2 || null,
      exit_time_2: exit_time_2 || null,
      break_minutes: break_time ? hhmmToMinutes(break_time) : 0,
    }
    try {
      if (shift) await update.mutateAsync({ id: shift.id, patch: body })
      else await create.mutateAsync(body)
      toast('success', shift ? t('shifts.saved') : t('shifts.created'))
      onDone()
    } catch (error) {
      toast('error', errorMessage(error))
    }
  })

  const err = (key: keyof FormIn) => {
    const message = errors[key]?.message
    return message ? <p className="mt-1 text-xs text-red-600">{t(message as 'shifts.invalidTime')}</p> : null
  }

  const timeField = (key: 'entry_time' | 'exit_time' | 'entry_time_2' | 'exit_time_2', label: string, optional = false) => (
    <div>
      <label htmlFor={key} className="mb-1 block text-xs font-medium text-ink/70">
        {label}
      </label>
      <input
        id={key}
        inputMode="numeric"
        maxLength={5}
        placeholder={optional ? t('shifts.na') : 'HH:MM'}
        aria-invalid={!!errors[key]}
        className="field aria-invalid:border-red-400"
        {...register(key)}
      />
      {err(key)}
    </div>
  )

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <div>
        <label htmlFor="name" className="mb-1 block text-xs font-medium text-ink/70">
          {t('shifts.form.name')}
        </label>
        <input id="name" autoFocus maxLength={80} className="field text-left" aria-invalid={!!errors.name} {...register('name')} />
        {err('name')}
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-brand-navy">{t('shifts.form.segment1')}</legend>
        <div className="grid grid-cols-2 gap-3">
          {timeField('entry_time', t('shifts.columns.entry'))}
          {timeField('exit_time', t('shifts.columns.exit'))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-brand-navy">{t('shifts.form.segment2')}</legend>
        <div className="grid grid-cols-2 gap-3">
          {timeField('entry_time_2', t('shifts.columns.entry2'), true)}
          {timeField('exit_time_2', t('shifts.columns.exit2'), true)}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 items-start gap-3">
        <div>
          <label htmlFor="break_time" className="mb-1 block text-xs font-medium text-ink/70">
            {t('shifts.columns.break')}
          </label>
          <input id="break_time" inputMode="numeric" maxLength={5} className="field" {...register('break_time')} />
          {err('break_time') ?? <p className="mt-1 text-xs text-ink/45">{t('shifts.form.breakHint')}</p>}
        </div>
        <div className="space-y-2 pt-5">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-icon" {...register('has_transport')} />
            {t('shifts.form.transport')}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-icon" {...register('is_active')} />
            {t('shifts.form.active')}
          </label>
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-brand-navy">{t('shifts.tags.title')}</p>
        <div className="rounded-lg border border-line p-2.5">
          <TagPicker selected={tagIds} onChange={(ids) => setValue('tag_ids', ids)} canCreate />
        </div>
      </div>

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
