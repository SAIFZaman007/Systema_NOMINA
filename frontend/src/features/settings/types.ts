/** Modules listed in the Figma "Permisos de Usuarios" matrix, in the same order. */
export const PERMISSION_MODULES = [
  'schedules',
  'shifts',
  'payroll',
  'changes',
  'users',
  'bonuses',
  'reports',
  'contracts',
  'vacations',
  'settlements',
] as const
export type PermissionModule = (typeof PERMISSION_MODULES)[number]

export const PERMISSION_ACTIONS = ['view', 'create', 'edit', 'approve'] as const
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number]

/** Cells drawn with a dash in the Figma matrix: the action does not exist for that module. */
export const NOT_APPLICABLE: Partial<Record<PermissionModule, PermissionAction[]>> = {
  users: ['approve'],
  reports: ['create', 'edit', 'approve'],
  contracts: ['edit', 'approve'],
  vacations: ['create', 'edit'],
}

export const isApplicable = (module: PermissionModule, action: PermissionAction) =>
  !NOT_APPLICABLE[module]?.includes(action)

export type PermissionMatrix = Record<PermissionModule, Record<PermissionAction, boolean>>

export interface UserPermissions {
  user_id: string
  matrix: PermissionMatrix
  updated_at: string | null
}

export interface PayrollSettings {
  frequency: 'monthly' | 'biweekly'
  pay_day: number
  /** Hours in a full month, used to derive the hourly rate (salary / monthly_hours). */
  monthly_hours: number
  /** Employee IESS contribution, percent of taxable income. */
  iess_personal_rate: number
  overtime_50_factor: number
  overtime_100_factor: number
}

export interface HourRules {
  max_daily_hours: number
  max_weekly_hours: number
  /** Minimum rest between the end of one day's shift and the start of the next. */
  min_rest_hours: number
  night_start: string
  night_end: string
}

export type CostCenterInput = { code: string; name: string; iess_code: string; is_active: boolean }
