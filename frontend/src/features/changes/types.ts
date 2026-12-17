export const CHANGE_TYPES = ['absence', 'late', 'early_exit', 'overtime', 'missing_mark'] as const
export type ChangeType = (typeof CHANGE_TYPES)[number]

export const WORKDAYS = ['day', 'night', 'mixed'] as const
export type Workday = (typeof WORKDAYS)[number]

/**
 * Approval status of a novedad. The five colours come from the client (Dec 6, 2026), in the client's
 * order; red comes from the Novedades redesign (Dec 16, 2026), where it is the only "NO" pill. The module
 * only stores the status: no payroll rule is attached to any colour yet; the client will define those
 * rules later (see COUNTED_STATUSES in payroll/service.ts).
 */
export const CHANGE_STATUSES = ['green', 'purple', 'grey', 'yellow', 'blue', 'red'] as const
export type ChangeStatus = (typeof CHANGE_STATUSES)[number]

/** Status given to new and imported novedades. */
export const DEFAULT_CHANGE_STATUS: ChangeStatus = 'grey'

export const isChangeStatus = (value: unknown): value is ChangeStatus => CHANGE_STATUSES.includes(value as ChangeStatus)

/**
 * The "¿Aprobado?" answer each status shows in the redesign: grey is the empty box (not reviewed yet),
 * red is NO, and the four other colours are SI.
 */
export type ApprovalAnswer = 'pending' | 'yes' | 'no'
export const approvalOf = (status: ChangeStatus): ApprovalAnswer => (status === 'grey' ? 'pending' : status === 'red' ? 'no' : 'yes')

export interface Attachment {
  name: string
  size: number
  uploaded_at: string
}

/** Manual correction of the biometric marks ("Editar Horas"), kept for audit. */
export interface HoursAdjustment {
  /** "Nueva Fecha Entrada". Null in adjustments saved before the redesign: read it as the novedad's date. */
  entry_date: string | null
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
  /** When the status was last set by a user; null while it still has the default status from creation. */
  decided_at: string | null
}

export interface ChangeFilters {
  location_id: string
  month: string
  week?: string
  day?: string
  employee_id?: string
  type?: ChangeType
  status?: ChangeStatus
}

export interface Period {
  location_id: string
  month: string
  closed_at: string | null
}

export type AdjustInput = Omit<HoursAdjustment, 'adjusted_at' | 'adjusted_by'>
