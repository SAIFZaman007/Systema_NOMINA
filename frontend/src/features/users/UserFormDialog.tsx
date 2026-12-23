import { zodResolver } from '@hookform/resolvers/zod'
import {
  Award,
  Building2,
  Calendar,
  CloudUpload,
  CreditCard,
  Download,
  FileText,
  Hash,
  IdCard,
  Mail,
  MapPin,
  Phone,
  ShieldAlert,
  Trash2,
  Upload,
  User,
  UserCircle,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { useFieldArray, useForm, useWatch, type Path } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button, Dialog } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { useToast } from '../../components/Toast'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { FormField, inputClass } from '../../components/ui/Field'
import { ToolbarButton } from '../../components/ui/Toolbar'
import { errorMessage } from '../../lib/api'
import { todayIso } from '../../lib/dates'
import { uid } from '../../lib/mock'
import { useCostCenters, useLocations } from '../catalog/api'
import { fullName, ROLES, type Person } from '../catalog/types'
import { useDeleteUsers, useSaveUser, useUploadDocument } from './api'
import { errorPaths, fieldId } from './formErrors'
import {
  ACCOUNT_TYPES,
  BANKS,
  BLOOD_TYPES,
  DOCUMENT_TYPES,
  EDUCATION_LEVELS,
  MARITAL_STATUSES,
  MAX_CHILDREN,
  MAX_PERSON_DOCUMENTS,
  RELATIONSHIPS,
  YES_NO,
} from './options'
import { downloadProfile } from './profileExport'
import { emptyChild, toFormValues, toPersonInput, userSchema, type UserFormIn, type UserFormOut } from './validation'

