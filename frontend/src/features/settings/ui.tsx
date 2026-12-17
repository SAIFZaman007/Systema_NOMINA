/** Small building blocks of the redesigned Configuración tabs (Roles de Pago, Centros de Costo, Reglas de Horas). */
import { Check } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Spinner } from '../../components/Spinner'

/** White card on the lavender panel. */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-4xl rounded-xl bg-white p-4 sm:p-6 ${className}`}>{children}</div>
}

/** Underlined section title ("Rubros del rol", "Configuración de Pagos"…). */
export function SectionTitle({ id, children, aside }: { id?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3 border-b border-icon/80 pb-1">
      <h2 id={id} className="text-base font-medium text-ink sm:text-lg">
        {children}
      </h2>
      {aside}
    </div>
  )
}

/** "Activo?" style switch with a grey helper line under the label. */
export function Switch({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
}) {
  const id = useId()
  return (
    <div className="flex min-w-0 items-start gap-3">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm text-ink">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="max-w-[12rem] text-xs leading-4 text-ink/55">
            {hint}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={hint ? `${id}-hint` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full border-2 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${checked ? 'border-ink bg-ink' : 'border-ink/50 bg-white'}`}
      >
        <span aria-hidden className={`absolute top-1/2 size-4 -translate-y-1/2 rounded-full transition-all ${checked ? 'left-[22px] bg-white' : 'left-0.5 bg-ink/50'}`} />
      </button>
    </div>
  )
}

/** Grey "filled" text field with its label inside (Material style, as in the design). */
export function FilledField({
  label,
  value,
  onChange,
  error,
  disabled,
  inputMode = 'decimal',
  placeholder,
  prefix,
  maxLength = 12,
  className = '',
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  disabled?: boolean
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
  placeholder?: string
  prefix?: string
  maxLength?: number
  className?: string
}) {
  const id = useId()
  return (
    <div className={`min-w-0 ${className}`}>
      <div className={`rounded-t-md border-b-2 bg-[#e6e1e8] px-3 pt-1.5 pb-1 focus-within:border-icon ${error ? 'border-red-600' : 'border-ink/50'} ${disabled ? 'opacity-60' : ''}`}>
        <label htmlFor={id} className="block text-[11px] leading-4 text-ink/70">
          {label}
        </label>
        <div className="flex items-baseline gap-0.5">
          {prefix && <span className="text-sm text-ink/80">{prefix}</span>}
          <input
            id={id}
            value={value}
            disabled={disabled}
            inputMode={inputMode}
            placeholder={placeholder}
            maxLength={maxLength}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
            className="w-full min-w-0 bg-transparent text-sm text-ink tabular-nums outline-none placeholder:text-ink/35"
          />
        </div>
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-[11px] leading-4 text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

/** Violet pill "✓ Guardar" button. */
export function SaveButton({ busy, disabled, onClick, type = 'button', label }: { busy?: boolean; disabled?: boolean; onClick?: () => void; type?: 'button' | 'submit'; label?: string }) {
  const { t } = useTranslation()
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-plum px-4 text-sm font-medium text-white shadow-xs transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {busy ? <Spinner className="size-4" /> : <Check aria-hidden className="size-4" />}
      {label ?? t('common.save')}
    </button>
  )
}

/** Square "⊞ Agregar …" action from the design. */
export function AddButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-2.5 rounded-lg px-1 py-1 text-[15px] text-ink transition hover:text-icon disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span aria-hidden className="grid size-6 place-items-center rounded-[5px] border-2 border-current text-lg leading-none font-semibold">
        +
      </span>
      {label}
    </button>
  )
}
