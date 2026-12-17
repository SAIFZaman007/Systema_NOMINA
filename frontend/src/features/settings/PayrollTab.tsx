import { Menu, Search } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Dialog } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { useToast } from '../../components/Toast'
import { FormField, inputClass, Select } from '../../components/ui/Field'
import { ErrorState, SkeletonRows } from '../../components/ui/States'
import { errorMessage } from '../../lib/api'
import {
  useAccounts,
  useEmailTemplate,
  usePaymentAccounts,
  usePayrollItemMutations,
  usePayrollItems,
  useSaveEmailTemplate,
  useSavePaymentAccount,
} from './api'
import { EMAIL_MAX_LENGTH, insertVariable, renderEmail, unknownVariables, validateEmailTemplate, validatePaymentAccount } from './rules'
import { PayrollSettingsTab } from './RulesForms'
import { ACCOUNT_TYPES, BANKS, EMAIL_VARIABLES, type AccountType, type Bank, type EmailVariable, type PayrollItem, type PayrollItemInput } from './types'
import { AddButton, Card, FilledField, SaveButton, SectionTitle, Switch } from './ui'

/** "Roles de Pago" (redesign): rubros, accounting entries, payment accounts, e-mail template, plus the M2 parameters. */
export function PayrollTab({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation()
  const items = usePayrollItems()
  if (items.isError) return <ErrorState message={t('settings.loadError')} onRetry={() => void items.refetch()} />
  if (!items.data) return <SkeletonRows rows={6} />
  return (
    <div className="space-y-5">
      <Card className="space-y-7">
        <ItemsSection items={items.data} canEdit={canEdit} />
        <AccountsSection items={items.data} canEdit={canEdit} />
        <PaymentsSection canEdit={canEdit} />
        <EmailSection canEdit={canEdit} />
      </Card>
      <Card>
        <SectionTitle>{t('settings.payroll.params')}</SectionTitle>
        <p className="mb-3 text-xs text-ink/60">{t('settings.payroll.paramsHint')}</p>
        <PayrollSettingsTab canEdit={canEdit} embedded />
      </Card>
    </div>
  )
}

/** Native select of rubros grouped by Ingresos / Egresos. */
function ItemSelect({ items, value, onChange, label }: { items: PayrollItem[]; value: string; onChange: (id: string) => void; label: string }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col">
      <label htmlFor={id} className="mb-1 text-sm text-ink-soft">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} h-10 w-full sm:w-56`}>
        {(['income', 'deduction'] as const).map((kind) => (
          <optgroup key={kind} label={t(`settings.items.kinds.${kind}`)}>
            {items
              .filter((i) => i.kind === kind)
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                  {i.is_active ? '' : ` (${t('settings.items.inactive')})`}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </div>
  )
}

/** Ingreso / Egreso segmented toggle. */
function KindToggle({ value, onChange, disabled, hint }: { value: PayrollItem['kind']; onChange: (kind: PayrollItem['kind']) => void; disabled?: boolean; hint?: string }) {
  const { t } = useTranslation()
  return (
    <div>
      <div role="radiogroup" aria-label={t('settings.items.kind')} className="inline-flex rounded-lg bg-black/[.04] p-0.5">
        {(['income', 'deduction'] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={value === kind}
            disabled={disabled}
            onClick={() => onChange(kind)}
            className="h-9 rounded-md px-5 text-sm text-ink transition aria-checked:bg-ink aria-checked:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {t(`settings.items.kindOne.${kind}`)}
          </button>
        ))}
      </div>
      {hint && <p className="mt-1 max-w-[16rem] text-xs text-ink/55">{hint}</p>}
    </div>
  )
}

function ItemsSection({ items, canEdit }: { items: PayrollItem[]; canEdit: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { update } = usePayrollItemMutations()
  const [selectedId, setSelectedId] = useState(items[0]?.id ?? '')
  const [adding, setAdding] = useState(false)
  const item = items.find((i) => i.id === selectedId) ?? items[0]
  const [draft, setDraft] = useState<PayrollItemInput | null>(null)
  // The draft follows the selected rubro (and its saved values) until the user changes something.
  const current: PayrollItemInput | null = draft ?? (item ? { name: item.name, kind: item.kind, contributes_iess: item.contributes_iess, is_active: item.is_active } : null)
  const dirty = !!item && !!draft && (draft.kind !== item.kind || draft.contributes_iess !== item.contributes_iess || draft.is_active !== item.is_active)
  if (!item || !current) return null

  return (
    <section aria-labelledby="items-title">
      <SectionTitle id="items-title">{t('settings.items.title')}</SectionTitle>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <ItemSelect
          items={items}
          value={item.id}
          label={t('settings.items.select')}
          onChange={(id) => {
            setSelectedId(id)
            setDraft(null)
          }}
        />
        <KindToggle
          value={current.kind}
          disabled={!canEdit || !!item.payroll_field}
          hint={item.payroll_field ? t('settings.items.columnLocked') : undefined}
          onChange={(kind) => setDraft({ ...current, kind })}
        />
        <Switch label={t('settings.items.aportable')} hint={t('settings.items.aportableHint')} checked={current.contributes_iess} disabled={!canEdit} onChange={(v) => setDraft({ ...current, contributes_iess: v })} />
        <Switch label={t('settings.items.active')} hint={t('settings.items.activeHint')} checked={current.is_active} disabled={!canEdit} onChange={(v) => setDraft({ ...current, is_active: v })} />
        {canEdit && (
          <SaveButton
            busy={update.isPending}
            disabled={!dirty}
            onClick={() =>
              update.mutate(
                { id: item.id, input: current },
                { onSuccess: () => (setDraft(null), toast('success', t('settings.items.saved'))), onError: (e) => toast('error', errorMessage(e)) },
              )
            }
          />
        )}
      </div>
      {item.payroll_field && <p className="mt-2 text-xs text-ink/55">{t('settings.items.formulaNote')}</p>}
      {canEdit && (
        <div className="mt-3">
          <AddButton label={t('settings.items.add')} onClick={() => setAdding(true)} />
        </div>
      )}
      <NewItemDialog
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={(created) => {
          setAdding(false)
          setSelectedId(created.id)
          setDraft(null)
        }}
      />
    </section>
  )
}

function NewItemDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (item: PayrollItem) => void }) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onClose={onClose} title={t('settings.items.add')} size="sm">
      {open && <NewItemForm onClose={onClose} onCreated={onCreated} />}
    </Dialog>
  )
}

function NewItemForm({ onClose, onCreated }: { onClose: () => void; onCreated: (item: PayrollItem) => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { create } = usePayrollItemMutations()
  const [value, setValue] = useState<PayrollItemInput>({ name: '', kind: 'income', contributes_iess: false, is_active: true })
  const [error, setError] = useState<string | null>(null)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!value.name.trim()) return setError(t('common.required'))
    create.mutate(value, {
      onSuccess: (created) => (toast('success', t('settings.items.created')), onCreated(created)),
      onError: (err) => setError(errorMessage(err)),
    })
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label={t('settings.items.name')} htmlFor="item-name" error={error ?? undefined}>
        <input id="item-name" className={inputClass} maxLength={60} value={value.name} onChange={(e) => setValue({ ...value, name: e.target.value })} aria-invalid={!!error} autoFocus />
      </FormField>
      <KindToggle value={value.kind} onChange={(kind) => setValue({ ...value, kind })} />
      <div className="flex flex-wrap gap-6">
        <Switch label={t('settings.items.aportable')} hint={t('settings.items.aportableHint')} checked={value.contributes_iess} onChange={(v) => setValue({ ...value, contributes_iess: v })} />
        <Switch label={t('settings.items.active')} checked={value.is_active} onChange={(v) => setValue({ ...value, is_active: v })} />
      </div>
      <p className="text-xs text-ink/55">{t('settings.items.newNote')}</p>
      <div className="flex justify-end gap-2 border-t border-black/5 pt-4">
        <Button variant="ghost" onClick={onClose} disabled={create.isPending}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending && <Spinner className="size-4" />}
          {t('common.save')}
        </Button>
      </div>
    </form>
  )
}

/** Searchable "Selecciona Cuenta contable" combobox (WAI-ARIA combobox + listbox). */
function AccountCombobox({ value, onChange, disabled }: { value: string | null; onChange: (code: string | null) => void; disabled?: boolean }) {
  const { t } = useTranslation()
  const id = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const accounts = useAccounts(query)
  const all = useAccounts('')
  const selected = all.data?.find((a) => a.code === value)
  const matches = accounts.data ?? []
  const choose = (code: string) => {
    onChange(code)
    setQuery('')
    setOpen(false)
  }
  return (
    <div className="relative w-full sm:w-80">
      <Menu aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink/70" />
      <input
        role="combobox"
        aria-label={t('settings.accounts.account')}
        aria-expanded={open && matches.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && matches[active] ? `${id}-${matches[active]!.code}` : undefined}
        aria-autocomplete="list"
        disabled={disabled}
        placeholder={selected ? `${selected.code} · ${selected.name}` : t('settings.accounts.placeholder')}
        value={query}
        maxLength={60}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setOpen(true)
            setActive((a) => Math.min(a + 1, matches.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            if (matches[active]) choose(matches[active]!.code)
          } else if (e.key === 'Escape') setOpen(false)
        }}
        className={`h-12 w-full rounded-full bg-[#ece6f0] pr-10 pl-11 text-sm text-ink outline-none focus:ring-2 focus:ring-accent disabled:opacity-60 ${selected ? 'placeholder:text-ink' : 'placeholder:text-ink/60'}`}
      />
      <Search aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-ink/70" />
      {open && matches.length > 0 && (
        <ul id={`${id}-list`} role="listbox" aria-label={t('settings.accounts.account')} className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-xl bg-white p-1 shadow-xl ring-1 ring-black/10">
          {matches.map((a, i) => (
            <li
              key={a.code}
              id={`${id}-${a.code}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(a.code)}
              onMouseEnter={() => setActive(i)}
              className="cursor-pointer rounded-lg px-3 py-2 text-sm aria-selected:bg-accent/10"
            >
              <span className="font-medium tabular-nums">{a.code}</span> · {a.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function AccountsSection({ items, canEdit }: { items: PayrollItem[]; canEdit: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { setAccount } = usePayrollItemMutations()
  const [selectedId, setSelectedId] = useState(items[0]?.id ?? '')
  const item = items.find((i) => i.id === selectedId) ?? items[0]
  const [code, setCode] = useState<string | null | undefined>(undefined)
  const value = code === undefined ? (item?.account_code ?? null) : code
  if (!item) return null
  return (
    <section aria-labelledby="accounts-title">
      <SectionTitle id="accounts-title">{t('settings.accounts.title')}</SectionTitle>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <ItemSelect
          items={items}
          value={item.id}
          label={t('settings.items.select')}
          onChange={(id) => {
            setSelectedId(id)
            setCode(undefined)
          }}
        />
        <AccountCombobox value={value} disabled={!canEdit} onChange={setCode} />
        {canEdit && (
          <SaveButton
            busy={setAccount.isPending}
            disabled={value === item.account_code}
            onClick={() =>
              setAccount.mutate(
                { id: item.id, code: value },
                { onSuccess: () => (setCode(undefined), toast('success', t('settings.accounts.saved'))), onError: (e) => toast('error', errorMessage(e)) },
              )
            }
          />
        )}
      </div>
      <p className="mt-2 text-xs text-ink/55">{t('settings.accounts.demoNote')}</p>
    </section>
  )
}

function PaymentsSection({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const query = usePaymentAccounts()
  const save = useSavePaymentAccount()
  const [bank, setBank] = useState<Bank>(BANKS[0])
  const saved = query.data?.find((a) => a.bank === bank)
  const [number, setNumber] = useState<string | null>(null)
  const [type, setType] = useState<AccountType | null>(null)
  const [errors, setErrors] = useState<ReturnType<typeof validatePaymentAccount>>({})
  const value = { bank, account_number: number ?? saved?.account_number ?? '', account_type: type ?? saved?.account_type ?? 'checking' }
  const dirty = number !== null || type !== null
  const reset = () => (setNumber(null), setType(null), setErrors({}))

  return (
    <section aria-labelledby="payments-title">
      <SectionTitle id="payments-title">{t('settings.payments.title')}</SectionTitle>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <Select
          label={t('settings.payments.bank')}
          labelMode="plain"
          value={bank}
          options={BANKS.map((b) => ({ value: b, label: b }))}
          onChange={(v) => (setBank(v), reset())}
          className="w-full sm:w-56 [&_select]:h-10"
        />
        <FilledField
          label={t('settings.payments.number')}
          value={value.account_number}
          inputMode="numeric"
          maxLength={24}
          disabled={!canEdit}
          onChange={setNumber}
          error={errors.account_number && t(`settings.payments.errors.${errors.account_number}`)}
          className="w-full sm:w-44"
        />
        <Select
          label={t('settings.payments.type')}
          labelMode="plain"
          value={value.account_type}
          disabled={!canEdit}
          options={ACCOUNT_TYPES.map((a) => ({ value: a, label: t(`settings.payments.types.${a}`) }))}
          onChange={(v) => setType(v)}
          className="w-full sm:w-48 [&_select]:h-10"
        />
        {canEdit && (
          <SaveButton
            busy={save.isPending}
            disabled={!dirty}
            onClick={() => {
              const next = validatePaymentAccount(value)
              setErrors(next)
              if (Object.keys(next).length) return
              save.mutate(value, { onSuccess: () => (reset(), toast('success', t('settings.payments.saved', { bank }))), onError: (e) => toast('error', errorMessage(e)) })
            }}
          />
        )}
      </div>
      {!saved && !dirty && query.data && <p className="mt-2 text-xs text-ink/55">{t('settings.payments.notSet', { bank })}</p>}
    </section>
  )
}

function EmailSection({ canEdit }: { canEdit: boolean }) {
  const { t, i18n } = useTranslation()
  const query = useEmailTemplate()
  if (query.isError) return <ErrorState message={t('settings.loadError')} onRetry={() => void query.refetch()} />
  if (!query.data) return <SkeletonRows rows={2} />
  return <EmailForm key={query.data.body} body={query.data.body} canEdit={canEdit} lang={i18n.language} />
}

function EmailForm({ body, canEdit, lang }: { body: string; canEdit: boolean; lang: string }) {
  const { t } = useTranslation()
  const toast = useToast()
  const save = useSaveEmailTemplate()
  const [text, setText] = useState(body)
  const [error, setError] = useState<string | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const caret = useRef<number | null>(null)
  const id = useId()

  useEffect(() => {
    if (caret.current === null || !area.current) return
    area.current.focus()
    area.current.setSelectionRange(caret.current, caret.current)
    caret.current = null
  }, [text])

  const insert = (variable: EmailVariable) => {
    const el = area.current
    const next = insertVariable(text, el?.selectionStart ?? text.length, el?.selectionEnd ?? text.length, variable)
    caret.current = next.caret
    setText(next.text)
  }
  const preview = useMemo(() => {
    const month = new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric' }).format(new Date())
    return renderEmail(text, { NOMBRE: t('settings.email.sampleName'), MES_ROL: month })
  }, [text, lang, t])
  const unknown = unknownVariables(text)

  return (
    <section aria-labelledby="email-title">
      <SectionTitle id="email-title">{t('settings.email.title')}</SectionTitle>
      <div className="grid gap-4 md:grid-cols-[1fr_16rem]">
        <div>
          <label htmlFor={id} className="sr-only">
            {t('settings.email.body')}
          </label>
          <textarea
            id={id}
            ref={area}
            rows={6}
            maxLength={EMAIL_MAX_LENGTH}
            disabled={!canEdit}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={!!error}
            aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
            className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm leading-6 text-ink focus:border-accent focus:outline-none aria-invalid:border-red-600"
          />
          <p id={`${id}-help`} className="mt-1 text-xs text-ink/55">
            {t('settings.email.help')} · {text.length}/{EMAIL_MAX_LENGTH}
          </p>
          {error && (
            <p id={`${id}-error`} className="mt-1 text-xs text-red-700">
              {error}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <div>
            <p id={`${id}-vars`} className="mb-1 text-sm text-ink">
              {t('settings.email.variables')}
            </p>
            <ul aria-labelledby={`${id}-vars`} className="flex min-h-24 flex-wrap content-start gap-2 rounded-lg bg-[#dcdcdc] p-3">
              {EMAIL_VARIABLES.map((v) => (
                <li key={v}>
                  <button
                    type="button"
                    draggable={canEdit}
                    disabled={!canEdit}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', `[${v}]`)
                      e.dataTransfer.effectAllowed = 'copy'
                    }}
                    onClick={() => insert(v)}
                    aria-label={t('settings.email.insert', { variable: v })}
                    className="cursor-grab rounded-md border border-red-700/70 bg-[#1597f5] px-2.5 py-1 text-xs font-semibold text-white shadow-xs active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {v}
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[11px] text-ink/55">{t('settings.email.dragHint')}</p>
          </div>
          {canEdit && (
            <div className="flex justify-end">
              <SaveButton
                busy={save.isPending}
                disabled={text === body}
                onClick={() => {
                  const problem = validateEmailTemplate(text)
                  setError(problem && t(`settings.email.errors.${problem}`, { variables: unknown.map((u) => `[${u}]`).join(', ') }))
                  if (problem) return
                  save.mutate({ body: text }, { onSuccess: () => toast('success', t('settings.email.saved')), onError: (e) => toast('error', errorMessage(e)) })
                }}
              />
            </div>
          )}
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs font-medium text-icon">{t('settings.email.preview')}</summary>
        <p className="mt-2 rounded-lg bg-black/[.03] p-3 text-[13px] whitespace-pre-line text-ink/80">{preview}</p>
      </details>
    </section>
  )
}
