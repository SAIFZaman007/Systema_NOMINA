import { conflict, createRecord, createTable, delay, invalid, normalize, notFound, uid } from '../../lib/mock'
import { normalizeTime } from '../../lib/time'
import { costCentersTable, locationsTable, peopleTable } from '../catalog/mockDb'
import type { CostCenter, Location, Person } from '../catalog/types'
import { normalizeAccountNumber, validateEmailTemplate, validateHourRule, validatePaymentAccount } from './rules'
import {
  isApplicable,
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  type AccountingAccount,
  type Bank,
  type CostCenterInput,
  type HourRuleKey,
  type HourRules,
  type LocationInput,
  type PaymentAccount,
  type PayrollEmailTemplate,
  type PayrollItem,
  type PayrollItemInput,
  type PayrollSettings,
  type PermissionAction,
  type PermissionMatrix,
  type UserPermissions,
} from './types'

/**
 * Configuración. Milestone 3 endpoints:
 *   GET/PUT /users/{id}/permissions · GET/PUT /settings/payroll
 *   GET /settings/hour-rules · PUT /settings/hour-rules/{rule}
 *   GET/POST /payroll-items · PATCH /payroll-items/{id} · PUT /payroll-items/{id}/account
 *   GET /accounting-accounts?q= · GET /payment-accounts · PUT /payment-accounts/{bank}
 *   GET/PUT /settings/payroll-email
 *   GET/POST /cost-centers · PATCH/DELETE /cost-centers/{id}
 *   POST /locations · PUT /locations/{id}/cost-center
 */
