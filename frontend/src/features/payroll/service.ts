import { conflict, createTable, delay } from '../../lib/mock'
import { costCentersTable, peopleTable } from '../catalog/mockDb'
import { changesTable } from '../changes/service'
import { payrollRecord } from '../settings/service'
import { computeRow } from './calc'
import { round2, type PayrollAdjustment, type PayrollPeriod, type PayrollRef, type PayrollResult, type PayrollRow } from './types'

/**
 * Rol de pagos. Milestone 3 endpoints (scoped to /payroll/{location}/{year}/{month}):
 *   GET · POST /sync · PUT /adjustments · POST /approve · POST /send · POST /payments · POST /entries
 */
export interface PayrollService {
  get(ref: PayrollRef): Promise<PayrollResult>
  sync(ref: PayrollRef): Promise<PayrollResult>
  saveAdjustments(ref: PayrollRef, adjustments: Record<string, PayrollAdjustment>): Promise<PayrollResult>
  approve(ref: PayrollRef, by: string): Promise<PayrollResult>
  send(ref: PayrollRef): Promise<{ sent: number; without_email: string[] }>
  markPayments(ref: PayrollRef): Promise<PayrollResult>
  markEntries(ref: PayrollRef): Promise<PayrollResult>
}

const periodsTable = createTable<PayrollPeriod>('payroll-periods', () => [])
const same = (p: PayrollPeriod, r: PayrollRef) => p.year === r.year && p.month === r.month && p.location_id === r.location_id

function loadPeriod(ref: PayrollRef): PayrollPeriod {
  return (
    periodsTable.all().find((p) => same(p, ref)) ?? {
      ...ref,
      approved_at: null,
      approved_by: null,
      synced_at: null,
      sent_at: null,
      payments_at: null,
      entries_at: null,
      adjustments: {},
      snapshot: null,
    }
  )
}

function savePeriod(period: PayrollPeriod) {
  periodsTable.update((rows) => [...rows.filter((p) => !same(p, period)), period])
  return period
}

function computeRows(period: PayrollPeriod): PayrollRow[] {
  if (period.snapshot) return period.snapshot
  const month = `${period.year}-${String(period.month).padStart(2, '0')}`
  const settings = payrollRecord.get()
  const centers = new Map(costCentersTable.all().map((c) => [c.id, c]))
  const changes = changesTable.all().filter((c) => c.location_id === period.location_id && c.date.startsWith(month) && c.status === 'approved')
  return peopleTable
    .all()
    .filter((p) => p.is_active && p.location_id === period.location_id && p.hire_date <= `${month}-31`)
    .sort((a, b) => a.first_name.localeCompare(b.first_name, 'es'))
    .map((p) => computeRow(p, centers.get(p.cost_center_id), changes.filter((c) => c.employee_id === p.id), settings, period.adjustments[p.id]))
}

function result(period: PayrollPeriod): PayrollResult {
  const rows = computeRows(period)
  const sum = (key: keyof PayrollResult['totals']) => round2(rows.reduce((n, r) => n + r[key], 0))
  return {
    period,
    rows,
    totals: {
      earned_salary: sum('earned_salary'),
      overtime_50_amount: sum('overtime_50_amount'),
      overtime_100_amount: sum('overtime_100_amount'),
      other_income: sum('other_income'),
      gross_income: sum('gross_income'),
      iess_personal: sum('iess_personal'),
      other_deductions: sum('other_deductions'),
      net_pay: sum('net_pay'),
    },
  }
}

function editable(ref: PayrollRef) {
  const period = loadPeriod(ref)
  if (period.approved_at) throw conflict('El rol ya está aprobado y no puede modificarse.')
  return period
}

function approved(ref: PayrollRef) {
  const period = loadPeriod(ref)
  if (!period.approved_at) throw conflict('Aprueba el rol antes de realizar esta acción.')
  return period
}

export const payrollService: PayrollService = {
  async get(ref) {
    await delay()
    return result(loadPeriod(ref))
  },
  async sync(ref) {
    await delay(900)
    return result(savePeriod({ ...editable(ref), synced_at: new Date().toISOString() }))
  },
  async saveAdjustments(ref, adjustments) {
    await delay()
    const period = editable(ref)
    return result(savePeriod({ ...period, adjustments: { ...period.adjustments, ...adjustments } }))
  },
  async approve(ref, by) {
    await delay()
    const period = editable(ref)
    const rows = computeRows(period)
    if (rows.length === 0) throw conflict('No hay trabajadores en este rol.')
    return result(savePeriod({ ...period, approved_at: new Date().toISOString(), approved_by: by, snapshot: rows }))
  },
  async send(ref) {
    await delay(900)
    const period = approved(ref)
    const rows = computeRows(period)
    savePeriod({ ...period, sent_at: new Date().toISOString() })
    return { sent: rows.filter((r) => r.email).length, without_email: rows.filter((r) => !r.email).map((r) => r.full_name) }
  },
  async markPayments(ref) {
    await delay()
    return result(savePeriod({ ...approved(ref), payments_at: new Date().toISOString() }))
  },
  async markEntries(ref) {
    await delay()
    return result(savePeriod({ ...approved(ref), entries_at: new Date().toISOString() }))
  },
}
