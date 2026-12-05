import { ChevronDown, Search } from 'lucide-react'
import { useId, type ReactNode } from 'react'

export interface Option<V extends string = string> {
  value: V
  label: string
  disabled?: boolean
}

interface SelectProps<V extends string> extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value' | 'size'> {
  label: string
  value: V | ''
  options: Option<V>[]
  onChange: (value: V) => void
  placeholder?: string
  /** "stacked" = small caps label above (filter bars), "plain" = regular label above, "hidden" = screen readers only. */
  labelMode?: 'stacked' | 'plain' | 'hidden'
  size?: 'sm' | 'md'
  labelClassName?: string
}

/** Native select styled like the Figma "Value ⌄" dropdowns. Native = accessible and keyboard friendly. */
export function Select<V extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
  labelMode = 'stacked',
  size = 'md',
  className = '',
  labelClassName = '',
  ...rest
}: SelectProps<V>) {
  const id = useId()
  return (
    <div className={`flex min-w-0 flex-col ${className}`}>
      <label
        htmlFor={id}
        className={
          labelMode === 'hidden'
            ? 'sr-only'
            : labelMode === 'plain'
              ? `mb-1 text-sm text-ink-soft ${labelClassName}`
              : `mb-1 text-[11px] font-medium tracking-wide text-ink-soft uppercase ${labelClassName}`
        }
      >
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value as V)}
          className={`w-full appearance-none truncate rounded-lg border border-line bg-white pr-8 pl-3 text-sm text-ink-soft shadow-xs transition-colors hover:border-[#bdbdbd] focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${size === 'sm' ? 'h-8' : 'h-9'}`}
          {...rest}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-ink/70" />
      </div>
    </div>
  )
}

export function SearchInput({
  label,
  value,
  onChange,
  className = '',
  ...rest
}: { label: string; value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  return (
    <div className={`relative ${className}`}>
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={80}
        className="h-10 w-full rounded-full border border-line bg-white pr-10 pl-4 text-sm text-ink-soft shadow-xs placeholder:text-ink/40 focus:border-accent focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        {...rest}
      />
      <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-ink/70" />
    </div>
  )
}

/** Label + control + error message for dialog forms. */
export function FormField({
  label,
  htmlFor,
  error,
  hint,
  children,
  className = '',
}: {
  label: string
  htmlFor: string
  error?: string
  hint?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-ink/70">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-ink/50">{hint}</p>
      )}
    </div>
  )
}

/** Left-aligned text input used inside forms (the M1 `field` utility centres text for time grids). */
export const inputClass = 'field text-left'

export function Checkbox({
  label,
  hideLabel = false,
  className = '',
  ...rest
}: { label: string; hideLabel?: boolean } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const input = (
    <input
      type="checkbox"
      aria-label={hideLabel ? label : undefined}
      className="size-[18px] shrink-0 cursor-pointer rounded-sm accent-icon disabled:cursor-not-allowed"
      {...rest}
    />
  )
  if (hideLabel) return <span className={`inline-flex ${className}`}>{input}</span>
  return (
    <label className={`inline-flex cursor-pointer items-center gap-2 text-sm ${className}`}>
      {input}
      {label}
    </label>
  )
}
