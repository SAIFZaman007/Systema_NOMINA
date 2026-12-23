import { formatDmy, weekDays } from '../../lib/dates'
import { normalize } from '../../lib/mock'
import { fullName, type Person } from '../catalog/types'
import type { Shift } from '../shifts/api'
import type { CellChange, ScheduleWeek } from './types'

/** Day-off value in the CSV template, same word as the grid ("LIBRE"). */
export const DAY_OFF_TOKEN = 'LIBRE'
/** Accepted on import too: files downloaded before the label changed from "Descanso" to "LIBRE". */
const DAY_OFF_TOKENS = new Set([DAY_OFF_TOKEN, 'DESCANSO'].map(normalize))

/** Template = current week: one row per worker, one column per day, value = shift name or LIBRE. */
export function scheduleToCsvRows(week: ScheduleWeek, people: Map<string, Person>, shifts: Map<string, Shift>, dayNames: string[]) {
  const days = weekDays(week.week_start)
  const header = ['cedula', 'trabajador', ...days.map((d, i) => `${dayNames[i]} ${formatDmy(d)}`)]
  const rows = week.employee_ids.map((id) => {
    const person = people.get(id)
    return [
      person?.cedula ?? '',
      person ? fullName(person) : '',
      ...days.map((d) => {
        const cell = week.cells[id]?.[d]
        if (!cell) return ''
        return cell.day_off ? DAY_OFF_TOKEN : (shifts.get(cell.shift_id ?? '')?.name ?? '')
      }),
    ]
  })
  return { header, rows }
}

/** Parses an uploaded template into cell changes. Unknown workers or shifts are reported, not guessed. */
export function csvToChanges(table: string[][], week: ScheduleWeek, people: Person[], shifts: Shift[]) {
  const days = weekDays(week.week_start)
  const byCedula = new Map(people.map((p) => [p.cedula, p]))
  const byName = new Map(shifts.map((s) => [normalize(s.name), s]))
  const changes: CellChange[] = []
  const errors: string[] = []
  const [header, ...rows] = table
  if (!header || normalize(header[0] ?? '') !== 'cedula') return { changes, errors: ['header'] as string[], headerError: true }

  rows.forEach((row, index) => {
    const line = index + 2
    const person = byCedula.get((row[0] ?? '').trim())
    if (!person || !week.employee_ids.includes(person.id)) {
      errors.push(`${line}: ${row[0] ?? ''}`)
      return
    }
    days.forEach((date, i) => {
      const raw = (row[i + 2] ?? '').trim()
      if (!raw) return changes.push({ employee_id: person.id, date, value: null })
      if (DAY_OFF_TOKENS.has(normalize(raw))) return changes.push({ employee_id: person.id, date, value: { shift_id: null, day_off: true } })
      const shift = byName.get(normalize(raw))
      if (!shift) errors.push(`${line}: ${raw}`)
      else changes.push({ employee_id: person.id, date, value: { shift_id: shift.id, day_off: false } })
    })
  })
  return { changes, errors, headerError: false }
}
