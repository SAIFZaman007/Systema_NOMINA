import i18n from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'

import es from '../../i18n/es'
import { emptyLaborData, type Person } from '../catalog/types'
import { profileRows } from './profileExport'

// Synthetic person (invented data).
const person: Person = {
  id: 'p1',
  first_name: 'Ana',
  last_name: 'Demo',
  cedula: '1710034065',
  email: null,
  role: 'operativo',
  hire_date: '2020-03-01',
  location_id: 'loc-1',
  department: 'Cocina',
  cost_center_id: 'cc-1',
  salary: 482,
  is_active: true,
  phone: null,
  leave_date: null,
  external_id: '1001',
  labor: { ...emptyLaborData(), emergency_contact_relationship: 'father', spouse_works: false, children_count: 1 },
  children: [{ id: 'c1', name: 'Hijo Demo', birth_date: '2019-01-15', birth_certificate: { name: 'acta.pdf', size: 1, uploaded_at: '', url: null } }],
  documents: [{ id: 'd1', name: 'contrato.pdf', size: 1, uploaded_at: '', url: null }],
}

beforeAll(async () => {
  await i18n.init({ lng: 'es', resources: { es: { translation: es } } })
})

describe('profileRows', () => {
  it('uses the form labels, option labels and lists children and files', () => {
    const rows = Object.fromEntries(profileRows(person, i18n.t))
    expect(rows['Nombres Usuario']).toBe('Ana')
    expect(rows['Parentesco']).toBe('Padre')
    expect(rows['Trabajo Cónyuge']).toBe('No')
    expect(rows['Correo Electrónico']).toBe('')
    expect(rows['Nombre Hijo - 1']).toBe('Hijo Demo')
    expect(rows['Acta de nacimiento Hijo - 1']).toBe('acta.pdf')
    expect(rows['Archivos del Usuario']).toBe('contrato.pdf')
  })
})
