/**
 * Validation for the Usuarios form, shared by the dialog and the mock service (the API must check
 * the same rules again in Milestone 3). Lengths follow the varchar sizes of the client's Miro diagram.
 */
import { z } from 'zod'

import { todayIso } from '../../lib/dates'
import { uid } from '../../lib/mock'
import { isValidCedula } from '../catalog/cedula'
import { emptyLaborData, ROLES, type Child, type EmployeeLaborData, type Person } from '../catalog/types'
import {
  ACCOUNT_TYPES,
  BLOOD_TYPES,
  DOCUMENT_TYPES,
  EDUCATION_LEVELS,
  MARITAL_STATUSES,
  MAX_CHILDREN,
  MAX_DOCUMENT_BYTES,
  MAX_PERSON_DOCUMENTS,
  RELATIONSHIPS,
  YES_NO,
} from './options'

/** Phone numbers: Ecuador national (09XXXXXXXX mobile, 0[2-7]XXXXXXX landline) or international +<7–15 digits>. */
export function isValidPhone(value: string): boolean {
  const raw = value.trim()
  if (!/^\+?[\d\s().-]+$/.test(raw)) return false
  const digits = raw.replace(/\D/g, '')
  if (raw.startsWith('+')) return digits.length >= 7 && digits.length <= 15
  if (/^09/.test(digits)) return digits.length === 10
  if (/^0[2-7]/.test(digits)) return digits.length === 9
  return false
}

/** Bank account numbers are stored as digits only (spaces and dashes are removed). */
export const normalizeAccount = (value: string) => value.replace(/[\s-]/g, '')
export const isValidAccountNumber = (value: string) => /^\d{5,20}$/.test(normalizeAccount(value))

export const isAllowedDocument = (file: { type: string; size: number }) =>
  (DOCUMENT_TYPES as readonly string[]).includes(file.type) && file.size <= MAX_DOCUMENT_BYTES

const MIN_DATE = '1900-01-01'
const req = { error: 'common.required' } as const
/** Optional free text: '' means empty. */
const text = (max: number) => z.string().trim().max(max, { error: 'users.form.tooLong' })
/** Optional select: '' or one of the codes. */
const choice = <T extends readonly [string, ...string[]]>(codes: T) => z.union([z.literal(''), z.enum(codes)])
const pastDate = z.union([
  z.literal(''),
  z.iso.date().refine((d) => d >= MIN_DATE && d <= todayIso(), { error: 'users.form.dateNotPast' }),
])

const documentSchema = z.object({ name: z.string(), size: z.number(), uploaded_at: z.string(), url: z.string().nullable() })
const personDocumentSchema = documentSchema.extend({ id: z.string() })

const childSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1, req).max(100, { error: 'users.form.tooLong' }),
  birth_date: z.iso.date(req).refine((d) => d >= MIN_DATE && d <= todayIso(), { error: 'users.form.dateNotPast' }),
  birth_certificate: documentSchema.nullable(),
})

const laborSchema = z.object({
  disability: z.boolean(),
  blood_type: choice(BLOOD_TYPES),
  birth_date: pastDate,
  birth_country: text(100),
  birth_city: text(100),
  home_address: text(255),
  home_city: text(100),
  home_country: text(100),
  bank_name: text(100),
  bank_account_number: z
    .string()
    .trim()
    .refine((v) => v === '' || isValidAccountNumber(v), { error: 'users.form.accountInvalid' }),
  bank_account_type: choice(ACCOUNT_TYPES),
  education_level: choice(EDUCATION_LEVELS),
  degree_title: text(50),
  marital_status: choice(MARITAL_STATUSES),
  emergency_contact_name: text(50),
  emergency_contact_relationship: choice(RELATIONSHIPS),
  emergency_contact_phone: z
    .string()
    .trim()
    .max(20, { error: 'users.form.tooLong' })
    .refine((v) => v === '' || isValidPhone(v), { error: 'users.form.phoneInvalid' }),
  spouse_name: text(50),
  spouse_works: choice(YES_NO),
  spouse_employer: text(50),
  spouse_position: text(50),
  children_count: z.coerce.number<string>({ error: 'users.form.countInvalid' }).int({ error: 'users.form.countInvalid' }).min(0, { error: 'users.form.countInvalid' }).max(MAX_CHILDREN, { error: 'users.form.countInvalid' }),
})

