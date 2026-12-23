/**
 * Modules listed in the Figma "Permisos de Usuarios" matrix, in the same order.
 * Liquidaciones was removed: the client confirmed it is not required (Dec 6, 2026).
 */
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
] as const
export type PermissionModule = (typeof PERMISSION_MODULES)[number]

export const PERMISSION_ACTIONS = ['view', 'create', 'edit', 'approve'] as const
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number]

/**
 * Cells drawn with a dash in the Figma matrix: the action does not exist for that module.
 * Contratos has Aprueba in the client's Dec 2026 frames.
 */
export const NOT_APPLICABLE: Partial<Record<PermissionModule, PermissionAction[]>> = {
  users: ['approve'],
  reports: ['create', 'edit', 'approve'],
  contracts: ['edit'],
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

/** "Descuento Descanso 1/2": a worked day between from_hours and to_hours (open-ended when null) loses discount_hours of break. */
export interface BreakDiscountRule {
  active: boolean
  from_hours: number
  to_hours: number | null
  discount_hours: number
}

/** Weekly band for overtime ("Horas Suplementarias" ×1.5, "Horas Extraordinarias" ×2). to_hours null = no upper limit. */
export interface WeeklyBandRule {
  active: boolean
  from_hours: number
  to_hours: number | null
}

/**
 * "Reglas de Horas" (redesign, Dec 16 2026). Each rule is saved on its own (one Guardar per row).
 * max_daily_hours / max_weekly_hours / min_rest_hours are the Milestone 2 limits that Asignar Horarios
 * still uses for its alerts; the redesign does not show them, so they live in a separate block.
 */
export interface HourRules {
  /** "¿Cobrar Atrasos?": the Rol "Atrasos" deduction = late minutes × amount_per_minute (USD). */
  late_charge: { active: boolean; amount_per_minute: number }
  break_discount_1: BreakDiscountRule
  break_discount_2: BreakDiscountRule
  /** "Horas Nocturnas": daily window paid with the night surcharge (×1.25). */
  night: { active: boolean; start: string; end: string }
  supplementary: WeeklyBandRule
  extraordinary: WeeklyBandRule
  schedule_limits: { max_daily_hours: number; max_weekly_hours: number; min_rest_hours: number }
}
export type HourRuleKey = keyof HourRules

/** Night surcharge shown in the redesign ("Indica si se paga horas x1.25"). */
export const NIGHT_SURCHARGE_FACTOR = 1.25

/** "Rubros del rol": an income or deduction line of the Rol de pagos. */
export interface PayrollItem {
  id: string
  name: string
  kind: 'income' | 'deduction'
  /** "¿Aportable?": counts in the IESS taxable income. */
  contributes_iess: boolean
  is_active: boolean
  /**
   * The Rol column this rubro is (PayrollRow key). Null for a rubro added in Configuración: it is kept
   * in the catalogue, but the Rol has no column for it until the client defines how it is calculated.
   */
  payroll_field: string | null
  /** "Configuración de Asientos Contables": account code the rubro is posted to. */
  account_code: string | null
}
export type PayrollItemInput = Pick<PayrollItem, 'name' | 'kind' | 'contributes_iess' | 'is_active'>

export interface AccountingAccount {
  code: string
  name: string
}

export const ACCOUNT_TYPES = ['checking', 'savings'] as const
export type AccountType = (typeof ACCOUNT_TYPES)[number]

/** Banks offered in "Configuración de Pagos" (Ecuador). */
export const BANKS = [
  'Produbanco',
  'Banco Pichincha',
  'Banco Guayaquil',
  'Banco del Pacífico',
  'Banco Internacional',
  'Banco Bolivariano',
  'Banco del Austro',
  'Banco de Loja',
  'Banco de Machala',
  'Banco General Rumiñahui',
] as const
export type Bank = (typeof BANKS)[number]

/** "Configuración de Pagos": the company account each bank's payment file is debited from. */
export interface PaymentAccount {
  bank: Bank
  account_number: string
  account_type: AccountType
}

/** Variables of the "Plantilla Correo de Roles", written as [NOMBRE] in the body. */
export const EMAIL_VARIABLES = ['NOMBRE', 'MES_ROL'] as const
export type EmailVariable = (typeof EMAIL_VARIABLES)[number]

export interface PayrollEmailTemplate {
  body: string
}

export type CostCenterInput = { code: string; name: string; iess_code: string; is_active: boolean }

export type LocationInput = { name: string; cost_center_id: string | null }
