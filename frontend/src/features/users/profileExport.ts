import type { TFunction } from 'i18next'

import { downloadCsv } from '../../lib/csv'
import type { Person } from '../catalog/types'

/**
 * "Descargar Información": the saved profile of one person as a two-column CSV (campo, valor), with the
 * same labels as the form. Sensitive data: the button is only reachable by admins, and the file is built
 * in the browser so nothing is sent anywhere. Uploaded files are listed by name only.
 */
export function profileRows(p: Person, t: TFunction): [string, string][] {
  const f = (key: string, n?: number): string =>
    n === undefined ? t(`users.form.fields.${key}` as 'users.form.fields.phone') : t(`users.form.fields.${key}` as 'users.form.fields.childName', { n })
  const yesNo = (v: boolean | null) => (v === null ? '' : t(v ? 'users.profileCsv.yes' : 'users.profileCsv.no'))
  const opt = (group: string, v: string | null) => (v ? (t(`users.options.${group}.${v}` as 'users.options.yesNo.yes', { defaultValue: v }) as string) : '')
  const l = p.labor
  const rows: [string, string | null | undefined][] = [
    [f('firstName'), p.first_name],
    [f('lastName'), p.last_name],
    [f('phone'), p.phone],
    [f('email'), p.email],
    [f('cedula'), p.cedula],
    [f('role'), t(`users.roles.${p.role}`)],
    [f('hireDate'), p.hire_date],
    [f('leaveDate'), p.leave_date],
    [t('users.form.actions.active'), yesNo(p.is_active)],
    [f('externalId'), p.external_id],
    [f('department'), p.department],
    [f('salary'), String(p.salary)],
    [f('disability'), yesNo(l.disability)],
    [f('bloodType'), l.blood_type],
    [f('birthDate'), l.birth_date],
    [f('birthCountry'), l.birth_country],
    [f('birthCity'), l.birth_city],
    [f('homeAddress'), l.home_address],
    [f('homeCity'), l.home_city],
    [f('homeCountry'), l.home_country],
    [f('bankName'), l.bank_name],
    [f('accountNumber'), l.bank_account_number],
    [f('accountType'), opt('account', l.bank_account_type)],
    [f('educationLevel'), opt('education', l.education_level)],
    [f('degreeTitle'), l.degree_title],
    [f('maritalStatus'), opt('marital', l.marital_status)],
    [f('emergencyName'), l.emergency_contact_name],
    [f('emergencyRelationship'), opt('relationship', l.emergency_contact_relationship)],
    [f('emergencyPhone'), l.emergency_contact_phone],
    [f('spouseName'), l.spouse_name],
    [f('spouseWorks'), yesNo(l.spouse_works)],
    [f('spouseEmployer'), l.spouse_employer],
    [f('spousePosition'), l.spouse_position],
    [f('childrenCount'), String(l.children_count)],
    ...p.children.flatMap((c, i): [string, string | null][] => [
      [f('childName', i + 1), c.name],
      [f('childBirthDate', i + 1), c.birth_date],
      [f('birthCertificate', i + 1), c.birth_certificate?.name ?? null],
    ]),
    ...p.documents.map((d): [string, string] => [t('users.form.sections.files'), d.name]),
  ]
  return rows.map(([k, v]) => [k, v ?? ''])
}

export function downloadProfile(p: Person, t: TFunction) {
  const slug = `${p.first_name}-${p.last_name}`.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase()
  downloadCsv(`usuario-${slug}.csv`, [t('users.profileCsv.field'), t('users.profileCsv.value')], profileRows(p, t))
}
