import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { formatMoney } from '../../lib/format'
import { editableText, MAX_EDIT_AMOUNT, parseAmount, type AmountError } from './amount'

interface Props {
  value: number
  /** Accessible name, e.g. "Comisiones, Ana Pérez". */
  label: string
  /** Grid position used for Enter / Shift+Enter navigation within the table: `${row}:${column}`. */
  row: number
  column: string
  disabled?: boolean
  /** Live value while typing (null when the text is invalid or editing ended), for the recalculated preview. */
  onPreview: (value: number | null) => void
  /** Called with a valid value that differs from `value`. */
  onCommit: (value: number) => void
  /** Called when the cell loses focus with an invalid value, which is then discarded. */
  onDiscard: (message: string) => void
}

/**
 * One green cell of the Rol table. Shows the formatted amount; on focus it becomes a plain number to type
 * ("12,50" or "12.50"). Enter saves and moves down (Shift+Enter up), Tab saves and moves right, Esc restores
 * the saved value. Leaving the cell saves it. Invalid text is flagged at once and never saved.
 */
export function EditableAmountCell({ value, label, row, column, disabled, onPreview, onCommit, onDiscard }: Props) {
  const { t, i18n } = useTranslation()
  const errorId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState<string | null>(null) // null = not editing
  const [error, setError] = useState<AmountError | null>(null)
  const editing = text !== null
  // Select the number as soon as it replaces the formatted amount, before the next key press.
  useLayoutEffect(() => {
    if (editing && document.activeElement === input.current) input.current?.select()
  }, [editing])
  const message = (e: AmountError) => t(`payroll.edit.errors.${e}`, { max: formatMoney(MAX_EDIT_AMOUNT, i18n.language) })

  const reset = () => {
    setText(editableText(value, i18n.language))
    setError(null)
    onPreview(null)
  }

  const move = (step: 1 | -1) => {
    const table = input.current?.closest('table')
    const next = table?.querySelector<HTMLInputElement>(`input[data-edit-cell="${row + step}:${column}"]`)
    if (next) next.focus()
    else input.current?.blur()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      // Saving happens on blur, so moving the focus saves exactly once.
      const parsed = parseAmount(text ?? '')
      if (parsed.ok) move(e.shiftKey ? -1 : 1)
      else setError(parsed.error)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      reset()
      input.current?.select()
    }
  }

  return (
    <>
      <input
        ref={input}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="next"
        spellCheck={false}
        data-edit-cell={`${row}:${column}`}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        readOnly={disabled}
        value={text ?? formatMoney(value, i18n.language)}
        onFocus={() => {
          setText(editableText(value, i18n.language))
          setError(null)
        }}
        onChange={(e) => {
          const next = e.target.value
          setText(next)
          const parsed = parseAmount(next)
          setError(parsed.ok ? null : parsed.error)
          onPreview(parsed.ok ? parsed.value : null)
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          if (text !== null) {
            const parsed = parseAmount(text)
            onPreview(null)
            if (!parsed.ok) onDiscard(message(parsed.error))
            else if (parsed.value !== value) onCommit(parsed.value)
          }
          setText(null)
          setError(null)
        }}
        className={`block h-9 w-full min-w-[88px] scroll-ml-64 rounded-md border bg-transparent px-2 text-right text-base tabular-nums outline-none sm:text-sm ${
          error ? 'border-red-600 bg-white ring-2 ring-red-600/30' : 'border-transparent hover:border-editable-line focus:border-status-green focus:bg-white focus:ring-2 focus:ring-status-green/30'
        } read-only:cursor-default read-only:hover:border-transparent`}
      />
      {error && (
        <p id={errorId} role="alert" className="absolute top-full right-1 z-20 mt-0.5 w-max max-w-[220px] rounded-md bg-red-700 px-2 py-1 text-left text-xs leading-4 font-medium whitespace-normal text-white shadow-md">
          {message(error)}
        </p>
      )}
    </>
  )
}
