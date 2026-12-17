import { addDays, daysInMonth, weekDays } from '../../lib/dates'
import { conflict, createTable, delay, invalid, notFound, paginate, seeded, uid, type Page } from '../../lib/mock'
import { locationsTable, peopleTable } from '../catalog/mockDb'
import {
  CHANGE_TYPES,
  DEFAULT_CHANGE_STATUS,
  type AdjustInput,
  type Attachment,
  type ChangeFilters,
  type ChangeStatus,
  type Period,
  type ScheduleChange,
} from './types'

export interface ChangeImportRow {
  date: string
  cedula: string
  type: ScheduleChange['type']
  reason: string
  bio_entry_time: string | null
  bio_exit_date: string | null
  bio_exit_time: string | null
  assigned: string
  /** Optional: when given it sets the status; otherwise new rows get the default and existing rows keep theirs. */
  status?: ChangeStatus
}

/**
 * Novedades. Milestone 3 endpoints:
 *   GET /schedule-changes · POST /schedule-changes/status · PUT /schedule-changes/{id}/hours ·
 *   POST /schedule-changes/{id}/attachment · POST /schedule-changes/import ·
 *   GET /periods/{location}/{month} · POST /periods/{location}/{month}/close
 */
export interface ChangesService {
  list(filters: ChangeFilters, page: number, pageSize: number): Promise<Page<ScheduleChange>>
  all(filters: ChangeFilters): Promise<ScheduleChange[]>
  setStatus(ids: string[], status: ChangeStatus): Promise<{ updated: number }>
  adjust(id: string, input: AdjustInput, by: string): Promise<ScheduleChange>
  attach(id: string, file: File): Promise<ScheduleChange>
  period(locationId: string, month: string): Promise<Period>
  closePeriod(locationId: string, month: string): Promise<Period>
  import(locationId: string, rows: ChangeImportRow[]): Promise<{ created: number; updated: number; errors: string[] }>
}

const REASONS: Record<ScheduleChange['type'], string[]> = {
  absence: ['Cita médica', 'Calamidad doméstica', 'Sin justificación'],
  late: ['Tráfico', 'Transporte público', 'Sin justificación'],
  early_exit: ['Permiso personal', 'Cita médica'],
  overtime: ['Cierre de inventario', 'Evento especial', 'Reemplazo de compañero'],
  missing_mark: ['Olvidó marcar', 'Falla del biométrico'],
}

function seedMonth(rnd: () => number, locationId: string, year: number, month: number): ScheduleChange[] {
  const workers = peopleTable.all().filter((p) => p.role === 'operativo' && p.location_id === locationId)
  const rows: ScheduleChange[] = []
  const total = Math.min(36, workers.length * 2)
  for (let i = 0; i < total; i++) {
    const worker = workers[Math.floor(rnd() * workers.length)]!
    const day = 1 + Math.floor(rnd() * daysInMonth(year, month))
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const type = CHANGE_TYPES[Math.floor(rnd() * CHANGE_TYPES.length)]!
    const night = rnd() < 0.15
    const assigned = night ? '19:00 - 03:00' : rnd() < 0.5 ? '08:00 - 16:00' : '08:00 - 12:00 / 14:00 - 18:00'
    const late = 8 * 60 + 5 + Math.floor(rnd() * 50)
    const entry = type === 'absence' ? null : night ? '19:02' : type === 'late' ? `0${Math.floor(late / 60)}:${String(late % 60).padStart(2, '0')}` : '07:5' + Math.floor(rnd() * 10)
    const exit = type === 'absence' || type === 'missing_mark' ? null : night ? '03:05' : type === 'early_exit' ? '15:10' : type === 'overtime' ? '19:30' : '16:0' + Math.floor(rnd() * 10)
    rnd() // keeps the seeded sequence (and so the demo rows) identical to Milestone 2
    rows.push({
      id: uid(),
      location_id: locationId,
      employee_id: worker.id,
      date,
      workday: night ? 'night' : assigned.includes('/') ? 'mixed' : 'day',
      bio_entry_time: entry,
      bio_exit_date: exit ? (night ? addDays(date, 1) : date) : null,
      bio_exit_time: exit,
      assigned,
      type,
      reason: REASONS[type][Math.floor(rnd() * REASONS[type].length)]!,
      attachment: rnd() < 0.35 ? { name: `respaldo-${day}.pdf`, size: 120_000, uploaded_at: new Date().toISOString() } : null,
      status: DEFAULT_CHANGE_STATUS,
      adjustment: null,
      decided_at: null,
    })
  }
  return rows
}

// "-v2": Milestone 2 stored pending/approved/rejected. A new key reseeds the demo novedades with the
// colour statuses instead of carrying statuses that no longer exist.
export const changesTable = createTable<ScheduleChange>('schedule-changes-v2', () => {
  const rnd = seeded(77)
  const now = new Date()
  const months = [-1, 0, 1].map((offset) => new Date(now.getFullYear(), now.getMonth() + offset, 1))
  return locationsTable
    .all()
    .flatMap((loc) => months.flatMap((m) => seedMonth(rnd, loc.id, m.getFullYear(), m.getMonth() + 1)))
})
const periodsTable = createTable<Period>('periods', () => [])

