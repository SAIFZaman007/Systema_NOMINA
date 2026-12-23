/** Calendar helpers. All dates are plain ISO strings (YYYY-MM-DD) in local time: no timezone drift. */

export const pad = (n: number) => String(n).padStart(2, '0')

export const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function fromIso(iso: string): Date {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const addDays = (iso: string, days: number) => {
  const d = fromIso(iso)
  d.setDate(d.getDate() + days)
  return toIso(d)
}

/** "2026-01-05" -> "05-01-2026" (format used in the Figma headers). */
export const formatDmy = (iso: string) => iso.split('-').reverse().join('-')

/** Monday of the week that contains `iso`. */
export function mondayOf(iso: string) {
  const d = fromIso(iso)
  const offset = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - offset)
  return toIso(d)
}

/**
 * Weeks (Mondays) that touch a month. The first one may start in the previous month.
 */
export function weeksOfMonth(year: number, month: number): string[] {
  const last = toIso(new Date(year, month, 0))
  const weeks: string[] = []
  for (let monday = mondayOf(toIso(new Date(year, month - 1, 1))); monday <= last; monday = addDays(monday, 7)) {
    weeks.push(monday)
  }
  return weeks
}

/** Monday `weeks` weeks after (or before, when negative) the week of `iso`. */
export const shiftWeek = (iso: string, weeks: number) => addDays(mondayOf(iso), weeks * 7)

export const weekDays = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i))

export const daysInMonth = (year: number, month: number) => new Date(year, month, 0).getDate()

export const todayIso = () => toIso(new Date())

export const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const

/** "Enero 2026" style label in the active UI language. */
export function monthLabel(year: number, month: number, locale: string) {
  const name = new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(year, month - 1, 1))
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`
}

/** Month options ("YYYY-MM") for the year before, the current one and the next one. */
export function monthOptions(aroundYear: number, locale: string) {
  return [aroundYear - 1, aroundYear, aroundYear + 1].flatMap((y) =>
    MONTHS.map((m) => ({ value: `${y}-${pad(m)}`, label: monthLabel(y, m, locale) })),
  )
}