export function UserFormDialog({ open, person, onClose }: { open: boolean; person: Person | null; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onClose={onClose} title={person ? t('users.form.editTitle') : t('users.form.createTitle')} size="xl">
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

type FieldPath = Path<UserFormIn>
const OTHER_BANK = '__other__'
const COUNT_OPTIONS = Array.from({ length: MAX_CHILDREN + 1 }, (_, n) => String(n))
const grid = 'grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3'

/**
 * "Edición de Usuarios" (Figma): one scrolling form with the design's sections, the person actions in
 * a bar at the top and Guardar/Cancelar at the bottom. Admin only (the list disables the button for others).
 */
function UserForm({ person, onDone }: { person: Person | null; onDone: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const save = useSaveUser()
  const remove = useDeleteUsers()
  const upload = useUploadDocument()
  const locations = useLocations()
  const centers = useCostCenters()
  const formRef = useRef<HTMLFormElement>(null)
  const filesInput = useRef<HTMLInputElement>(null)
  const actaInput = useRef<HTMLInputElement>(null)
  const actaFor = useRef<number | null>(null)
  const [uploading, setUploading] = useState<'files' | number | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting, isSubmitted },
  } = useForm<UserFormIn, unknown, UserFormOut>({
    resolver: zodResolver(userSchema),
    defaultValues: toFormValues(person, todayIso()),
    shouldFocusError: false,
  })
  const children = useFieldArray({ control, name: 'children', keyName: 'key' })
  const documents = useFieldArray({ control, name: 'documents', keyName: 'key' })
  const [disability, isActive, bank] = useWatch({ control, name: ['labor.disability', 'is_active', 'labor.bank_name'] })
  const [otherBank, setOtherBank] = useState(() => !!bank && !(BANKS as readonly string[]).includes(bank))
  const set = (path: FieldPath, value: unknown) => setValue(path, value as never, { shouldDirty: true, shouldValidate: isSubmitted })

  const flat = errorPaths(errors)
  const errorAt = (path: string): string | undefined => {
    const message = flat.find(([p]) => p === path)?.[1]
    return message ? t(message as 'common.required') : undefined
  }
  const a11y = (path: string) => ({
    id: fieldId(path),
    'aria-invalid': !!errorAt(path),
    'aria-describedby': errorAt(path) ? `${fieldId(path)}-error` : undefined,
  })
  const f = (key: string, n?: number): string =>
    n === undefined ? t(`users.form.fields.${key}` as 'users.form.fields.phone') : t(`users.form.fields.${key}` as 'users.form.fields.childName', { n })

  const onSubmit = handleSubmit(
    async (values) => {
      try {
        await save.mutateAsync({ id: person?.id, input: toPersonInput(values) })
        toast('success', person ? t('users.updated') : t('users.created'))
        onDone()
      } catch (error) {
        toast('error', errorMessage(error))
      }
    },
    () => {
      toast('error', t('users.form.fixErrors'))
      // Jump to the first invalid field in reading order once the errors are rendered.
      setTimeout(() => {
        const el = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
        el?.focus({ preventScroll: true })
      })
    },
  )

  /** "Número de Hijos" drives the "Información de Hijo - N" blocks. */
  const setChildrenCount = (value: string) => {
    const n = Math.min(MAX_CHILDREN, Math.max(0, Number(value) || 0))
    const current = children.fields.length
    if (n > current) children.append(Array.from({ length: n - current }, emptyChild), { shouldFocus: false })
    else if (n < current) children.remove(Array.from({ length: current - n }, (_, i) => n + i))
  }

  const uploadActa = async (file: File | undefined) => {
    const index = actaFor.current
    if (!file || index === null) return
    setUploading(index)
    try {
      set(`children.${index}.birth_certificate`, await upload.mutateAsync(file))
      toast('success', t('users.form.documentUploaded'))
    } catch (error) {
      toast('error', errorMessage(error))
    } finally {
      setUploading(null)
    }
  }
  const uploadFiles = async (files: File[]) => {
    const room = MAX_PERSON_DOCUMENTS - documents.fields.length
    if (files.length > room) toast('error', t('users.form.tooManyDocuments'))
    const batch = files.slice(0, Math.max(0, room))
    if (batch.length === 0) return
    setUploading('files')
    let done = 0
    try {
      for (const file of batch) {
        documents.append({ id: uid(), ...(await upload.mutateAsync(file)) })
        done++
      }
    } catch (error) {
      toast('error', errorMessage(error))
    } finally {
      setUploading(null)
      if (done) toast('success', t('users.form.filesUploaded', { count: done }))
    }
  }

  // ── field builders ───────────────────────────────────────────────────────
  const iconInput = (path: FieldPath, label: string, Icon: LucideIcon | null, props: InputHTMLAttributes<HTMLInputElement> = {}, hint?: string, className?: string) => (
    <FormField label={label} htmlFor={fieldId(path)} error={errorAt(path)} hint={hint} className={className}>
      <div className="relative">
        {Icon && <Icon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink/50" />}
        <input className={`${inputClass} ${Icon ? 'pl-9!' : ''}`} autoComplete="off" {...a11y(path)} {...props} {...register(path)} />
      </div>
    </FormField>
  )
  const select = (
    path: FieldPath,
    label: string,
    options: readonly { value: string; label: string }[],
    opts: { hint?: string; empty?: boolean; onChange?: (value: string) => void } = {},
  ) => (
    <FormField label={label} htmlFor={fieldId(path)} error={errorAt(path)} hint={opts.hint}>
      <select className={inputClass} {...a11y(path)} {...register(path, { onChange: opts.onChange && ((e: { target: { value: string } }) => opts.onChange!(e.target.value)) })}>
        {opts.empty !== false && <option value="">—</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FormField>
  )
  const section = (title: string, body: ReactNode, id?: string) => (
    <section aria-labelledby={id} className="rounded-xl bg-white p-4 ring-1 ring-black/5 sm:p-5">
      <h3 id={id} className="mb-3 border-b border-ink/30 pb-1 text-base font-semibold text-brand-navy">
        {title}
      </h3>
      {body}
    </section>
  )

  const bankSelectValue = otherBank ? OTHER_BANK : bank

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="-mx-5 -my-4">
      {/* Person actions (Figma header): Eliminar Usuario · Cargar Archivos · Descargar Información · ¿Activo? */}
      <div
        role="toolbar"
        aria-label={t('users.form.actions.label')}
        className="sticky -top-4 z-10 flex flex-wrap items-center gap-1 border-b border-black/5 bg-panel-row/95 px-3 py-1.5 backdrop-blur sm:px-4"
      >
        {person && <ToolbarButton icon={Trash2} label={t('users.form.actions.delete')} onClick={() => setConfirmDelete(true)} />}
        <ToolbarButton
          icon={CloudUpload}
          label={t('users.form.actions.upload')}
          busy={uploading === 'files'}
          disabled={uploading !== null || documents.fields.length >= MAX_PERSON_DOCUMENTS}
          onClick={() => filesInput.current?.click()}
        />
        {person && (
          <ToolbarButton icon={Download} label={t('users.form.actions.download')} title={t('users.form.downloadSaved')} onClick={() => downloadProfile(person, t)} />
        )}
        <span className="flex-1" />
        <label className="flex cursor-pointer items-center gap-2 px-2 text-sm font-medium text-ink-soft">
          {t('users.form.actions.active')}
          <input type="checkbox" role="switch" className="peer sr-only" aria-checked={isActive} {...register('is_active')} />
          <span
            aria-hidden
            className="relative h-6 w-11 shrink-0 rounded-full bg-black/25 transition-colors peer-checked:bg-brand-navy peer-focus-visible:ring-2 peer-focus-visible:ring-accent after:absolute after:top-1 after:left-1 after:size-4 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"
          />
        </label>
      </div>

      <div className="space-y-4 bg-panel px-3 py-4 sm:px-5">
        <p className="flex items-start gap-2 rounded-lg bg-white/70 px-3 py-2 text-xs text-ink/70">
          <ShieldAlert aria-hidden className="mt-px size-4 shrink-0 text-icon" />
          {t('users.form.sensitive')}
        </p>

        {section(
          t('users.form.sections.main'),
          <div className={grid}>
            {iconInput('first_name', f('firstName'), User, { autoFocus: true, maxLength: 50 })}
            {iconInput('last_name', f('lastName'), User, { maxLength: 50 })}
            {iconInput('phone', f('phone'), Phone, { type: 'tel', inputMode: 'tel', maxLength: 20 }, t('users.form.hints.phone'))}
            {iconInput('email', f('email'), Mail, { type: 'email', maxLength: 100 }, t('users.form.roleHint'), 'sm:col-span-2')}
            {iconInput('cedula', f('cedula'), IdCard, { inputMode: 'numeric', maxLength: 10 })}
            {select('role', f('role'), ROLES.map((r) => ({ value: r, label: t(`users.roles.${r}`) })), { empty: false })}
            {iconInput('hire_date', f('hireDate'), Calendar, { type: 'date', max: todayIso() })}
            {iconInput('leave_date', f('leaveDate'), Calendar, { type: 'date' }, t('users.form.hints.leaveDate'))}
          </div>,
          'u-sec-main',
        )}

        {section(
          t('users.form.sections.personal'),
          <div className={grid}>
            <fieldset>
              <legend className="mb-1 block text-xs font-medium text-ink/70">{f('disability')}</legend>
              <div role="radiogroup" aria-label={f('disability')} className="grid h-9 grid-cols-2 gap-2">
                {([true, false] as const).map((value) => (
                  <button
                    key={String(value)}
                    type="button"
                    role="radio"
                    aria-checked={disability === value}
                    onClick={() => set('labor.disability', value)}
                    className={`rounded-md text-sm font-medium transition-colors ${
                      disability === value ? 'bg-ink text-white' : 'bg-black/10 text-ink/70 hover:bg-black/15'
                    }`}
                  >
                    {t(`users.options.yesNo.${value ? 'yes' : 'no'}`)}
                  </button>
                ))}
              </div>
            </fieldset>
            {select('labor.blood_type', f('bloodType'), BLOOD_TYPES.map((v) => ({ value: v, label: v })))}
            {iconInput('labor.birth_date', f('birthDate'), Calendar, { type: 'date', max: todayIso(), min: '1900-01-01' })}
            {iconInput('labor.birth_country', f('birthCountry'), MapPin, { maxLength: 100 })}
            {iconInput('labor.birth_city', f('birthCity'), MapPin, { maxLength: 100 })}
            {iconInput('labor.home_address', f('homeAddress'), MapPin, { maxLength: 255 })}
            {iconInput('labor.home_city', f('homeCity'), MapPin, { maxLength: 100 })}
            {iconInput('labor.home_country', f('homeCountry'), MapPin, { maxLength: 100 })}
          </div>,
          'u-sec-personal',
        )}

        {section(
          t('users.form.sections.payments'),
          <div className={grid}>
            <div className="space-y-2">
              <FormField label={f('bankName')} htmlFor={otherBank ? 'u-bank-select' : fieldId('labor.bank_name')} error={otherBank ? undefined : errorAt('labor.bank_name')}>
                <select
                  className={inputClass}
                  id={otherBank ? 'u-bank-select' : fieldId('labor.bank_name')}
                  aria-invalid={!otherBank && !!errorAt('labor.bank_name')}
                  aria-describedby={!otherBank && errorAt('labor.bank_name') ? `${fieldId('labor.bank_name')}-error` : undefined}
                  value={bankSelectValue}
                  onChange={(e) => {
                    const other = e.target.value === OTHER_BANK
                    setOtherBank(other)
                    set('labor.bank_name', other ? '' : e.target.value)
                  }}
                >
                  <option value="">—</option>
                  {BANKS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                  <option value={OTHER_BANK}>{t('users.form.otherBank')}</option>
                </select>
              </FormField>
              {otherBank && (
                <FormField label={f('bankOther')} htmlFor={fieldId('labor.bank_name')} error={errorAt('labor.bank_name')}>
                  <input className={inputClass} autoComplete="off" maxLength={100} {...a11y('labor.bank_name')} value={bank} onChange={(e) => set('labor.bank_name', e.target.value)} />
                </FormField>
              )}
            </div>
            {iconInput('labor.bank_account_number', f('accountNumber'), CreditCard, { inputMode: 'numeric', maxLength: 24 }, t('users.form.hints.accountNumber'))}
            {select('labor.bank_account_type', f('accountType'), ACCOUNT_TYPES.map((v) => ({ value: v, label: t(`users.options.account.${v}`) })))}
          </div>,
          'u-sec-payments',
        )}

        {section(
          t('users.form.sections.payroll'),
          <div className={grid}>
            {select('location_id', f('location'), (locations.data ?? []).map((l) => ({ value: l.id, label: l.name })))}
            {iconInput('department', f('department'), Building2, { maxLength: 80 })}
            {select(
              'cost_center_id',
              f('costCenter'),
              (centers.data ?? []).filter((c) => c.is_active || c.id === person?.cost_center_id).map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` })),
            )}
            {iconInput('salary', f('salary'), null, { type: 'number', min: 0, step: '0.01', inputMode: 'decimal' })}
            {iconInput('external_id', f('externalId'), Hash, { inputMode: 'numeric', maxLength: 9 }, t('users.form.hints.externalId'), 'sm:col-span-2')}
          </div>,
          'u-sec-payroll',
        )}

        {section(
          t('users.form.sections.labor'),
          <div className={grid}>
            {select('labor.education_level', f('educationLevel'), EDUCATION_LEVELS.map((v) => ({ value: v, label: t(`users.options.education.${v}`) })))}
            {iconInput('labor.degree_title', f('degreeTitle'), Award, { maxLength: 50 })}
            {select('labor.marital_status', f('maritalStatus'), MARITAL_STATUSES.map((v) => ({ value: v, label: t(`users.options.marital.${v}`) })))}
            {iconInput('labor.emergency_contact_name', f('emergencyName'), User, { maxLength: 50 })}
            {select('labor.emergency_contact_relationship', f('emergencyRelationship'), RELATIONSHIPS.map((v) => ({ value: v, label: t(`users.options.relationship.${v}`) })))}
            {iconInput('labor.emergency_contact_phone', f('emergencyPhone'), Phone, { type: 'tel', inputMode: 'tel', maxLength: 20 }, t('users.form.hints.phone'))}
            {iconInput('labor.spouse_name', f('spouseName'), User, { maxLength: 50 })}
            {select('labor.spouse_works', f('spouseWorks'), YES_NO.map((v) => ({ value: v, label: t(`users.options.yesNo.${v}`) })))}
            {iconInput('labor.spouse_employer', f('spouseEmployer'), MapPin, { maxLength: 50 })}
            {iconInput('labor.spouse_position', f('spousePosition'), UserCircle, { maxLength: 50 })}
            {select(
              'labor.children_count',
              f('childrenCount'),
              COUNT_OPTIONS.map((n) => ({ value: n, label: n })),
              { empty: false, hint: t('users.form.hints.childrenCount'), onChange: setChildrenCount },
            )}
          </div>,
          'u-sec-labor',
        )}

        {children.fields.map((child, i) =>
          section(
            t('users.form.sections.child', { n: i + 1 }),
            <div className={grid}>
              {iconInput(`children.${i}.name`, f('childName', i + 1), User, { maxLength: 100 })}
              {iconInput(`children.${i}.birth_date`, f('childBirthDate', i + 1), Calendar, { type: 'date', max: todayIso(), min: '1900-01-01' })}
              <ActaField
                index={i}
                control={control}
                busy={uploading === i}
                disabled={uploading !== null}
                onPick={() => {
                  actaFor.current = i
                  actaInput.current?.click()
                }}
                onClear={() => set(`children.${i}.birth_certificate`, null)}
              />
            </div>,
            `u-sec-child-${child.key}`,
          ),
        )}

        {section(
          t('users.form.sections.files'),
          <>
            {documents.fields.length === 0 ? (
              <p className="text-sm text-ink/60">{t('users.form.noFiles')}</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {documents.fields.map((doc, i) => (
                  <li key={doc.key} className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-panel px-2 py-1 text-xs text-icon" title={doc.name}>
                    <FileText aria-hidden className="size-3.5 shrink-0" />
                    <span className="truncate">{doc.name}</span>
                    <span className="shrink-0 text-ink/50">· {Math.max(1, Math.round(doc.size / 1024))} KB</span>
                    <button
                      type="button"
                      onClick={() => documents.remove(i)}
                      aria-label={t('users.form.removeDocument', { name: doc.name })}
                      className="ml-1 grid size-5 place-items-center rounded text-ink/60 hover:bg-black/5 hover:text-ink"
                    >
                      <X aria-hidden className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-ink/50">{t('users.form.hints.files', { max: MAX_PERSON_DOCUMENTS })}</p>
          </>,
          'u-sec-files',
        )}
      </div>

      <div className="sticky -bottom-4 z-10 flex justify-end gap-2 border-t border-black/5 bg-white px-5 py-3">
        <Button variant="ghost" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting || uploading !== null}>
          {isSubmitting && <Spinner className="size-4" />}
          {t('common.save')}
        </Button>
      </div>

      <input
        ref={filesInput}
        type="file"
        hidden
        multiple
        accept={DOCUMENT_TYPES.join(',')}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          void uploadFiles(files)
        }}
      />
      <input
        ref={actaInput}
        type="file"
        hidden
        accept={DOCUMENT_TYPES.join(',')}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          void uploadActa(file)
        }}
      />

      {person && (
        <ConfirmDialog
          open={confirmDelete}
          title={t('users.form.actions.delete')}
          confirmLabel={t('common.delete')}
          tone="danger"
          busy={remove.isPending}
          onClose={() => setConfirmDelete(false)}
          onConfirm={() =>
            remove.mutate([person.id], {
              onSuccess: () => {
                toast('success', t('users.deleted', { count: 1 }))
                setConfirmDelete(false)
                onDone()
              },
              onError: (e) => {
                setConfirmDelete(false)
                toast('error', errorMessage(e))
              },
            })
          }
        >
          <p>{t('users.confirmDeleteNamed', { name: fullName(person) })}</p>
        </ConfirmDialog>
      )}
    </form>
  )
}

/** "Acta de nacimiento Hijo - N": file chip + upload button, like the design's upload field. */
function ActaField({
  index,
  control,
  busy,
  disabled,
  onPick,
  onClear,
}: {
  index: number
  control: ReturnType<typeof useForm<UserFormIn, unknown, UserFormOut>>['control']
  busy: boolean
  disabled: boolean
  onPick: () => void
  onClear: () => void
}) {
  const { t } = useTranslation()
  const doc = useWatch({ control, name: `children.${index}.birth_certificate` })
  const label = t('users.form.fields.birthCertificate', { n: index + 1 })
  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-ink/70">{label}</span>
      <div className="flex h-9 items-center gap-1 rounded-md border border-line bg-white pr-1 pl-3 text-sm">
        {doc ? (
          <>
            <FileText aria-hidden className="size-4 shrink-0 text-icon" />
            <span className="min-w-0 flex-1 truncate" title={doc.name}>
              {doc.name}
            </span>
            <button
              type="button"
              onClick={onClear}
              aria-label={t('users.form.removeDocument', { name: doc.name })}
              className="grid size-7 place-items-center rounded text-ink/60 hover:bg-black/5 hover:text-ink"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </>
        ) : (
          <span className="flex-1 truncate text-muted">—</span>
        )}
        <button
          type="button"
          onClick={onPick}
          disabled={disabled}
          aria-label={`${doc ? t('users.form.replaceDocument') : t('users.form.uploadDocument')}: ${label}`}
          className="grid size-7 place-items-center rounded text-icon hover:bg-black/5 disabled:opacity-50"
        >
          {busy ? <Spinner className="size-3.5" /> : <Upload aria-hidden className="size-4" />}
        </button>
      </div>
      <p className="mt-1 text-xs text-ink/50">{t('users.form.hints.document')}</p>
    </div>
  )
}
