/** Pure schedule rules shared by the mock service, optimistic updates and the conflict checker. */
import { hhmmToMinutes, toHHMM } from '../../lib/time'
import type { Shift } from '../shifts/api'
import type { HourRules } from '../settings/types'
import { isEmpty, type CellChange, type ScheduleWeek } from './types'

export function applyChanges(week: ScheduleWeek, changes: CellChange[]): ScheduleWeek {
  const cells = structuredClone(week.cells)
  for (const { employee_id, date, value } of changes) {
    const row = (cells[employee_id] ??= {})
    if (isEmpty(value)) delete row[date]
    else row[date] = { shift_id: value!.day_off ? null : value!.shift_id, day_off: value!.day_off }
  }
  // Editing a published week sends it back to draft so it has to be published again.
  return { ...week, cells, status: week.status === 'published' ? 'draft' : week.status, published_at: week.status === 'published' ? null : week.published_at }
}

export interface Segment {
  start: number
  end: number
}

export function shiftSegments(shift: Shift): Segment[] {
  const segments = [{ start: hhmmToMinutes(toHHMM(shift.entry_time)), end: hhmmToMinutes(toHHMM(shift.exit_time)) }]
  if (shift.entry_time_2 && shift.exit_time_2)
    segments.push({ start: hhmmToMinutes(toHHMM(shift.entry_time_2)), end: hhmmToMinutes(toHHMM(shift.exit_time_2)) })
  return segments
}

/** Worked minutes of a shift = sum of its segments (the break is the gap between them). */
export const shiftMinutes = (shift: Shift) => shiftSegments(shift).reduce((sum, s) => sum + Math.max(0, s.end - s.start), 0)

/** "08:00 - 12:00 / 16:00 - 20:00", as drawn in the Figma cells. */
export function shiftLabel(shift: Shift) {
  const first = `${toHHMM(shift.entry_time)} - ${toHHMM(shift.exit_time)}`
  return shift.entry_time_2 && shift.exit_time_2 ? `${first} / ${toHHMM(shift.entry_time_2)} - ${toHHMM(shift.exit_time_2)}` : first
}

export type CellIssue = 'daily' | 'rest'

export interface RowAnalysis {
  minutes: number
  overWeekly: boolean
  issues: Record<string, CellIssue[]>
}

/** Flags days over the daily limit, too little rest between consecutive days, and weekly overload. */
export function analyzeRow(
  days: string[],
  row: Record<string, { shift_id: string | null; day_off: boolean }> | undefined,
  shifts: Map<string, Shift>,
  rules: HourRules['schedule_limits'],
): RowAnalysis {
  const result: RowAnalysis = { minutes: 0, overWeekly: false, issues: {} }
  let previousEnd: number | null = null
  days.forEach((date) => {
    const cell = row?.[date]
    const shift = cell?.shift_id ? shifts.get(cell.shift_id) : undefined
    if (!shift || cell?.day_off) {
      previousEnd = null
      return
    }
    const segments = shiftSegments(shift)
    const minutes = shiftMinutes(shift)
    result.minutes += minutes
    const issues: CellIssue[] = []
    if (minutes > rules.max_daily_hours * 60) issues.push('daily')
    const start = segments[0]!.start
    if (previousEnd !== null && 24 * 60 - previousEnd + start < rules.min_rest_hours * 60) issues.push('rest')
    if (issues.length) result.issues[date] = issues
    previousEnd = segments.at(-1)!.end
  })
  result.overWeekly = result.minutes > rules.max_weekly_hours * 60
  return result
}

export const formatHours = (minutes: number) => {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h} h ${m} min` : `${h} h`
}
