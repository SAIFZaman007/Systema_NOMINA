export interface PayrollAdjustment {
  other_income: number
  other_deductions: number
}

export interface PayrollRow {
  employee_id: string
  full_name: string
  cedula: string
  email: string | null
  hire_date: string
  cost_center: string
  iess_cost_center: string
  department: string
  salary: number
  days_worked: number
  total_hours: number
  overtime_50_hours: number
  overtime_100_hours: number
  earned_salary: number
  overtime_50_amount: number
  overtime_100_amount: number
  other_income: number
  gross_income: number
  iess_personal: number
  other_deductions: number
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

export interface PayrollResult {
  period: PayrollPeriod
  rows: PayrollRow[]
  totals: Pick<PayrollRow, 'earned_salary' | 'overtime_50_amount' | 'overtime_100_amount' | 'other_income' | 'gross_income' | 'iess_personal' | 'other_deductions' | 'net_pay'>
}

export const round2 = (n: number) => Math.round(n * 100) / 100
