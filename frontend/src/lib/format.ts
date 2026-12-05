const money = new Map<string, Intl.NumberFormat>()

/** US dollars (Ecuador's currency) in the UI language: "$ 1.234,56" (es) / "$1,234.56" (en). */
export function formatMoney(value: number, locale: string) {
  let fmt = money.get(locale)
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale === 'es' ? 'es-EC' : 'en-US', { style: 'currency', currency: 'USD' })
    money.set(locale, fmt)
  }
  return fmt.format(value)
}

export function formatNumber(value: number, locale: string, digits = 2) {
  return new Intl.NumberFormat(locale === 'es' ? 'es-EC' : 'en-US', { maximumFractionDigits: digits }).format(value)
}

/** Plain machine-readable amount for CSV files: "1234.56". */
export const csvAmount = (value: number) => value.toFixed(2)