export const userSchema = z
  .object({
    first_name: z.string().trim().min(1, req).max(50, { error: 'users.form.tooLong' }),
    last_name: z.string().trim().min(1, req).max(50, { error: 'users.form.tooLong' }),
    cedula: z.string().trim().refine(isValidCedula, { error: 'users.form.cedulaInvalid' }),
    email: z.union([z.literal(''), z.email({ error: 'auth.emailInvalid' }).max(100, { error: 'users.form.tooLong' })]),
    phone: z
      .string()
      .trim()
      .max(20, { error: 'users.form.tooLong' })
      .refine((v) => v === '' || isValidPhone(v), { error: 'users.form.phoneInvalid' }),
    role: z.enum(ROLES),
    external_id: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\d{1,9}$/.test(v), { error: 'users.form.externalIdInvalid' }),
    hire_date: z.iso.date(req).refine((d) => d <= todayIso(), { error: 'users.form.hireFuture' }),
    leave_date: z.union([z.literal(''), z.iso.date()]),
    location_id: z.string().min(1, req),
    department: z.string().trim().min(1, req).max(80, { error: 'users.form.tooLong' }),
    cost_center_id: z.string().min(1, req),
    salary: z.coerce.number<string>({ error: 'users.form.salaryInvalid' }).min(0, { error: 'users.form.salaryInvalid' }).max(100_000, { error: 'users.form.salaryInvalid' }),
    is_active: z.boolean(),
    labor: laborSchema,
    children: z.array(childSchema).max(MAX_CHILDREN),
    documents: z.array(personDocumentSchema).max(MAX_PERSON_DOCUMENTS, { error: 'users.form.tooManyDocuments' }),
  })
  .superRefine((v, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message })
    if (v.role !== 'operativo' && !v.email) issue(['email'], 'users.form.emailRequired')
    if (v.leave_date && v.leave_date < v.hire_date) issue(['leave_date'], 'users.form.leaveBeforeHire')
    const l = v.labor
    if (l.birth_date && l.birth_date <= todayIso() && l.birth_date >= v.hire_date) issue(['labor', 'birth_date'], 'users.form.birthAfterHire')
    // Salary transfers need the three bank fields together.
    const bank = [['bank_name', l.bank_name], ['bank_account_type', l.bank_account_type], ['bank_account_number', l.bank_account_number]] as const
    if (bank.some(([, value]) => value)) for (const [key, value] of bank) if (!value) issue(['labor', key], 'users.form.bankIncomplete')
    // An emergency contact needs at least a name and a phone.
    const emergency = l.emergency_contact_name || l.emergency_contact_relationship || l.emergency_contact_phone
    if (emergency && !l.emergency_contact_name) issue(['labor', 'emergency_contact_name'], 'users.form.emergencyIncomplete')
    if (emergency && !l.emergency_contact_phone) issue(['labor', 'emergency_contact_phone'], 'users.form.emergencyIncomplete')
    // "Número de Hijos" drives one "Información de Hijo - N" block per child (Figma design).
    if (l.children_count !== v.children.length) issue(['labor', 'children_count'], 'users.form.countMismatch')
  })

export type UserFormIn = z.input<typeof userSchema>
export type UserFormOut = z.output<typeof userSchema>

const orEmpty = (v: string | null | undefined) => v ?? ''

/** A blank "Información de Hijo" block. */
export const emptyChild = (): UserFormIn['children'][number] => ({ id: uid(), name: '', birth_date: '', birth_certificate: null })

/** Saved relationship → select code. Free text saved before the list existed falls back to "other". */
function relationshipCode(value: string | null): UserFormIn['labor']['emergency_contact_relationship'] {
  if (!value) return ''
  return (RELATIONSHIPS as readonly string[]).includes(value) ? (value as (typeof RELATIONSHIPS)[number]) : 'other'
}

