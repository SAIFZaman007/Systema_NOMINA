import { beforeEach, describe, expect, it } from 'vitest'

import { ApiError } from '../../lib/api'
import { settingsService } from '../settings/service'
import { payrollService } from './service'
import { parseTemplate } from './template'
import type { PayrollEntryEdit, PayrollRef } from './types'

// A past month so the seeded demo people are already hired.
const ref: PayrollRef = { year: 2026, month: 11, location_id: 'loc-pl-toros' }

beforeEach(() => sessionStorage.clear())

describe('payrollService.updateEntry', () => {
  it('saves only the sent field and returns the recalculated rol', async () => {
    const before = await payrollService.get(ref)
    const row = before.rows[0]!
    const after = await payrollService.updateEntry(ref, row.employee_id, { commissions: 25.5 })
    const updated = after.rows.find((r) => r.employee_id === row.employee_id)!
    expect(updated.commissions).toBe(25.5)
    expect(updated.iess_taxable_income).toBeCloseTo(row.iess_taxable_income + 25.5, 2)
    expect(after.totals.commissions).toBeCloseTo(before.totals.commissions + 25.5, 2)
    expect(after.period.adjustments[row.employee_id]).toEqual({ commissions: 25.5 })

    // A second edit keeps the first one.
    const again = await payrollService.updateEntry(ref, row.employee_id, { fines: 4 })
    expect(again.period.adjustments[row.employee_id]).toEqual({ commissions: 25.5, fines: 4 })
  })

  it.each([
    [{}, 422],
    [{ food_bonus: 1 } as unknown as PayrollEntryEdit, 422],
    [{ late_deduction: 1 } as unknown as PayrollEntryEdit, 422],
    [{ net_pay: 1 } as unknown as PayrollEntryEdit, 422],
    [{ fines: -1 }, 422],
    [{ fines: 1.234 }, 422],
  ])('rejects %j', async (edit, status) => {
    const { rows } = await payrollService.get(ref)
    await expect(payrollService.updateEntry(ref, rows[0]!.employee_id, edit)).rejects.toMatchObject({ status })
  })

  it('answers 404 for an employee outside the rol', async () => {
    await expect(payrollService.updateEntry(ref, 'nobody', { fines: 1 })).rejects.toBeInstanceOf(ApiError)
  })

  it('refuses edits once the rol is approved', async () => {
    const { rows } = await payrollService.get(ref)
    await payrollService.approve(ref, 'Tester')
    await expect(payrollService.updateEntry(ref, rows[0]!.employee_id, { fines: 1 })).rejects.toMatchObject({ status: 409 })
  })
})

describe('Atrasos from "¿Cobrar Atrasos?"', () => {
  // Another month: the tests above approve (and so freeze) `ref`.
  const october: PayrollRef = { ...ref, month: 10 }

  it('is late minutes × amount per minute while active and 0 when off', async () => {
    await settingsService.saveHourRule('late_charge', { active: true, amount_per_minute: 0.05 })
    const on = await payrollService.get(october)
    const row = on.rows.find((r) => r.late_minutes > 0)!
    expect(row.late_deduction).toBe(Math.round(row.late_minutes * 5) / 100)

    await settingsService.saveHourRule('late_charge', { active: false, amount_per_minute: 0.05 })
    const off = await payrollService.get(october)
    const same = off.rows.find((r) => r.employee_id === row.employee_id)!
    expect(same.late_deduction).toBe(0)
    expect(same.net_pay).toBeCloseTo(row.net_pay + row.late_deduction, 2)
  })
})

describe('parseTemplate', () => {
  it('ignores the calculated "atrasos" column on upload', () => {
    const parsed = parseTemplate([
      ['cedula', 'nombre', 'comisiones', 'atrasos', 'anticipo_sueldo', 'ptmo_quirografario'],
      ['0102030405', 'Demo', '10', '99', '50', '20'],
    ])!
    expect(parsed.adjustments.get('0102030405')).toEqual({ commissions: 10, salary_advance: 50, iess_unsecured_loan: 20 })
  })
})
