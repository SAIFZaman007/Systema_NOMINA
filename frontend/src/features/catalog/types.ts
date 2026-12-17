/** Master data shared by every module: locations (locales), cost centres and people. */

export interface Location {
  id: string
  name: string
  /** "Centros de Costo" tab: the cost center this local maps to (null / missing = not assigned yet). */
  cost_center_id?: string | null
}

export interface CostCenter {
  id: string
  code: string
  name: string
  iess_code: string
  is_active: boolean
}

export const ROLES = ['admin', 'th', 'operativo'] as const
export type Role = (typeof ROLES)[number]

/**
 * A person registered in the system (the "Usuarios" module). Operativo users are the workers that
 * appear in schedules, novedades and payroll; admin/th users can also sign in to the portal.
 */
export interface Person {
  id: string
  first_name: string
  last_name: string
  cedula: string
  email: string | null
  role: Role
  hire_date: string
  location_id: string
  department: string
  cost_center_id: string
  salary: number
  is_active: boolean
}

export const fullName = (p: Pick<Person, 'first_name' | 'last_name'>) => `${p.first_name} ${p.last_name}`
