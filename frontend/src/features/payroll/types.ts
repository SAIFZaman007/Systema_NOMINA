/**
 * Rol de pagos row. Fields follow the client's Miro "Payroll" table and the template
 * PLANTILLA ROLES.xlsx › "ROL DE PAGOS X SITIOS" (Excel column in brackets). The backend model is
 * backend/app/models/payroll.py; keep both in sync.
 */

/** Income amounts typed by HR / uploaded with the template [P–S]. */
export const INCOME_INPUTS = ['commissions', 'food_bonus', 'efficiency_bonus', 'other_income'] as const
/** Deduction amounts typed by HR / uploaded with the template [Z–AM]. */
export const DEDUCTION_INPUTS = [
  'iess_unsecured_loan',
  'iess_mortgage_loan',
  'sickness_subsidy',
  'company_loan',
  'income_tax',
  'salary_advance',
  'inventory_deduction',
  'cash_deduction',
  'platform_deduction',
  'fines',
  'meals_deduction',
  'late_deduction',
  'employee_purchases',
  'other_deductions',
] as const
export const AMOUNT_INPUTS = [...INCOME_INPUTS, ...DEDUCTION_INPUTS] as const
export type AmountInput = (typeof AMOUNT_INPUTS)[number]

/**
 * Amounts HR edits inline in the Rol table: the cells the client painted green (FF00FF00) in row 9 of the
 * template [P, R, S, Z–AJ, AL, AM]. Bono alimentación [Q] stays read-only (template upload only) and atrasos
 * [AK] is calculated (see CALCULATED_INPUTS). Comisiones [P], préstamos IESS [Z, AA] and anticipo [AE] are
 * entered here or with "Cargar Plantilla" (client, Dec 16 2026). Mirrors EDITABLE_INPUTS in backend/app/models/payroll.py.
 */
export const EDITABLE_INPUTS = [
  'commissions',
  'efficiency_bonus',
  'other_income',
  'iess_unsecured_loan',
  'iess_mortgage_loan',
  'sickness_subsidy',
  'company_loan',
  'income_tax',
  'salary_advance',
  'inventory_deduction',
  'cash_deduction',
  'platform_deduction',
  'fines',
  'meals_deduction',
  'employee_purchases',
  'other_deductions',
] as const satisfies readonly AmountInput[]
export type EditableInput = (typeof EDITABLE_INPUTS)[number]

/** Amounts the system calculates: never taken from the uploaded template. */
export const CALCULATED_INPUTS = ['late_deduction'] as const satisfies readonly AmountInput[]
/** Body of the inline edit (PATCH …/entries/{employee_id}): only the fields that changed. */
export type PayrollEntryEdit = Partial<Record<EditableInput, number>>
export const isEditableInput = (key: string): key is EditableInput => (EDITABLE_INPUTS as readonly string[]).includes(key)

/** Per-employee values uploaded with the template. Missing amounts count as 0. */
export type PayrollAdjustment = Partial<Record<AmountInput, number>> & {
  /** [U] "FONDOS DE RESERVA?": the reserve fund is paid in this payroll. */
  pays_reserve_fund?: boolean
}

export interface PayrollRow extends Record<AmountInput, number> {
  employee_id: string
  full_name: string
  cedula: string
  email: string | null
  hire_date: string
  cost_center: string
  iess_cost_center: string
  department: string
  /** [H] monthly salary. */
  salary: number
  /** [I] */
  days_worked: number
  /** [J] */
  total_hours: number
  /** [L] horas suplementarias (×1.5). */
  overtime_50_hours: number
  /** [N] horas extraordinarias (×2). */
  overtime_100_hours: number
  /** Miro horas_noctu. Stored only: the night surcharge is not defined yet. */
  night_hours: number
  /**
   * Minutes late in the month, from the backend's biometric logic (client, Dec 16 2026: Atrasos are
   * calculated by the backend, not from Novedades). Atrasos [AK] = late_minutes × "Monto Cobro por minuto"
   * while "¿Cobrar Atrasos?" is active (Configuración › Reglas de Horas), 0 otherwise.
   */
  late_minutes: number
  /** [K] sueldo */
  earned_salary: number
  /** [M] */
  overtime_50_amount: number
  /** [O] */
  overtime_100_amount: number
  /** [T] ingresos aportables al IESS */
  iess_taxable_income: number
  /** [U] */
  pays_reserve_fund: boolean
  /** [V] */
  reserve_fund: number
  /** [W] */
  total_income: number
  /** [X] percent */
  iess_personal_rate: number
  /** [Y] */
  iess_personal: number
  /** [AN] */
  total_deductions: number
  /** [AO] líquido a recibir */
  net_pay: number
}

export interface PayrollPeriod {
  year: number
  month: number
  location_id: string
  approved_at: string | null
  approved_by: string | null
  synced_at: string | null
  sent_at: string | null
  payments_at: string | null
  entries_at: string | null
  adjustments: Record<string, PayrollAdjustment>
  /** Frozen rows, stored when the payroll is approved. */
  snapshot: PayrollRow[] | null
}

export interface PayrollRef {
  year: number
  month: number
  location_id: string
}

/** Columns summed in the totals row. */
export const TOTAL_KEYS = [
  'earned_salary',
  'overtime_50_amount',
  'overtime_100_amount',
  'commissions',
  'food_bonus',
  'efficiency_bonus',
  'other_income',
  'iess_taxable_income',
  'reserve_fund',
  'total_income',
  'iess_personal',
  ...DEDUCTION_INPUTS,
  'total_deductions',
  'net_pay',
] as const satisfies readonly (keyof PayrollRow)[]
export type TotalKey = (typeof TOTAL_KEYS)[number]

export interface PayrollResult {
  period: PayrollPeriod
  rows: PayrollRow[]
  totals: Record<TotalKey, number>
}

/** Round to cents, half up. toFixed(8) first so 57.504999999999995 (binary for 57.505) rounds to 57.51. */
export const round2 = (n: number) => (Math.sign(n) * Math.round(Number((Math.abs(n) * 100).toFixed(8)))) / 100 || 0
