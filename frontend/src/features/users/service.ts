import { conflict, delay, invalid, normalize, notFound, paginate, uid, type Page } from '../../lib/mock'
import { isValidCedula } from '../catalog/cedula'
import { peopleTable } from '../catalog/mockDb'
import { withProfileDefaults, type Person, type Role, type StoredDocument } from '../catalog/types'
import { MAX_PERSON_DOCUMENTS } from './options'
import { isAllowedDocument, isValidAccountNumber, isValidPhone } from './validation'

export interface UserFilters {
  search?: string
  role?: Role
}

export type PersonInput = Omit<Person, 'id'>

/**
 * Result of "Sincronizar Datos". The company's other database is the source; people are matched by
 * `external_id` (Miro foreign_id). People without it are reported, never guessed by name or cédula.
 */
export interface SyncResult {
  synced_at: string
  /** People found in the source by their external_id. */
  matched: number
  /** Matched people whose data changed. */
  updated: number
  /** People created from source records with no match here. */
  created: number
  /** People here with no external_id: not synced until TH links them. */
  unlinked: number
  /** external_ids not found in the source (left unchanged). */
  missing: string[]
}

/**
 * Usuarios. Milestone 3 endpoints: GET/POST /people · PATCH/DELETE /people/{id} ·
 * POST /people/bulk-delete · POST /people/sync (company database, matched by external_id) ·
 * POST /people/documents (multipart, birth certificates and person files; private Cloudinary delivery).
 * `labor`, `children` and `documents` travel inside the person (Miro Employee_labor_data, Sons / Employee_sons).
 */
export interface UsersService {
  list(page: number, pageSize: number, filters: UserFilters): Promise<Page<Person>>
  all(filters: UserFilters): Promise<Person[]>
  create(input: PersonInput): Promise<Person>
  update(id: string, input: PersonInput): Promise<Person>
  remove(ids: string[]): Promise<{ deleted: number }>
  sync(): Promise<SyncResult>
  /** Stores a personal document (acta de nacimiento or a person file) and returns its reference. */
  uploadDocument(file: File): Promise<StoredDocument>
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
  if (input.external_id && rows.some((p) => p.id !== id && p.external_id === input.external_id))
    throw conflict('Ya existe un usuario con ese ID externo.')
  if (input.email && rows.some((p) => p.id !== id && p.email?.toLowerCase() === input.email!.toLowerCase()))
    throw conflict('Ya existe un usuario con ese correo.')
  if (input.role !== 'operativo' && !input.email) throw invalid('Los usuarios Admin y TH necesitan un correo para ingresar.')
  if (input.leave_date && input.leave_date < input.hire_date) throw invalid('La fecha de salida no puede ser anterior a la de ingreso.')
  const l = input.labor
  for (const phone of [input.phone, l.emergency_contact_phone]) if (phone && !isValidPhone(phone)) throw invalid('El teléfono no es válido.')
  if (l.bank_account_number && !isValidAccountNumber(l.bank_account_number)) throw invalid('El número de cuenta no es válido.')
  const bank = [l.bank_name, l.bank_account_type, l.bank_account_number]
  if (bank.some(Boolean) && !bank.every(Boolean)) throw invalid('Completa banco, tipo y número de cuenta.')
  if (l.children_count < input.children.length) throw invalid('El número de hijos no puede ser menor que los hijos registrados.')
  if (input.documents.length > MAX_PERSON_DOCUMENTS) throw invalid(`Máximo ${MAX_PERSON_DOCUMENTS} archivos por usuario.`)
}

const sortRows = (rows: Person[]) =>
  rows.sort((a, b) => a.first_name.localeCompare(b.first_name, 'es') || a.last_name.localeCompare(b.last_name, 'es'))

export const usersService: UsersService = {
  async list(page, pageSize, filters) {
    await delay()
    return paginate(sortRows(peopleTable.all().map(withProfileDefaults).filter((p) => matches(p, filters))), page, pageSize)
  },
  async all(filters) {
    await delay()
    return sortRows(peopleTable.all().map(withProfileDefaults).filter((p) => matches(p, filters)))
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
    // Demo: there is no company database yet, so every linked person counts as matched and unchanged.
    // Milestone 3 replaces this with the real source (see README › Sincronizar Datos).
    const rows = peopleTable.all()
    const matched = rows.filter((p) => p.external_id).length
    return { synced_at: new Date().toISOString(), matched, updated: 0, created: 0, unlinked: rows.length - matched, missing: [] }
  },
  async uploadDocument(file) {
    await delay(500)
    if (!isAllowedDocument(file)) throw invalid('El archivo debe ser PDF o imagen (PNG, JPG, WebP) de hasta 5 MB.')
    // The mock keeps only the metadata: personal documents never go to browser storage.
    return { name: file.name.slice(0, 120), size: file.size, uploaded_at: new Date().toISOString(), url: null }
  },
}
