export type WeekStatus = 'draft' | 'published' | 'approved'

/** One day of one worker. `shift_id` points to a shift of the Turnos module. */
export interface Assignment {
  shift_id: string | null
  day_off: boolean
}

/** Weekly schedule of one location (Monday-based). */
export interface ScheduleWeek {
  location_id: string
  week_start: string
  status: WeekStatus
  /** Row order of the grid. */
  employee_ids: string[]
  /** cells[employeeId][isoDate] */
  cells: Record<string, Record<string, Assignment>>
  updated_at: string
  published_at: string | null
  approved_at: string | null
}

/** Change to one cell; `value: null` clears it. */
export interface CellChange {
  employee_id: string
  date: string
  value: Assignment | null
}

export interface WeekRef {
  location_id: string
  week_start: string
}

export const isEmpty = (a: Assignment | null | undefined) => !a || (!a.shift_id && !a.day_off)
