import { conflict, createTable, delay, invalid, notFound } from '../../lib/mock'
import { costCentersTable, peopleTable } from '../catalog/mockDb'
import { changesTable } from '../changes/service'
import type { ChangeStatus } from '../changes/types'
import { hourRulesRecord, payrollRecord } from '../settings/service'
import { parseAmount } from './amount'
import { computeRow } from './calc'
import {
  isEditableInput,
  round2,
  TOTAL_KEYS,
  type PayrollAdjustment,
  type PayrollEntryEdit,
  type PayrollPeriod,
  type PayrollRef,
  type PayrollResult,
  type PayrollRow,
} from './types'

/**
 * Rol de pagos. Milestone 3 endpoints (scoped to /payroll/{location}/{year}/{month}):
 *   GET · POST /sync · PUT /adjustments · PATCH /entries/{employee_id} · POST /approve · POST /send
 *   POST /payments · POST /entries
 */
export interface PayrollService {
  get(ref: PayrollRef): Promise<PayrollResult>
  sync(ref: PayrollRef): Promise<PayrollResult>
  saveAdjustments(ref: PayrollRef, adjustments: Record<string, PayrollAdjustment>): Promise<PayrollResult>
  /**
   * Inline edit of one employee's green cells (EDITABLE_INPUTS). Send only the changed fields; the
   * server recalculates the row. 409 once the rol is approved, 422 for any other field or a bad amount.
   */
  updateEntry(ref: PayrollRef, employeeId: string, edit: PayrollEntryEdit): Promise<PayrollResult>
  approve(ref: PayrollRef, by: string): Promise<PayrollResult>
  send(ref: PayrollRef): Promise<{ sent: number; without_email: string[] }>
  markPayments(ref: PayrollRef): Promise<PayrollResult>
  markEntries(ref: PayrollRef): Promise<PayrollResult>
}

// v2: rows gained the template columns (Dec 2026); older demo snapshots are discarded.
const periodsTable = createTable<PayrollPeriod>('payroll-periods-v2', () => [])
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

/**
 * Novedades colours whose absences and overtime count in payroll. The client confirmed (Dec 6, 2026)
 * that the five colours will drive payroll rules he defines later, so for now no colour counts and Rol
 * ignores Novedades. Add the colours here (and move this rule to the API in Milestone 3) once defined.
 */
const COUNTED_STATUSES: ReadonlySet<ChangeStatus> = new Set<ChangeStatus>()

/**
 * DEMO ONLY. In Milestone 3 the backend computes each employee's minutes late from the biometric marks
 * against the assigned schedule (rules pending: grace minutes, which marks count). The mock derives a
 * stable small number per employee and month so the Atrasos column can be reviewed.
 */
export function demoLateMinutes(employeeId: string, year: number, month: number): number {
  let h = 2166136261
  for (const ch of `${employeeId}:${year}-${month}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  return h % 3 === 0 ? 0 : h % 46
}

function computeRows(period: PayrollPeriod): PayrollRow[] {
  if (period.snapshot) return period.snapshot
  const month = `${period.year}-${String(period.month).padStart(2, '0')}`
  const settings = payrollRecord.get()
  const lateRule = hourRulesRecord.get().late_charge
  const centers = new Map(costCentersTable.all().map((c) => [c.id, c]))
  const changes = changesTable.all().filter((c) => c.location_id === period.location_id && c.date.startsWith(month) && COUNTED_STATUSES.has(c.status))
  return peopleTable
    .all()
    .filter((p) => p.is_active && p.location_id === period.location_id && p.hire_date <= `${month}-31`)
    .sort((a, b) => a.first_name.localeCompare(b.first_name, 'es'))
    .map((p) =>
      computeRow(p, centers.get(p.cost_center_id), changes.filter((c) => c.employee_id === p.id), settings, period.adjustments[p.id], {
        minutes: demoLateMinutes(p.id, period.year, period.month),
        rule: lateRule,
      }),
    )
}

function result(period: PayrollPeriod): PayrollResult {
  const rows = computeRows(period)
  const totals = Object.fromEntries(TOTAL_KEYS.map((key) => [key, round2(rows.reduce((n, r) => n + r[key], 0))])) as PayrollResult['totals']
  return { period, rows, totals }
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
  async updateEntry(ref, employeeId, edit) {
    await delay(160)
    const period = editable(ref)
    const entries = Object.entries(edit)
    if (entries.length === 0) throw invalid('No hay cambios para guardar.')
    for (const [key, value] of entries) {
      if (!isEditableInput(key)) throw invalid(`El campo ${key} no es editable.`)
      // Same rules as the cell (>= 0, two decimals, ceiling); the API repeats them in PayrollEntryEdit.
      if (typeof value !== 'number' || !parseAmount(String(value)).ok) throw invalid('Valor no válido.')
    }
    if (!computeRows(period).some((r) => r.employee_id === employeeId)) throw notFound('Trabajador')
    const adjustments = { ...period.adjustments, [employeeId]: { ...period.adjustments[employeeId], ...edit } }
    return result(savePeriod({ ...period, adjustments }))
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
