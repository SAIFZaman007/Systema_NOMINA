/**
 * Payroll formulas used by the mock service (Ecuador). The real computation moves to the backend in
 * Milestone 3; these mirror the configurable values in Configuración › Roles de Pago:
 *   hourly rate      = salary / monthly_hours (240 by default)
 *   earned salary    = salary × days_worked / 30
 *   overtime 50 %    = hours × hourly × overtime_50_factor   (approved overtime on Monday–Friday)
 *   overtime 100 %   = hours × hourly × overtime_100_factor  (approved overtime on Saturday/Sunday)
 *   IESS personal    = gross income × iess_personal_rate %
 *   net pay          = gross income − IESS personal − other deductions
 */
import { fromIso } from '../../lib/dates'
import { hhmmToMinutes } from '../../lib/time'
import type { Person } from '../catalog/types'
import type { ScheduleChange } from '../changes/types'
import type { PayrollSettings } from '../settings/types'
import { round2, type PayrollAdjustment, type PayrollRow } from './types'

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

export function computeRow(
  person: Person,
  costCenter: { name: string; iess_code: string } | undefined,
  approvedChanges: ScheduleChange[],
  settings: PayrollSettings,
  adjustment: PayrollAdjustment | undefined,
): PayrollRow {
  const absences = approvedChanges.filter((c) => c.type === 'absence').length
  const days = Math.max(0, 30 - absences)
  let ot50 = 0
  let ot100 = 0
  for (const c of approvedChanges.filter((x) => x.type === 'overtime')) {
    const minutes = overtimeMinutes(c)
    const weekday = fromIso(c.date).getDay()
    if (weekday === 0 || weekday === 6) ot100 += minutes
    else ot50 += minutes
  }
  const hourly = person.salary / settings.monthly_hours
  const earned = round2((person.salary * days) / 30)
  const ot50Amount = round2((ot50 / 60) * hourly * settings.overtime_50_factor)
  const ot100Amount = round2((ot100 / 60) * hourly * settings.overtime_100_factor)
  const otherIncome = round2(adjustment?.other_income ?? 0)
  const gross = round2(earned + ot50Amount + ot100Amount + otherIncome)
  const iess = round2((gross * settings.iess_personal_rate) / 100)
  const otherDeductions = round2(adjustment?.other_deductions ?? 0)
  return {
    employee_id: person.id,
    full_name: `${person.first_name} ${person.last_name}`,
    cedula: person.cedula,
    email: person.email,
    hire_date: person.hire_date,
    cost_center: costCenter?.name ?? '—',
    iess_cost_center: costCenter?.iess_code ?? '—',
    department: person.department,
    salary: person.salary,
    days_worked: days,
    total_hours: round2(days * (settings.monthly_hours / 30) + (ot50 + ot100) / 60),
    overtime_50_hours: round2(ot50 / 60),
    overtime_100_hours: round2(ot100 / 60),
    earned_salary: earned,
    overtime_50_amount: ot50Amount,
    overtime_100_amount: ot100Amount,
    other_income: otherIncome,
    gross_income: gross,
    iess_personal: iess,
    other_deductions: otherDeductions,
    net_pay: round2(gross - iess - otherDeductions),
  }
}
