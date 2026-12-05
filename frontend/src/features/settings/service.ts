import { conflict, createRecord, createTable, delay, notFound, uid } from '../../lib/mock'
import { costCentersTable, peopleTable } from '../catalog/mockDb'
import type { CostCenter } from '../catalog/types'
import {
  isApplicable,
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  type CostCenterInput,
  type HourRules,
  type PayrollSettings,
  type PermissionMatrix,
  type UserPermissions,
} from './types'

/**
 * Configuración. Milestone 3 endpoints:
 *   GET/PUT /users/{id}/permissions · GET/PUT /settings/payroll · GET/PUT /settings/hour-rules
 *   GET/POST /cost-centers · PATCH/DELETE /cost-centers/{id}
 */
export interface SettingsService {
  permissions(userId: string): Promise<UserPermissions>
  savePermissions(userId: string, matrix: PermissionMatrix): Promise<UserPermissions>
  payroll(): Promise<PayrollSettings>
  savePayroll(value: PayrollSettings): Promise<PayrollSettings>
  hourRules(): Promise<HourRules>
  saveHourRules(value: HourRules): Promise<HourRules>
  createCostCenter(input: CostCenterInput): Promise<CostCenter>
  updateCostCenter(id: string, input: CostCenterInput): Promise<CostCenter>
  deleteCostCenter(id: string): Promise<void>
}

/** Default matrix by role: admin gets everything, TH everything but user admin, operativo view-only. */
export function defaultMatrix(role: 'admin' | 'th' | 'operativo'): PermissionMatrix {
  return Object.fromEntries(
    PERMISSION_MODULES.map((module) => [
      module,
      Object.fromEntries(
        PERMISSION_ACTIONS.map((action) => {
          const allowed =
            isApplicable(module, action) &&
            (role === 'admin' || (role === 'th' && module !== 'users') || (role === 'operativo' && action === 'view' && module !== 'users'))
          return [action, allowed]
        }),
      ),
    ]),
  ) as PermissionMatrix
}

const permissionsTable = createTable<UserPermissions>('permissions', () => [])

export const payrollRecord = createRecord<PayrollSettings>('payroll-settings', () => ({
  frequency: 'monthly',
  pay_day: 30,
  monthly_hours: 240,
  iess_personal_rate: 9.45,
  overtime_50_factor: 1.5,
  overtime_100_factor: 2,
}))

export const hourRulesRecord = createRecord<HourRules>('hour-rules', () => ({
  max_daily_hours: 8,
  max_weekly_hours: 40,
  min_rest_hours: 12,
  night_start: '19:00',
  night_end: '06:00',
}))

export const settingsService: SettingsService = {
  async permissions(userId) {
    await delay()
    const person = peopleTable.all().find((p) => p.id === userId)
    if (!person) throw notFound('Usuario')
    return (
      permissionsTable.all().find((p) => p.user_id === userId) ?? {
        user_id: userId,
        matrix: defaultMatrix(person.role),
        updated_at: null,
      }
    )
  },
  async savePermissions(userId, matrix) {
    await delay()
    // Never persist a permission for an action that does not exist for the module.
    const clean = structuredClone(matrix)
    for (const module of PERMISSION_MODULES)
      for (const action of PERMISSION_ACTIONS) if (!isApplicable(module, action)) clean[module][action] = false
    const saved: UserPermissions = { user_id: userId, matrix: clean, updated_at: new Date().toISOString() }
    permissionsTable.update((rows) => [...rows.filter((r) => r.user_id !== userId), saved])
    return saved
  },
  async payroll() {
    await delay(150)
    return payrollRecord.get()
  },
  async savePayroll(value) {
    await delay()
    payrollRecord.set(value)
    return value
  },
  async hourRules() {
    await delay(150)
    return hourRulesRecord.get()
  },
  async saveHourRules(value) {
    await delay()
    hourRulesRecord.set(value)
    return value
  },
  async createCostCenter(input) {
    await delay()
    if (costCentersTable.all().some((c) => c.code.toLowerCase() === input.code.toLowerCase()))
      throw conflict('Ya existe un centro de costo con ese código.')
    const created: CostCenter = { id: uid(), ...input }
    costCentersTable.update((rows) => [...rows, created])
    return created
  },
  async updateCostCenter(id, input) {
    await delay()
    const rows = costCentersTable.all()
    if (!rows.some((c) => c.id === id)) throw notFound('Centro de costo')
    if (rows.some((c) => c.id !== id && c.code.toLowerCase() === input.code.toLowerCase()))
      throw conflict('Ya existe un centro de costo con ese código.')
    const updated: CostCenter = { id, ...input }
    costCentersTable.update((all) => all.map((c) => (c.id === id ? updated : c)))
    return updated
  },
  async deleteCostCenter(id) {
    await delay()
    if (peopleTable.all().some((p) => p.cost_center_id === id))
      throw conflict('El centro de costo tiene personal asignado. Desactívalo en lugar de eliminarlo.')
    costCentersTable.update((rows) => rows.filter((c) => c.id !== id))
  },
}
