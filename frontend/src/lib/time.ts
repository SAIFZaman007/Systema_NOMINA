/** "08:00:00" -> "08:00" */
export const toHHMM = (value: string | null | undefined) => (value ? value.slice(0, 5) : '')

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/

/** Normalises user input ("8", "800", "8:0", "0800") to "HH:MM"; returns null when invalid. */
export function normalizeTime(input: string): string | null {
  const value = input.trim()
  if (!value) return ''
  let hh: string
  let mm: string
  if (value.includes(':')) {
    ;[hh = '', mm = ''] = value.split(':')
  } else if (/^\d{1,4}$/.test(value)) {
    hh = value.length <= 2 ? value : value.slice(0, value.length - 2)
    mm = value.length <= 2 ? '0' : value.slice(-2)
  } else return null
  const candidate = `${hh.padStart(2, '0')}:${mm.padStart(2, '0')}`
  return HHMM.test(candidate) ? candidate : null
}

export const minutesToHHMM = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

export function hhmmToMinutes(value: string): number {
  const [h = '0', m = '0'] = value.split(':')
  return Number(h) * 60 + Number(m)
}
