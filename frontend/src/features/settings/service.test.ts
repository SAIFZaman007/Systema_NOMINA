import { beforeEach, describe, expect, it } from 'vitest'

import { ApiError } from '../../lib/api'
import { defaultMatrix, settingsService } from './service'
import { isApplicable } from './types'

beforeEach(() => sessionStorage.clear())

const status = (p: Promise<unknown>) => p.then(() => 200, (e: unknown) => (e instanceof ApiError ? e.status : 500))

describe('settingsService hour rules', () => {
  it('saves one rule without touching the others', async () => {
    const before = await settingsService.hourRules()
    const after = await settingsService.saveHourRule('late_charge', { active: false, amount_per_minute: 0.05 })
    expect(after.late_charge).toEqual({ active: false, amount_per_minute: 0.05 })
    expect(after.supplementary).toEqual(before.supplementary)
  })

  it('normalizes night times and drops unknown fields', async () => {
    const after = await settingsService.saveHourRule('night', { active: true, start: '7:00', end: '06:00', extra: 1 } as never)
    expect(after.night).toEqual({ active: true, start: '07:00', end: '06:00' })
  })

  it('rejects an invalid rule with 422', async () => {
    expect(await status(settingsService.saveHourRule('supplementary', { active: true, from_hours: 52, to_hours: 40 }))).toBe(422)
  })
})

describe('settingsService payroll items', () => {
  it('seeds the Rol columns and keeps their type', async () => {
    const items = await settingsService.payrollItems()
    const food = items.find((i) => i.payroll_field === 'food_bonus')!
    expect(food).toMatchObject({ kind: 'income', contributes_iess: false })
    expect(items.find((i) => i.payroll_field === 'commissions')).toMatchObject({ contributes_iess: true })
    expect(await status(settingsService.updatePayrollItem(food.id, { name: food.name, kind: 'deduction', contributes_iess: false, is_active: true }))).toBe(409)
  })

  it('creates a rubro and refuses a duplicate name (accents and case ignored)', async () => {
    const created = await settingsService.createPayrollItem({ name: '  Bono   Navideño ', kind: 'income', contributes_iess: true, is_active: true })
    expect(created).toMatchObject({ name: 'Bono Navideño', payroll_field: null, account_code: null })
    expect(await status(settingsService.createPayrollItem({ name: 'bono navideno', kind: 'deduction', contributes_iess: false, is_active: true }))).toBe(409)
  })

  it('only maps rubros to known accounts', async () => {
    const [item] = await settingsService.payrollItems()
    const [account] = await settingsService.accounts('sueldos')
    expect((await settingsService.setItemAccount(item!.id, account!.code)).account_code).toBe(account!.code)
    expect(await status(settingsService.setItemAccount(item!.id, '9.9.9'))).toBe(422)
  })
})

describe('settingsService payments and e-mail', () => {
  it('stores one account per bank, digits only', async () => {
    await settingsService.savePaymentAccount({ bank: 'Produbanco', account_number: '123-456-789', account_type: 'checking' })
    await settingsService.savePaymentAccount({ bank: 'Produbanco', account_number: '987654321', account_type: 'savings' })
    expect(await settingsService.paymentAccounts()).toEqual([{ bank: 'Produbanco', account_number: '987654321', account_type: 'savings' }])
    expect(await status(settingsService.savePaymentAccount({ bank: 'Produbanco', account_number: '12', account_type: 'checking' }))).toBe(422)
  })

  it('rejects a template with an unknown variable', async () => {
    expect(await status(settingsService.saveEmailTemplate({ body: 'Hola [NOMBER]' }))).toBe(422)
    expect(await settingsService.saveEmailTemplate({ body: 'Hola [NOMBRE]\r\nMes [MES_ROL]' })).toEqual({ body: 'Hola [NOMBRE]\nMes [MES_ROL]' })
  })
})

describe('settingsService locations', () => {
  it('creates a local mapped to a cost center and changes the mapping', async () => {
    const created = await settingsService.createLocation({ name: 'Local Norte', cost_center_id: 'cc-kitchen' })
    expect(created.cost_center_id).toBe('cc-kitchen')
    expect((await settingsService.setLocationCostCenter(created.id, null)).cost_center_id).toBeNull()
    expect(await status(settingsService.createLocation({ name: 'local norte', cost_center_id: null }))).toBe(409)
  })

  it('does not delete a cost center that a local uses', async () => {
    const created = await settingsService.createCostCenter({ code: 'CC-777', name: 'Temporal', iess_code: 'IESS-09', is_active: true })
    const local = await settingsService.createLocation({ name: 'Local Sur', cost_center_id: created.id })
    expect(await status(settingsService.deleteCostCenter(created.id))).toBe(409)
    await settingsService.setLocationCostCenter(local.id, null)
    expect(await status(settingsService.deleteCostCenter(created.id))).toBe(200)
  })
})

describe('permission matrix', () => {
  it('lets Contratos be approved but not edited, as in the design', () => {
    expect(isApplicable('contracts', 'approve')).toBe(true)
    expect(isApplicable('contracts', 'edit')).toBe(false)
    expect(defaultMatrix('admin').contracts).toEqual({ view: true, create: true, edit: false, approve: true })
    expect(defaultMatrix('operativo').contracts.approve).toBe(false)
  })
})