/** Person → form values. */
export function toFormValues(p: Person | null, today: string): UserFormIn {
  const labor: EmployeeLaborData = { ...emptyLaborData(), ...p?.labor }
  // A count above the registered children (older data) opens empty blocks to complete.
  const saved = (p?.children ?? []).map((c) => ({ ...c }))
  const children = [...saved, ...Array.from({ length: Math.max(0, Math.min(MAX_CHILDREN, labor.children_count) - saved.length) }, () => emptyChild())]
  return {
    first_name: p?.first_name ?? '',
    last_name: p?.last_name ?? '',
    cedula: p?.cedula ?? '',
    email: orEmpty(p?.email),
    phone: orEmpty(p?.phone),
    role: p?.role ?? 'operativo',
    external_id: orEmpty(p?.external_id),
    hire_date: p?.hire_date ?? today,
    leave_date: orEmpty(p?.leave_date),
    location_id: p?.location_id ?? '',
    department: p?.department ?? '',
    cost_center_id: p?.cost_center_id ?? '',
    salary: p ? String(p.salary) : '',
    is_active: p?.is_active ?? true,
    labor: {
      disability: labor.disability,
      blood_type: orEmpty(labor.blood_type) as UserFormIn['labor']['blood_type'],
      birth_date: orEmpty(labor.birth_date),
      birth_country: orEmpty(labor.birth_country),
      birth_city: orEmpty(labor.birth_city),
      home_address: orEmpty(labor.home_address),
      home_city: orEmpty(labor.home_city),
      home_country: orEmpty(labor.home_country),
      bank_name: orEmpty(labor.bank_name),
      bank_account_number: orEmpty(labor.bank_account_number),
      bank_account_type: orEmpty(labor.bank_account_type) as UserFormIn['labor']['bank_account_type'],
      education_level: orEmpty(labor.education_level) as UserFormIn['labor']['education_level'],
      degree_title: orEmpty(labor.degree_title),
      marital_status: orEmpty(labor.marital_status) as UserFormIn['labor']['marital_status'],
      emergency_contact_name: orEmpty(labor.emergency_contact_name),
      emergency_contact_relationship: relationshipCode(labor.emergency_contact_relationship),
      emergency_contact_phone: orEmpty(labor.emergency_contact_phone),
      spouse_name: orEmpty(labor.spouse_name),
      spouse_works: labor.spouse_works === null ? '' : labor.spouse_works ? 'yes' : 'no',
      spouse_employer: orEmpty(labor.spouse_employer),
      spouse_position: orEmpty(labor.spouse_position),
      children_count: String(children.length),
    },
    children,
    documents: (p?.documents ?? []).map((d) => ({ ...d })),
  }
}

const nullIfEmpty = (v: string) => (v === '' ? null : v)

/** Validated form values → service input ('' becomes null, account number stored as digits). */
export function toPersonInput(v: UserFormOut): Omit<Person, 'id'> {
  const l = v.labor
  return {
    first_name: v.first_name,
    last_name: v.last_name,
    cedula: v.cedula,
    email: nullIfEmpty(v.email),
    phone: nullIfEmpty(v.phone),
    role: v.role,
    external_id: nullIfEmpty(v.external_id),
    hire_date: v.hire_date,
    leave_date: nullIfEmpty(v.leave_date),
    location_id: v.location_id,
    department: v.department,
    cost_center_id: v.cost_center_id,
    salary: v.salary,
    is_active: v.is_active,
    labor: {
      disability: l.disability,
      blood_type: nullIfEmpty(l.blood_type),
      birth_date: nullIfEmpty(l.birth_date),
      birth_country: nullIfEmpty(l.birth_country),
      birth_city: nullIfEmpty(l.birth_city),
      home_address: nullIfEmpty(l.home_address),
      home_city: nullIfEmpty(l.home_city),
      home_country: nullIfEmpty(l.home_country),
      bank_name: nullIfEmpty(l.bank_name),
      bank_account_number: l.bank_account_number ? normalizeAccount(l.bank_account_number) : null,
      bank_account_type: nullIfEmpty(l.bank_account_type),
      education_level: nullIfEmpty(l.education_level),
      degree_title: nullIfEmpty(l.degree_title),
      marital_status: nullIfEmpty(l.marital_status),
      emergency_contact_name: nullIfEmpty(l.emergency_contact_name),
      emergency_contact_relationship: nullIfEmpty(l.emergency_contact_relationship),
      emergency_contact_phone: nullIfEmpty(l.emergency_contact_phone),
      spouse_name: nullIfEmpty(l.spouse_name),
      spouse_works: l.spouse_works === '' ? null : l.spouse_works === 'yes',
      spouse_employer: nullIfEmpty(l.spouse_employer),
      spouse_position: nullIfEmpty(l.spouse_position),
      children_count: l.children_count,
    },
    children: v.children.map((c): Child => ({ id: c.id, name: c.name, birth_date: c.birth_date, birth_certificate: c.birth_certificate })),
    documents: v.documents.map((d) => ({ id: d.id, name: d.name, size: d.size, uploaded_at: d.uploaded_at, url: d.url })),
  }
}