function filtered(filters: ChangeFilters) {
  const weekSet = filters.week ? new Set(weekDays(filters.week)) : null
  return changesTable
    .all()
    .filter(
      (c) =>
        c.location_id === filters.location_id &&
        c.date.startsWith(filters.month) &&
        (!weekSet || weekSet.has(c.date)) &&
        (!filters.day || c.date === filters.day) &&
        (!filters.employee_id || c.employee_id === filters.employee_id) &&
        (!filters.type || c.type === filters.type) &&
        (!filters.status || c.status === filters.status),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.employee_id.localeCompare(b.employee_id))
}

const getPeriod = (locationId: string, month: string): Period =>
  periodsTable.all().find((p) => p.location_id === locationId && p.month === month) ?? { location_id: locationId, month, closed_at: null }

function assertOpen(change: Pick<ScheduleChange, 'location_id' | 'date'>) {
  if (getPeriod(change.location_id, change.date.slice(0, 7)).closed_at) throw conflict('El período está cerrado. No se pueden modificar sus novedades.')
}

const MAX_ATTACHMENT = 5 * 1024 * 1024
const ATTACHMENT_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp']

export const changesService: ChangesService = {
  async list(filters, page, pageSize) {
    await delay()
    return paginate(filtered(filters), page, pageSize)
  },
  async all(filters) {
    await delay()
    return filtered(filters)
  },
  async setStatus(ids, status) {
    await delay()
    const set = new Set(ids)
    const rows = changesTable.all()
    rows.filter((c) => set.has(c.id)).forEach(assertOpen)
    const now = new Date().toISOString()
    changesTable.replace(rows.map((c) => (set.has(c.id) ? { ...c, status, decided_at: now } : c)))
    return { updated: set.size }
  },
  async adjust(id, input, by) {
    await delay()
    const change = changesTable.all().find((c) => c.id === id)
    if (!change) throw notFound('Novedad')
    assertOpen(change)
    if (!input.note.trim()) throw invalid('Indica el motivo del ajuste.')
    const updated: ScheduleChange = {
      ...change,
      // The status is kept: no colour has a defined meaning yet, so a correction does not change it.
      adjustment: { ...input, note: input.note.trim(), adjusted_at: new Date().toISOString(), adjusted_by: by },
    }
    changesTable.update((rows) => rows.map((c) => (c.id === id ? updated : c)))
    return updated
  },
  async attach(id, file) {
    await delay(600)
    const change = changesTable.all().find((c) => c.id === id)
    if (!change) throw notFound('Novedad')
    assertOpen(change)
    if (file.size > MAX_ATTACHMENT) throw invalid('El respaldo supera el tamaño máximo de 5 MB.')
    if (!ATTACHMENT_TYPES.includes(file.type)) throw invalid('El respaldo debe ser PDF o imagen (PNG, JPG, WebP).')
    const attachment: Attachment = { name: file.name.slice(0, 120), size: file.size, uploaded_at: new Date().toISOString() }
    const updated = { ...change, attachment }
    changesTable.update((rows) => rows.map((c) => (c.id === id ? updated : c)))
    return updated
  },
  async period(locationId, month) {
    await delay(120)
    return getPeriod(locationId, month)
  },
  async closePeriod(locationId, month) {
    await delay()
    // No colour means "pending" yet, so closing does not depend on the statuses. Add a rule here once the
    // client defines which colours must be resolved before a period can close.
    const period: Period = { location_id: locationId, month, closed_at: new Date().toISOString() }
    periodsTable.update((rows) => [...rows.filter((p) => !(p.location_id === locationId && p.month === month)), period])
    return period
  },
  async import(locationId, rows) {
    await delay(500)
    const people = new Map(peopleTable.all().map((p) => [p.cedula, p]))
    const all = changesTable.all()
    let created = 0
    let updated = 0
    const errors: string[] = []
    rows.forEach((row, i) => {
      const person = people.get(row.cedula)
      if (!person) return errors.push(`${i + 2}: cédula ${row.cedula}`)
      if (getPeriod(locationId, row.date.slice(0, 7)).closed_at) return errors.push(`${i + 2}: período cerrado`)
      const existing = all.find((c) => c.location_id === locationId && c.employee_id === person.id && c.date === row.date && c.type === row.type)
      const values = {
        reason: row.reason,
        bio_entry_time: row.bio_entry_time,
        bio_exit_date: row.bio_exit_date,
        bio_exit_time: row.bio_exit_time,
        assigned: row.assigned,
      }
      if (existing) {
        Object.assign(existing, values, row.status && row.status !== existing.status ? { status: row.status, decided_at: new Date().toISOString() } : {})
        updated++
      } else {
        all.push({
          id: uid(),
          location_id: locationId,
          employee_id: person.id,
          date: row.date,
          workday: row.assigned.includes('/') ? 'mixed' : 'day',
          type: row.type,
          attachment: null,
          status: row.status ?? DEFAULT_CHANGE_STATUS,
          adjustment: null,
          decided_at: null,
          ...values,
        })
        created++
      }
    })
    changesTable.replace(all)
    return { created, updated, errors }
  },
}
