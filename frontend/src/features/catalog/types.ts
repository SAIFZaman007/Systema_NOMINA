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
  /** Miro Employees.phone_number. */
  phone: string | null
  /** Miro Employees.leave_date (fecha de salida). */
  leave_date: string | null
  /**
   * Miro Employees.foreign_id: the employee's id in the company's other database (client, Dec 16 2026).
   * "Sincronizar Datos" matches people by this key; unique when set.
   */
  external_id: string | null
  /** Miro Employee_labor_data (one per person). Sensitive: shown and edited by admins only, never logged. */
  labor: EmployeeLaborData
  /** Miro Sons / Employee_sons. */
  children: Child[]
  /** Files uploaded with "Cargar Archivos" in Edición de Usuarios (Figma design). */
  documents: PersonDocument[]
}

/** A file kept by the API (Cloudinary in Milestone 3). The mock only keeps the metadata, never the file. */
export interface StoredDocument {
  name: string
  size: number
  uploaded_at: string
  url: string | null
}

/** A file attached to a person ("Cargar Archivos"). */
export interface PersonDocument extends StoredDocument {
  id: string
}

/** Miro Employee_labor_data. Column names in comments; option codes in features/users/options.ts. */
export interface EmployeeLaborData {
  disability: boolean // discapacidad
  blood_type: string | null // tipo_sangre
  birth_date: string | null // fecha_nacimiento
  birth_country: string | null // pais_nacimiento
  birth_city: string | null // ciudad_nacimiento
  home_address: string | null // dir_domicilio
  home_city: string | null // ciudad_domicilio
  home_country: string | null // pais_domicilio
  bank_name: string | null // banco_pago
  bank_account_number: string | null // num_cuenta_pago
  bank_account_type: string | null // tipo_cuenta_pago
  education_level: string | null // nivel_instruccion
  degree_title: string | null // titulo_estudio
  marital_status: string | null // estado_civil
  emergency_contact_name: string | null // nombre_cont_emer
  emergency_contact_relationship: string | null // relacion_cont_emer
  emergency_contact_phone: string | null // telf_cont_emer
  spouse_name: string | null // nombre_conyugue
  spouse_works: boolean | null // Figma "Trabajo Cónyuge" (not in Miro)
  spouse_employer: string | null // empresa_conyugue
  spouse_position: string | null // cargo_conyugue
  children_count: number // num_hijos
}

/** Miro Sons (linked to the employee through Employee_sons). */
export interface Child {
  id: string
  name: string // son_name
  birth_date: string // fecha_nacimiento
  birth_certificate: StoredDocument | null // acta_nacimiento_file
}

export const emptyLaborData = (): EmployeeLaborData => ({
  disability: false,
  blood_type: null,
  birth_date: null,
  birth_country: null,
  birth_city: null,
  home_address: null,
  home_city: null,
  home_country: null,
  bank_name: null,
  bank_account_number: null,
  bank_account_type: null,
  education_level: null,
  degree_title: null,
  marital_status: null,
  emergency_contact_name: null,
  emergency_contact_relationship: null,
  emergency_contact_phone: null,
  spouse_name: null,
  spouse_works: null,
  spouse_employer: null,
  spouse_position: null,
  children_count: 0,
})

/** Fills the fields added in Dec 2026, so demo data saved by an older build still opens. */
export const withProfileDefaults = (p: Person): Person => ({
  ...p,
  phone: p.phone ?? null,
  leave_date: p.leave_date ?? null,
  external_id: p.external_id ?? null,
  labor: { ...emptyLaborData(), ...p.labor },
  children: p.children ?? [],
  documents: p.documents ?? [],
})

export const fullName = (p: Pick<Person, 'first_name' | 'last_name'>) => `${p.first_name} ${p.last_name}`