export interface SettingsService {
  permissions(userId: string): Promise<UserPermissions>
  savePermissions(userId: string, matrix: PermissionMatrix): Promise<UserPermissions>
  payroll(): Promise<PayrollSettings>
  savePayroll(value: PayrollSettings): Promise<PayrollSettings>
  hourRules(): Promise<HourRules>
  /** Saves one row of "Reglas de Horas" (each row has its own Guardar). 422 when invalid. */
  saveHourRule<K extends HourRuleKey>(key: K, value: HourRules[K]): Promise<HourRules>
  payrollItems(): Promise<PayrollItem[]>
  createPayrollItem(input: PayrollItemInput): Promise<PayrollItem>
  updatePayrollItem(id: string, input: PayrollItemInput): Promise<PayrollItem>
  setItemAccount(id: string, accountCode: string | null): Promise<PayrollItem>
  accounts(query: string): Promise<AccountingAccount[]>
  paymentAccounts(): Promise<PaymentAccount[]>
  savePaymentAccount(value: PaymentAccount): Promise<PaymentAccount>
  emailTemplate(): Promise<PayrollEmailTemplate>
  saveEmailTemplate(value: PayrollEmailTemplate): Promise<PayrollEmailTemplate>
  createCostCenter(input: CostCenterInput): Promise<CostCenter>
  updateCostCenter(id: string, input: CostCenterInput): Promise<CostCenter>
  deleteCostCenter(id: string): Promise<void>
  createLocation(input: LocationInput): Promise<Location>
  setLocationCostCenter(locationId: string, costCenterId: string | null): Promise<Location>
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

/**
 * Keeps only the current modules and fills any missing one from the role defaults, so a matrix saved
 * before a module was added or removed (e.g. Liquidaciones) still loads and saves cleanly.
 */
function normalizeMatrix(stored: Partial<Record<string, Partial<Record<PermissionAction, boolean>>>>, role: Person['role']): PermissionMatrix {
  const defaults = defaultMatrix(role)
  return Object.fromEntries(
    PERMISSION_MODULES.map((module) => [
      module,
      Object.fromEntries(PERMISSION_ACTIONS.map((action) => [action, isApplicable(module, action) && (stored[module]?.[action] ?? defaults[module][action])])),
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

/** Defaults from the "Reglas de Horas" design; schedule_limits keeps the Milestone 2 values. */
export const DEFAULT_HOUR_RULES: HourRules = {
  late_charge: { active: true, amount_per_minute: 0.02 },
  break_discount_1: { active: true, from_hours: 4, to_hours: 6, discount_hours: 0.5 },
  break_discount_2: { active: true, from_hours: 8, to_hours: null, discount_hours: 1 },
  night: { active: false, start: '19:00', end: '06:00' },
  supplementary: { active: true, from_hours: 40, to_hours: 52 },
  extraordinary: { active: true, from_hours: 52, to_hours: null },
  schedule_limits: { max_daily_hours: 8, max_weekly_hours: 40, min_rest_hours: 12 },
}

// v2: the rules gained the redesign's rows (Dec 2026). The v1 record only held the five M2 fields.
export const hourRulesRecord = createRecord<HourRules>('hour-rules-v2', () => structuredClone(DEFAULT_HOUR_RULES))

/**
 * Rubros seeded from the Rol columns (PLANTILLA ROLES › "ROL DE PAGOS X SITIOS"). Aportable matches the
 * template formulas: T = K + M + O + P + R, so food bonus [Q], other income [S] and the reserve fund are not.
 */
const SEED_ITEMS: [PayrollItem['payroll_field'], string, PayrollItem['kind'], boolean][] = [
  ['earned_salary', 'Sueldo', 'income', true],
  ['overtime_50_amount', 'Horas Suplementarias', 'income', true],
  ['overtime_100_amount', 'Horas Extraordinarias', 'income', true],
  ['commissions', 'Comisiones', 'income', true],
  ['food_bonus', 'Ingreso Alimentación', 'income', false],
  ['efficiency_bonus', 'Bono Eficiencia', 'income', true],
  ['other_income', 'Otros Ingresos No Aportables', 'income', false],
  ['reserve_fund', 'Fondos de Reserva', 'income', false],
  ['iess_personal', 'Aporte Personal IESS', 'deduction', false],
  ['iess_unsecured_loan', 'Préstamo Quirografario IESS', 'deduction', false],
  ['iess_mortgage_loan', 'Préstamo Hipotecario IESS', 'deduction', false],
  ['sickness_subsidy', 'Subsidio Enfermedad', 'deduction', false],
  ['company_loan', 'Préstamo Empresa', 'deduction', false],
  ['income_tax', 'Impuesto a la Renta', 'deduction', false],
  ['salary_advance', 'Anticipo Sueldo', 'deduction', false],
  ['inventory_deduction', 'Descuento Inventario', 'deduction', false],
  ['cash_deduction', 'Descuentos Caja', 'deduction', false],
  ['platform_deduction', 'Descuentos Plataformas', 'deduction', false],
  ['fines', 'Multas', 'deduction', false],
  ['meals_deduction', 'Almuerzos', 'deduction', false],
  ['late_deduction', 'Atrasos', 'deduction', false],
  ['employee_purchases', 'Consumos Empleados', 'deduction', false],
  ['other_deductions', 'Otros Egresos', 'deduction', false],
]
export const payrollItemsTable = createTable<PayrollItem>('payroll-items', () =>
  SEED_ITEMS.map(([payroll_field, name, kind, contributes_iess]) => ({ id: uid(), name, kind, contributes_iess, is_active: true, payroll_field, account_code: null })),
)

/**
 * DEMO chart of accounts: placeholder codes until the client shares theirs (open question). In
 * Milestone 3 this list comes from the company's accounting system.
 */
const DEMO_ACCOUNTS: AccountingAccount[] = [
  { code: '5.1.01.01', name: 'Sueldos y salarios (demo)' },
  { code: '5.1.01.02', name: 'Horas extra (demo)' },
  { code: '5.1.01.03', name: 'Comisiones (demo)' },
  { code: '5.1.01.04', name: 'Alimentación (demo)' },
  { code: '5.1.01.05', name: 'Bonificaciones (demo)' },
  { code: '5.1.01.06', name: 'Fondos de reserva (demo)' },
  { code: '2.1.03.01', name: 'IESS por pagar (demo)' },
  { code: '2.1.03.02', name: 'Préstamos IESS por pagar (demo)' },
  { code: '2.1.04.01', name: 'Retenciones de renta por pagar (demo)' },
  { code: '1.1.02.05', name: 'Préstamos y anticipos a empleados (demo)' },
  { code: '4.2.01.01', name: 'Otros ingresos, descuentos al personal (demo)' },
  { code: '2.1.05.01', name: 'Sueldos por pagar (demo)' },
]

const paymentAccountsTable = createTable<PaymentAccount>('payment-accounts', () => [])

export const DEFAULT_EMAIL_BODY = 'Estimado [NOMBRE],\n\nLe enviamos su Rol de pago del mes [MES_ROL].\n\nSaludos,'
export const emailTemplateRecord = createRecord<PayrollEmailTemplate>('payroll-email', () => ({ body: DEFAULT_EMAIL_BODY }))

const NAME_MAX = 60
const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ')

function itemInput(input: PayrollItemInput, existing: PayrollItem[], id?: string): PayrollItemInput {
  const name = cleanName(input.name)
  if (!name || name.length > NAME_MAX) throw invalid(`El nombre del rubro es obligatorio (máx. ${NAME_MAX} caracteres).`)
  if (input.kind !== 'income' && input.kind !== 'deduction') throw invalid('Indica si el rubro es ingreso o egreso.')
  if (existing.some((i) => i.id !== id && normalize(i.name) === normalize(name))) throw conflict('Ya existe un rubro con ese nombre.')
  return { name, kind: input.kind, contributes_iess: !!input.contributes_iess, is_active: !!input.is_active }
}

export const settingsService: SettingsService = {
  async permissions(userId) {
    await delay()
    const person = peopleTable.all().find((p) => p.id === userId)
    if (!person) throw notFound('Usuario')
    const saved = permissionsTable.all().find((p) => p.user_id === userId)
    return saved
      ? { ...saved, matrix: normalizeMatrix(saved.matrix, person.role) }
      : { user_id: userId, matrix: defaultMatrix(person.role), updated_at: null }
  },
  async savePermissions(userId, matrix) {
    await delay()
    const person = peopleTable.all().find((p) => p.id === userId)
    if (!person) throw notFound('Usuario')
    // Never persist a permission for an action that does not exist for the module, or an unknown module.
    const clean = normalizeMatrix(matrix, person.role)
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
  async saveHourRule(key, value) {
    await delay()
    const rules = hourRulesRecord.get()
    if (!(key in DEFAULT_HOUR_RULES)) throw invalid('Regla desconocida.')
    const clean = key === 'night' ? { ...(value as HourRules['night']), start: normalizeTime((value as HourRules['night']).start) ?? '', end: normalizeTime((value as HourRules['night']).end) ?? '' } : value
    if (Object.keys(validateHourRule(key, clean as HourRules[typeof key])).length) throw invalid('Revisa los valores de la regla.')
    // Only the rule's own fields are stored, so unknown keys can never reach the document.
    const next = { ...rules, [key]: Object.fromEntries(Object.keys(DEFAULT_HOUR_RULES[key]).map((k) => [k, (clean as Record<string, unknown>)[k]])) } as HourRules
    hourRulesRecord.set(next)
    return next
  },
  async payrollItems() {
    await delay(150)
    return payrollItemsTable.all()
  },
  async createPayrollItem(input) {
    await delay()
    const rows = payrollItemsTable.all()
    const created: PayrollItem = { id: uid(), ...itemInput(input, rows), payroll_field: null, account_code: null }
    payrollItemsTable.replace([...rows, created])
    return created
  },
  async updatePayrollItem(id, input) {
    await delay()
    const rows = payrollItemsTable.all()
    const item = rows.find((i) => i.id === id)
    if (!item) throw notFound('Rubro')
    const clean = itemInput(input, rows, id)
    // Rubros that are Rol columns keep the type their formula needs: an income can't become a deduction.
    if (item.payroll_field && clean.kind !== item.kind) throw conflict('Este rubro es una columna del rol: no puede cambiar de ingreso a egreso.')
    const updated = { ...item, ...clean }
    payrollItemsTable.replace(rows.map((i) => (i.id === id ? updated : i)))
    return updated
  },
  async setItemAccount(id, accountCode) {
    await delay()
    const rows = payrollItemsTable.all()
    const item = rows.find((i) => i.id === id)
    if (!item) throw notFound('Rubro')
    if (accountCode !== null && !DEMO_ACCOUNTS.some((a) => a.code === accountCode)) throw invalid('Cuenta contable no encontrada.')
    const updated = { ...item, account_code: accountCode }
    payrollItemsTable.replace(rows.map((i) => (i.id === id ? updated : i)))
    return updated
  },
  async accounts(query) {
    await delay(120)
    const q = normalize(query)
    return DEMO_ACCOUNTS.filter((a) => !q || a.code.startsWith(q) || normalize(a.name).includes(q)).slice(0, 20)
  },
  async paymentAccounts() {
    await delay(150)
    return paymentAccountsTable.all()
  },
  async savePaymentAccount(value) {
    await delay()
    if (Object.keys(validatePaymentAccount(value)).length) throw invalid('Revisa los datos de la cuenta bancaria.')
    const saved: PaymentAccount = { bank: value.bank as Bank, account_number: normalizeAccountNumber(value.account_number)!, account_type: value.account_type }
    paymentAccountsTable.update((rows) => [...rows.filter((r) => r.bank !== saved.bank), saved])
    return saved
  },
  async emailTemplate() {
    await delay(150)
    return emailTemplateRecord.get()
  },
  async saveEmailTemplate(value) {
    await delay()
    const body = value.body.replace(/\r\n/g, '\n')
    if (validateEmailTemplate(body)) throw invalid('Revisa la plantilla del correo.')
    emailTemplateRecord.set({ body })
    return { body }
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
    if (locationsTable.all().some((l) => l.cost_center_id === id))
      throw conflict('El centro de costo está asignado a un local. Cambia el local antes de eliminarlo.')
    costCentersTable.update((rows) => rows.filter((c) => c.id !== id))
  },
  async createLocation(input) {
    await delay()
    const name = cleanName(input.name)
    if (!name || name.length > NAME_MAX) throw invalid(`El nombre del local es obligatorio (máx. ${NAME_MAX} caracteres).`)
    const rows = locationsTable.all()
    if (rows.some((l) => normalize(l.name) === normalize(name))) throw conflict('Ya existe un local con ese nombre.')
    if (input.cost_center_id && !costCentersTable.all().some((c) => c.id === input.cost_center_id)) throw notFound('Centro de costo')
    const created: Location = { id: uid(), name, cost_center_id: input.cost_center_id }
    locationsTable.replace([...rows, created])
    return created
  },
  async setLocationCostCenter(locationId, costCenterId) {
    await delay()
    const rows = locationsTable.all()
    const location = rows.find((l) => l.id === locationId)
    if (!location) throw notFound('Local')
    if (costCenterId) {
      const center = costCentersTable.all().find((c) => c.id === costCenterId)
      if (!center) throw notFound('Centro de costo')
      if (!center.is_active) throw conflict('El centro de costo está inactivo.')
    }
    const updated = { ...location, cost_center_id: costCenterId }
    locationsTable.replace(rows.map((l) => (l.id === locationId ? updated : l)))
    return updated
  },
}
