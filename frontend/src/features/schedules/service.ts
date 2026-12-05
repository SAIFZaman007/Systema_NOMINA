import { conflict, createTable, delay, invalid } from '../../lib/mock'
import { addDays, weekDays } from '../../lib/dates'
import { peopleTable } from '../catalog/mockDb'
import { applyChanges } from './logic'
import { isEmpty, type Assignment, type CellChange, type ScheduleWeek, type WeekRef } from './types'

/** Saved "horario fijo" of one worker: Monday..Sunday. */
interface FixedTemplate {
  employee_id: string
  days: (Assignment | null)[]
}

/**
 * Asignar Horarios. Milestone 3 endpoints (all scoped to /locations/{id}/weeks/{week_start}):
 *   GET · PATCH /cells · POST /rows · DELETE /rows · PUT /rows/{employee_id} · POST /fixed/apply ·
 *   POST /fixed/save · POST /copy-from-employee · POST /copy-previous · DELETE /cells · POST /publish · POST /approve
 */
export interface SchedulesService {
  week(ref: WeekRef): Promise<ScheduleWeek>
  setCells(ref: WeekRef, changes: CellChange[]): Promise<ScheduleWeek>
  addRows(ref: WeekRef, employeeIds: string[]): Promise<ScheduleWeek>
  removeRows(ref: WeekRef, employeeIds: string[]): Promise<ScheduleWeek>
  replaceRow(ref: WeekRef, fromId: string, toId: string): Promise<ScheduleWeek>
  saveFixed(ref: WeekRef): Promise<{ saved: number }>
  applyFixed(ref: WeekRef): Promise<ScheduleWeek & { applied: number }>
  copyFromEmployee(ref: WeekRef, sourceId: string, targetIds: string[]): Promise<ScheduleWeek>
  copyPreviousWeek(ref: WeekRef): Promise<ScheduleWeek>
  clear(ref: WeekRef): Promise<ScheduleWeek>
  publish(ref: WeekRef): Promise<ScheduleWeek>
  approve(ref: WeekRef): Promise<ScheduleWeek>
}

const weeksTable = createTable<ScheduleWeek>('schedule-weeks', () => [])
const fixedTable = createTable<FixedTemplate>('schedule-fixed', () => [])

const same = (w: ScheduleWeek, ref: WeekRef) => w.location_id === ref.location_id && w.week_start === ref.week_start

function load(ref: WeekRef): ScheduleWeek {
  const existing = weeksTable.all().find((w) => same(w, ref))
  if (existing) return existing
  // A new week starts with every active operativo worker of the location.
  const employee_ids = peopleTable
    .all()
    .filter((p) => p.is_active && p.role === 'operativo' && p.location_id === ref.location_id)
    .sort((a, b) => a.first_name.localeCompare(b.first_name, 'es'))
    .map((p) => p.id)
  return { ...ref, status: 'draft', employee_ids, cells: {}, updated_at: new Date().toISOString(), published_at: null, approved_at: null }
}

function save(week: ScheduleWeek): ScheduleWeek {
  const next = { ...week, updated_at: new Date().toISOString() }
  weeksTable.update((rows) => [...rows.filter((w) => !same(w, next)), next])
  return next
}

function editable(ref: WeekRef) {
  const week = load(ref)
  if (week.status === 'approved') throw conflict('La semana está aprobada y ya no se puede modificar.')
  return week
}

const changesFor = (week: ScheduleWeek, employeeId: string, values: (Assignment | null)[]): CellChange[] =>
  weekDays(week.week_start).map((date, i) => ({ employee_id: employeeId, date, value: values[i] ?? null }))

