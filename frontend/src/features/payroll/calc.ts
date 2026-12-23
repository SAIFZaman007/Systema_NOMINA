/**
 * Payroll formulas used by the mock service. They follow the client's template PLANTILLA ROLES.xlsx,
 * sheet "ROL DE PAGOS X SITIOS" (Excel column in brackets), and mirror backend/app/services/payroll_calc.py:
 *   sueldo              [K] = salary × days_worked / 30
 *   suplementarias      [M] = salary × hours × overtime_50_factor / monthly_hours    (240, ×1.5 by default)
 *   extraordinarias     [O] = salary × hours × overtime_100_factor / monthly_hours   (×2 by default)
 *   ingresos aportables [T] = K + M + O + comisiones [P] + bono eficiencia [R]
 *   fondos de reserva   [V] = T × 8.3 % when [U] is set
 *   total ingresos      [W] = T + V + otros ingresos no aportables [S]
 *   IESS personal       [Y] = T × iess_personal_rate [X] %
 *   total egresos      [AN] = Y + every deduction [Z..AM]
 *   líquido a recibir  [AO] = W − AN
 *   atrasos            [AK] = late_minutes × late_charge.amount_per_minute while late_charge is active
 * [S] is added to W but not to T, so it pays no IESS and no reserve fund (client, Dec 22 2026; this overrides
 * the template, which leaves it out of W). Bono alimentación [Q] is shown but, as in the template, not added
 * to T or W. Open points (8.3 % vs 8.33 %, night surcharge, employer provisions) are listed in the README.
 */
import { fromIso } from '../../lib/dates'
import { hhmmToMinutes } from '../../lib/time'
import type { Person } from '../catalog/types'
import type { ScheduleChange } from '../changes/types'
import type { HourRules, PayrollSettings } from '../settings/types'
import { AMOUNT_INPUTS, DEDUCTION_INPUTS, round2, TOTAL_KEYS, type AmountInput, type PayrollAdjustment, type PayrollEntryEdit, type PayrollResult, type PayrollRow } from './types'

/** Template value (cell V9: T × 0.083). Pending client confirmation; the legal rate is 8.33 %. */
export const RESERVE_FUND_RATE = 8.3

const lastTime = (assigned: string) => assigned.match(/(\d{2}:\d{2})\s*$/)?.[1] ?? null

/** Minutes worked after the end of the assigned schedule, from the (adjusted) exit mark. */
export function overtimeMinutes(change: ScheduleChange): number {
  const end = lastTime(change.assigned)
  const exit = change.adjustment?.exit_time ?? change.bio_exit_time
  const exitDate = change.adjustment?.exit_date ?? change.bio_exit_date
  if (!end || !exit) return 0
  const nextDay = exitDate && exitDate > change.date ? 24 * 60 : 0
  return Math.max(0, hhmmToMinutes(exit) + nextDay - hhmmToMinutes(end))
}

/** Atrasos [AK]: minutes late × amount per minute, half-up to cents; 0 while the rule is off. */
export function lateDeduction(minutes: number, rule: HourRules['late_charge']): number {
  if (!rule.active || !(minutes > 0) || !(rule.amount_per_minute > 0)) return 0
  return round2(minutes * rule.amount_per_minute)
}

