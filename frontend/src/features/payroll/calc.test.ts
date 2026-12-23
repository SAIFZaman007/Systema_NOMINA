import { describe, expect, it } from 'vitest'

import { applyEdit, derivedTotals, lateDeduction, withEdit } from './calc'
import { AMOUNT_INPUTS, EDITABLE_INPUTS, TOTAL_KEYS, type PayrollResult, type PayrollRow } from './types'

/** Row 9 of the client's template with fictitious personal data (same numbers as backend/tests/test_payroll.py). */
function templateRow(overrides: Partial<PayrollRow> = {}): PayrollRow {
  const amounts = Object.fromEntries(AMOUNT_INPUTS.map((k) => [k, 0])) as Record<(typeof AMOUNT_INPUTS)[number], number>
  const base = {
    employee_id: 'e1',
    full_name: 'Persona Demo',
    cedula: '0000000000',
    email: null,
    hire_date: '2024-01-01',
    cost_center: 'Demo',
    iess_cost_center: '—',
    department: 'Demo',
    salary: 460.04,
    days_worked: 18,
    total_hours: 0,
    overtime_50_hours: 20,
    overtime_100_hours: 5,
    night_hours: 0,
    late_minutes: 0,
    earned_salary: 276.02,
    overtime_50_amount: 57.51,
    overtime_100_amount: 19.17,
    ...amounts,
    inventory_deduction: 5.42,
    pays_reserve_fund: true,
    iess_personal_rate: 9.45,
    ...overrides,
  }
  return { ...base, ...derivedTotals(base) }
}

describe('derivedTotals', () => {
  it('matches the Excel template row', () => {
    const r = templateRow()
    expect(r.iess_taxable_income).toBe(352.7)
    expect(r.reserve_fund).toBe(29.27)
    expect(r.total_income).toBe(381.97)
    expect(r.iess_personal).toBe(33.33)
    expect(r.total_deductions).toBe(38.75)
    expect(r.net_pay).toBe(343.22)
  })
})

describe('applyEdit', () => {
  it('recalculates T, V, W, Y, AN and AO like the backend', () => {
    const r = applyEdit(templateRow(), { commissions: 10, efficiency_bonus: 5.5, other_income: 7 })
    expect(r.iess_taxable_income).toBe(368.2)
    expect(r.reserve_fund).toBe(30.56)
    expect(r.total_income).toBe(405.76) // 368.20 + 30.56 + 7
    expect(r.iess_personal).toBe(34.79)
    expect(r.total_deductions).toBe(40.21)
    expect(r.net_pay).toBe(365.55)
  })

  it('adds otros ingresos no aportables to total ingresos but never to the IESS base', () => {
    const before = templateRow()
    const after = applyEdit(before, { other_income: 100 })
    expect(after.total_income).toBe(481.97)
    expect(after.net_pay).toBe(443.22)
    for (const key of ['iess_taxable_income', 'reserve_fund', 'iess_personal', 'total_deductions'] as const) {
      expect(after[key]).toBe(before[key])
    }
  })

  it('keeps bono alimentación outside T and W', () => {
    expect(templateRow({ food_bonus: 50 }).total_income).toBe(templateRow().total_income)
  })

  it('moves only egresos and líquido for a deduction', () => {
    const r = applyEdit(templateRow(), { fines: 12.3, other_deductions: 0.7 })
    expect(r.iess_taxable_income).toBe(352.7)
    expect(r.total_deductions).toBe(51.75)
    expect(r.net_pay).toBe(330.22)
  })

  it('keeps cents exact for float-unfriendly values', () => {
    const r = applyEdit(templateRow({ inventory_deduction: 0 }), { meals_deduction: 0.1, cash_deduction: 0.2 })
    expect(r.total_deductions).toBe(33.63)
  })
})

describe('withEdit', () => {
  it('updates the row and moves every total by the row change', () => {
    const a = templateRow()
    const b = templateRow({ employee_id: 'e2' })
    const totals = Object.fromEntries(TOTAL_KEYS.map((k) => [k, Math.round((a[k] + b[k]) * 100) / 100])) as PayrollResult['totals']
    const result = { period: {} as PayrollResult['period'], rows: [a, b], totals }
    const next = withEdit(result, 'e2', { income_tax: 3 })
    expect(next.rows[0]).toBe(a)
    expect(next.rows[1]!.income_tax).toBe(3)
    expect(next.totals.income_tax).toBe(3)
    expect(next.totals.net_pay).toBe(Math.round((343.22 * 2 - 3) * 100) / 100)
    expect(withEdit(result, 'missing', { fines: 1 })).toBe(result)
  })
})

it('editable fields are the green cells of the template', () => {
  expect([...EDITABLE_INPUTS].sort()).toEqual(
    [
      'commissions', // P
      'efficiency_bonus', // R
      'other_income', // S
      'iess_unsecured_loan', // Z
      'iess_mortgage_loan', // AA
      'sickness_subsidy', // AB
      'company_loan', // AC
      'income_tax', // AD
      'salary_advance', // AE
      'inventory_deduction', // AF
      'cash_deduction', // AG
      'platform_deduction', // AH
      'fines', // AI
      'meals_deduction', // AJ
      'employee_purchases', // AL
      'other_deductions', // AM
    ].sort(),
  )
  expect(EDITABLE_INPUTS).not.toContain('food_bonus')
  expect(EDITABLE_INPUTS).not.toContain('late_deduction')
})

describe('lateDeduction (Atrasos [AK])', () => {
  it('charges minutes × amount per minute while the rule is active', () => {
    expect(lateDeduction(37, { active: true, amount_per_minute: 0.02 })).toBe(0.74)
    expect(lateDeduction(10, { active: true, amount_per_minute: 0.125 })).toBe(1.25)
    expect(lateDeduction(37, { active: false, amount_per_minute: 0.02 })).toBe(0)
    expect(lateDeduction(0, { active: true, amount_per_minute: 0.02 })).toBe(0)
  })
})
