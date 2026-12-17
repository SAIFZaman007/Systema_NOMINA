/** Seeded demo data shared by the mock services. Replaced by the real API in Milestone 3. */
import { createTable, seeded, uid } from '../../lib/mock'
import { withCheckDigit } from './cedula'
import type { CostCenter, Location, Person, Role } from './types'

export const locationsTable = createTable<Location>('locations', () => [
  { id: 'loc-pl-toros', name: 'PL Toros', cost_center_id: 'cc-ops' },
  { id: 'loc-scala', name: 'Scala', cost_center_id: 'cc-service' },
  { id: 'loc-matriz', name: 'Matriz', cost_center_id: 'cc-admin' },
])

export const costCentersTable = createTable<CostCenter>('cost-centers', () => [
  { id: 'cc-ops', code: 'CC-100', name: 'Operaciones', iess_code: 'IESS-01', is_active: true },
  { id: 'cc-kitchen', code: 'CC-200', name: 'Cocina', iess_code: 'IESS-01', is_active: true },
  { id: 'cc-service', code: 'CC-300', name: 'Servicio', iess_code: 'IESS-02', is_active: true },
  { id: 'cc-admin', code: 'CC-900', name: 'Administración', iess_code: 'IESS-03', is_active: true },
])

const FIRST = ['Juan', 'José', 'María', 'Ana', 'Luis', 'Carlos', 'Lucía', 'Andrea', 'Diego', 'Sofía', 'Pedro', 'Valeria', 'Jorge', 'Camila', 'Miguel', 'Daniela', 'Andrés', 'Gabriela', 'Fernando', 'Paola']
const LAST = ['Pérez', 'García', 'Rodríguez', 'Mora', 'Vera', 'Torres', 'Castillo', 'Zambrano', 'Morales', 'Cevallos', 'Herrera', 'Jaramillo', 'Salazar', 'Paredes', 'Guerrero', 'Andrade', 'Ortiz', 'Vásquez']
const DEPARTMENTS: Record<string, string> = {
  'cc-ops': 'Operaciones',
  'cc-kitchen': 'Cocina',
  'cc-service': 'Servicio',
  'cc-admin': 'Talento Humano',
}

export const peopleTable = createTable<Person>('people', () => {
  const rnd = seeded(20260105)
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]!
  const locations = ['loc-pl-toros', 'loc-scala', 'loc-matriz']
  const centers = ['cc-ops', 'cc-kitchen', 'cc-service']
  const people: Person[] = []
  for (let i = 0; i < 54; i++) {
    const role: Role = i === 0 ? 'admin' : i < 4 ? 'th' : 'operativo'
    const cost_center_id = role === 'operativo' ? pick(centers) : 'cc-admin'
    const first = pick(FIRST)
    const last = `${pick(LAST)} ${pick(LAST)}`
    const nine = `${String(1 + Math.floor(rnd() * 24)).padStart(2, '0')}${Math.floor(rnd() * 6)}${String(Math.floor(rnd() * 1e6)).padStart(6, '0')}`
    const year = 2012 + Math.floor(rnd() * 14)
    people.push({
      id: uid(),
      first_name: first,
      last_name: last,
      cedula: withCheckDigit(nine),
      email: role === 'operativo' && i % 5 === 0 ? null : `${first[0]}${last.split(' ')[0]}${i}`.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase() + '@empresa.ec',
      role,
      hire_date: `${year}-${String(1 + Math.floor(rnd() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}`,
      location_id: locations[i % locations.length]!,
      department: DEPARTMENTS[cost_center_id]!,
      cost_center_id,
      salary: role === 'operativo' ? 482 + Math.round(rnd() * 30) * 10 : 900 + Math.round(rnd() * 20) * 50,
      is_active: i % 17 !== 16,
    })
  }
  return people
})