export const schedulesService: SchedulesService = {
  async week(ref) {
    await delay()
    return load(ref)
  },
  async setCells(ref, changes) {
    await delay(160)
    const week = editable(ref)
    const days = new Set(weekDays(week.week_start))
    if (changes.some((c) => !days.has(c.date) || !week.employee_ids.includes(c.employee_id)))
      throw invalid('Hay celdas fuera de la semana o de la lista de trabajadores.')
    return save(applyChanges(week, changes))
  },
  async addRows(ref, employeeIds) {
    await delay()
    const week = editable(ref)
    return save({ ...week, employee_ids: [...week.employee_ids, ...employeeIds.filter((id) => !week.employee_ids.includes(id))] })
  },
  async removeRows(ref, employeeIds) {
    await delay()
    const week = editable(ref)
    const cells = { ...week.cells }
    employeeIds.forEach((id) => delete cells[id])
    return save({ ...week, cells, employee_ids: week.employee_ids.filter((id) => !employeeIds.includes(id)) })
  },
  async replaceRow(ref, fromId, toId) {
    await delay()
    const week = editable(ref)
    if (week.employee_ids.includes(toId)) throw conflict('Ese trabajador ya está en la semana.')
    const cells = { ...week.cells }
    if (cells[fromId]) cells[toId] = cells[fromId]!
    delete cells[fromId]
    return save({ ...week, cells, employee_ids: week.employee_ids.map((id) => (id === fromId ? toId : id)) })
  },
  async saveFixed(ref) {
    await delay()
    const week = load(ref)
    const days = weekDays(week.week_start)
    const templates = week.employee_ids.map((employee_id) => ({
      employee_id,
      days: days.map((d) => week.cells[employee_id]?.[d] ?? null),
    }))
    fixedTable.update((rows) => [...rows.filter((r) => !week.employee_ids.includes(r.employee_id)), ...templates])
    return { saved: templates.length }
  },
  async applyFixed(ref) {
    await delay()
    const week = editable(ref)
    const templates = new Map(fixedTable.all().map((t) => [t.employee_id, t]))
    const changes = week.employee_ids.flatMap((id) => {
      const template = templates.get(id)
      return template ? changesFor(week, id, template.days) : []
    })
    return { ...save(applyChanges(week, changes)), applied: changes.length / 7 }
  },
  async copyFromEmployee(ref, sourceId, targetIds) {
    await delay()
    const week = editable(ref)
    const days = weekDays(week.week_start)
    const source = days.map((d) => week.cells[sourceId]?.[d] ?? null)
    return save(applyChanges(week, targetIds.filter((id) => id !== sourceId).flatMap((id) => changesFor(week, id, source))))
  },
  async copyPreviousWeek(ref) {
    await delay()
    const week = editable(ref)
    const previous = weeksTable.all().find((w) => same(w, { ...ref, week_start: addDays(ref.week_start, -7) }))
    if (!previous || Object.values(previous.cells).every((row) => Object.values(row).every(isEmpty)))
      throw conflict('La semana anterior no tiene horarios para copiar.')
    const prevDays = weekDays(previous.week_start)
    const employee_ids = [...week.employee_ids, ...previous.employee_ids.filter((id) => !week.employee_ids.includes(id))]
    const changes = employee_ids.flatMap((id) => changesFor(week, id, prevDays.map((d) => previous.cells[id]?.[d] ?? null)))
    return save(applyChanges({ ...week, employee_ids }, changes))
  },
  async clear(ref) {
    await delay()
    const week = editable(ref)
    return save({ ...week, cells: {}, status: 'draft', published_at: null })
  },
  async publish(ref) {
    await delay()
    const week = editable(ref)
    if (Object.values(week.cells).every((row) => Object.values(row).every(isEmpty)))
      throw conflict('Asigna al menos un horario antes de publicar.')
    return save({ ...week, status: 'published', published_at: new Date().toISOString() })
  },
  async approve(ref) {
    await delay()
    const week = editable(ref)
    if (week.status !== 'published') throw conflict('Publica la semana antes de aprobarla.')
    return save({ ...week, status: 'approved', approved_at: new Date().toISOString() })
  },
}