export function computeRow(
  person: Person,
  costCenter: { name: string; iess_code: string } | undefined,
  countedChanges: ScheduleChange[],
  settings: PayrollSettings,
  adjustment: PayrollAdjustment | undefined,
  late: { minutes: number; rule: HourRules['late_charge'] } = { minutes: 0, rule: { active: false, amount_per_minute: 0 } },
): PayrollRow {
  const absences = countedChanges.filter((c) => c.type === 'absence').length
  const days = Math.max(0, 30 - absences)
  let ot50 = 0
  let ot100 = 0
  for (const c of countedChanges.filter((x) => x.type === 'overtime')) {
    const minutes = overtimeMinutes(c)
    const weekday = fromIso(c.date).getDay()
    if (weekday === 0 || weekday === 6) ot100 += minutes
    else ot50 += minutes
  }
  const ot50Hours = round2(ot50 / 60)
  const ot100Hours = round2(ot100 / 60)
  const amounts = Object.fromEntries(AMOUNT_INPUTS.map((k) => [k, round2(adjustment?.[k] ?? 0)])) as Record<AmountInput, number>
  // Calculated by the system, whatever an older template upload stored for it.
  amounts.late_deduction = lateDeduction(late.minutes, late.rule)
  const salary = person.salary
  const earned = round2((salary * days) / 30)
  const ot50Amount = round2((salary * ot50Hours * settings.overtime_50_factor) / settings.monthly_hours)
  const ot100Amount = round2((salary * ot100Hours * settings.overtime_100_factor) / settings.monthly_hours)
  const base = {
    employee_id: person.id,
    full_name: `${person.first_name} ${person.last_name}`,
    cedula: person.cedula,
    email: person.email,
    hire_date: person.hire_date,
    cost_center: costCenter?.name ?? '—',
    iess_cost_center: costCenter?.iess_code ?? '—',
    department: person.department,
    salary,
    days_worked: days,
    total_hours: round2(days * (settings.monthly_hours / 30) + (ot50 + ot100) / 60),
    overtime_50_hours: ot50Hours,
    overtime_100_hours: ot100Hours,
    night_hours: 0,
    late_minutes: Math.max(0, Math.round(late.minutes)),
    earned_salary: earned,
    overtime_50_amount: ot50Amount,
    overtime_100_amount: ot100Amount,
    ...amounts,
    pays_reserve_fund: adjustment?.pays_reserve_fund ?? false,
    iess_personal_rate: settings.iess_personal_rate,
  }
  return { ...base, ...derivedTotals(base) }
}

type TotalsInput = Pick<PayrollRow, 'earned_salary' | 'overtime_50_amount' | 'overtime_100_amount' | 'pays_reserve_fund' | 'iess_personal_rate' | AmountInput>
type DerivedTotals = Pick<PayrollRow, 'iess_taxable_income' | 'reserve_fund' | 'total_income' | 'iess_personal' | 'total_deductions' | 'net_pay'>

/** [T], [V], [W], [Y], [AN], [AO] from the row's amounts. Same order and rounding as payroll_calc.calculate. */
export function derivedTotals(row: TotalsInput): DerivedTotals {
  const taxable = round2(row.earned_salary + row.overtime_50_amount + row.overtime_100_amount + row.commissions + row.efficiency_bonus)
  const reserve = row.pays_reserve_fund ? round2((taxable * RESERVE_FUND_RATE) / 100) : 0
  const totalIncome = round2(taxable + reserve + row.other_income)
  const iess = round2((taxable * row.iess_personal_rate) / 100)
  const totalDeductions = round2(DEDUCTION_INPUTS.reduce((sum, k) => sum + row[k], iess))
  return {
    iess_taxable_income: taxable,
    reserve_fund: reserve,
    total_income: totalIncome,
    iess_personal: iess,
    total_deductions: totalDeductions,
    net_pay: round2(totalIncome - totalDeductions),
  }
}

/**
 * The row after an inline edit, with T, V, W, Y, AN and AO recalculated. Used for the live preview while
 * typing and for the saved value, so both always match what the service returns.
 */
export function applyEdit(row: PayrollRow, edit: PayrollEntryEdit): PayrollRow {
  const next = { ...row }
  for (const [key, value] of Object.entries(edit) as [keyof PayrollEntryEdit, number | undefined][]) {
    if (value !== undefined) next[key] = round2(value)
  }
  return { ...next, ...derivedTotals(next) }
}

/** A whole result with one row edited: the row is recalculated and each total moves by the row's change. */
export function withEdit(result: PayrollResult, employeeId: string, edit: PayrollEntryEdit): PayrollResult {
  const before = result.rows.find((r) => r.employee_id === employeeId)
  if (!before) return result
  const after = applyEdit(before, edit)
  const totals = { ...result.totals }
  for (const key of TOTAL_KEYS) totals[key] = round2(totals[key] + after[key] - before[key])
  return { ...result, totals, rows: result.rows.map((r) => (r === before ? after : r)) }
}
