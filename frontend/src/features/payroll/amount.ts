/**
 * Parsing of the amounts typed in the Rol table's editable cells.
 *
 * Accepts "12,5" and "12.5" (Spanish decimal comma or a dot), "1.234,56" / "1,234.56" (thousands
 * separators, when both appear the last one is the decimal mark), "$ 12,50" and spaces. An empty cell
 * means 0. Rejects negatives, more than two decimals and anything that is not a number. It never guesses:
 * "1.234" is read as 1.234 and rejected for having three decimals instead of becoming 1234.
 */

/** Same ceiling as the CSV template upload. */
export const MAX_EDIT_AMOUNT = 100_000

export type AmountError = 'invalid' | 'negative' | 'decimals' | 'max'
export type ParsedAmount = { ok: true; value: number } | { ok: false; error: AmountError }

export function parseAmount(input: string): ParsedAmount {
  let text = input.replace(/[\s\u00a0$]/g, '')
  if (text === '') return { ok: true, value: 0 }
  if (text.startsWith('-') || text.startsWith('−')) return { ok: false, error: 'negative' }
  if (text.startsWith('+')) text = text.slice(1)

  const lastComma = text.lastIndexOf(',')
  const lastDot = text.lastIndexOf('.')
  if (lastComma >= 0 && lastDot >= 0) {
    // Both marks: the last one is the decimal mark, the other one groups thousands.
    const [group, decimal] = lastComma > lastDot ? ['.', ','] : [',', '.']
    const [whole, fraction, ...rest] = text.split(decimal)
    if (rest.length || !isGrouped(whole!, group)) return { ok: false, error: 'invalid' }
    text = `${whole!.split(group).join('')}.${fraction}`
  } else if (lastComma >= 0) {
    if (text.indexOf(',') !== lastComma) return { ok: false, error: 'invalid' }
    text = text.replace(',', '.')
  } else if (lastDot >= 0 && text.indexOf('.') !== lastDot) {
    // "1.234.567": only valid as thousands groups.
    if (!isGrouped(text, '.')) return { ok: false, error: 'invalid' }
    text = text.split('.').join('')
  }

  const match = /^(\d*)(?:\.(\d*))?$/.exec(text)
  if (!match || (match[1] === '' && !match[2])) return { ok: false, error: 'invalid' }
  if ((match[2] ?? '').length > 2) return { ok: false, error: 'decimals' }
  const value = Number(text)
  if (!Number.isFinite(value)) return { ok: false, error: 'invalid' }
  if (value > MAX_EDIT_AMOUNT) return { ok: false, error: 'max' }
  return { ok: true, value }
}

/** "1.234.567" with "." → true; "12.34" → false. A value without the mark is fine. */
function isGrouped(whole: string, mark: string) {
  const parts = whole.split(mark)
  return parts.length === 1 || (/^\d{1,3}$/.test(parts[0]!) && parts.slice(1).every((p) => /^\d{3}$/.test(p)))
}

/** The value shown in the input while editing: no currency, no grouping, the UI language's decimal mark. */
export function editableText(value: number, locale: string) {
  if (!value) return ''
  const text = Number.isInteger(value) ? String(value) : value.toFixed(2)
  return locale === 'es' ? text.replace('.', ',') : text
}
