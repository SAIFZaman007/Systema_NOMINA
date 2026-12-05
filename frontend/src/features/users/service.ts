import { conflict, delay, invalid, normalize, notFound, paginate, uid, type Page } from '../../lib/mock'
import { isValidCedula } from '../catalog/cedula'
import { peopleTable } from '../catalog/mockDb'
import type { Person, Role } from '../catalog/types'

export interface UserFilters {
  search?: string
  role?: Role
}

export type PersonInput = Omit<Person, 'id'>

/**
 * Usuarios. Milestone 3 endpoints: GET/POST /people · PATCH/DELETE /people/{id} ·
 * POST /people/bulk-delete · POST /people/sync (HR / biometric source).
 */
export interface UsersService {
  list(page: number, pageSize: number, filters: UserFilters): Promise<Page<Person>>
  all(filters: UserFilters): Promise<Person[]>
  create(input: PersonInput): Promise<Person>
  update(id: string, input: PersonInput): Promise<Person>
  remove(ids: string[]): Promise<{ deleted: number }>
  sync(): Promise<{ synced_at: string }>
}

function matches(p: Person, filters: UserFilters) {
  if (filters.role && p.role !== filters.role) return false
  if (!filters.search) return true
  const q = normalize(filters.search)
  return normalize(`${p.first_name} ${p.last_name} ${p.cedula} ${p.email ?? ''}`).includes(q)
}

function validate(input: PersonInput, id?: string) {
  if (!isValidCedula(input.cedula)) throw invalid('La cédula no es válida.')
  const rows = peopleTable.all()
  if (rows.some((p) => p.id !== id && p.cedula === input.cedula)) throw conflict('Ya existe un usuario con esa cédula.')
  if (input.email && rows.some((p) => p.id !== id && p.email?.toLowerCase() === input.email!.toLowerCase()))
    throw conflict('Ya existe un usuario con ese correo.')
  if (input.role !== 'operativo' && !input.email) throw invalid('Los usuarios Admin y TH necesitan un correo para ingresar.')
}

const sortRows = (rows: Person[]) =>
  rows.sort((a, b) => a.first_name.localeCompare(b.first_name, 'es') || a.last_name.localeCompare(b.last_name, 'es'))

export const usersService: UsersService = {
  async list(page, pageSize, filters) {
    await delay()
    return paginate(sortRows(peopleTable.all().filter((p) => matches(p, filters))), page, pageSize)
  },
  async all(filters) {
    await delay()
    return sortRows(peopleTable.all().filter((p) => matches(p, filters)))
  },
  async create(input) {
    await delay()
    validate(input)
    const created: Person = { ...input, id: uid() }
    peopleTable.update((rows) => [...rows, created])
    return created
  },
  async update(id, input) {
    await delay()
    if (!peopleTable.all().some((p) => p.id === id)) throw notFound('Usuario')
    validate(input, id)
    const updated: Person = { ...input, id }
    peopleTable.update((rows) => rows.map((p) => (p.id === id ? updated : p)))
    return updated
  },
  async remove(ids) {
    await delay()
    const set = new Set(ids)
    const rows = peopleTable.all()
    const admins = rows.filter((p) => p.role === 'admin')
    if (admins.length > 0 && admins.every((a) => set.has(a.id))) throw conflict('Debe quedar al menos un usuario Admin.')
    peopleTable.replace(rows.filter((p) => !set.has(p.id)))
    return { deleted: rows.length - peopleTable.all().length }
  },
  async sync() {
    await delay(900)
    return { synced_at: new Date().toISOString() }
  },
}
