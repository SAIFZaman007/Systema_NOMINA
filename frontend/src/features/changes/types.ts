export const CHANGE_TYPES = ['absence', 'late', 'early_exit', 'overtime', 'missing_mark'] as const
export type ChangeType = (typeof CHANGE_TYPES)[number]

export const WORKDAYS = ['day', 'night', 'mixed'] as const
export type Workday = (typeof WORKDAYS)[number]

export const CHANGE_STATUSES = ['pending', 'approved', 'rejected'] as const
export type ChangeStatus = (typeof CHANGE_STATUSES)[number]

export interface Attachment {
  name: string
  size: number
  uploaded_at: string
}

/** Manual correction of the biometric marks ("Editar Horas"), kept for audit. */
export interface HoursAdjustment {
  entry_time: string | null
  exit_date: string | null
  exit_time: string | null
  note: string
  adjusted_at: string
  adjusted_by: string
}

/** A "novedad": a difference between the assigned schedule and the biometric marks. */
export interface ScheduleChange {
  id: string
  location_id: string
  employee_id: string
  date: string
  workday: Workday
  bio_entry_time: string | null
  bio_exit_date: string | null
  bio_exit_time: string | null
  assigned: string
  type: ChangeType
  reason: string
  attachment: Attachment | null
  status: ChangeStatus
  adjustment: HoursAdjustment | null
  decided_at: string | null
}

export interface ChangeFilters {
  location_id: string
  month: string
  week?: string
  day?: string
  employee_id?: string
  type?: ChangeType
}

export interface Period {
  location_id: string
  month: string
  closed_at: string | null
}

export type AdjustInput = Omit<HoursAdjustment, 'adjusted_at' | 'adjusted_by'>
