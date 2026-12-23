import { describe, expect, it } from 'vitest'

import { emptyLaborData, type Person } from '../catalog/types'
import { errorPaths } from './formErrors'
import {
  emptyChild,
  isAllowedDocument, isValidAccountNumber,
  isValidPhone,
  toFormValues,
  toPersonInput,
  userSchema,
  type UserFormIn,
} from './validation'

// Synthetic test person (valid check digit, invented data).
const person: Person = {
  id: 'p1',
  first_name: 'Ana',
  last_name: 'Demo Prueba',
  cedula: '1710034065',
  email: 'ana@empresa.ec',
  role: 'operativo',
  hire_date: '2020-03-01',
  location_id: 'loc-1',
  department: 'Cocina',
  cost_center_id: 'cc-1',
  salary: 482,
  is_active: true,
  phone: '0991234567',
  leave_date: null,
  external_id: '1001',
  labor: { ...emptyLaborData(), birth_date: '1995-05-10', blood_type: 'O+', marital_status: 'married', children_count: 1 },
  children: [{ id: 'c1', name: 'Hijo Demo', birth_date: '2019-01-15', birth_certificate: null }],
  documents: [],
}

const values = (patch: (v: UserFormIn) => void = () => {}) => {
  const v = toFormValues(person, '2026-12-15')
  patch(v)
  return v
}

const issues = (v: UserFormIn) => {
  const result = userSchema.safeParse(v)
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}:${i.message}`)
}

describe('isValidPhone', () => {
  it.each(['0991234567', '099 123 4567', '022345678', '(02) 234-5678', '+593 99 123 4567', '+1 202 555 0100'])('accepts %s', (v) => {
    expect(isValidPhone(v)).toBe(true)
  })
  it.each(['', '12345', '099123456', '09912345678', '0123456789', 'abc0991234567', '+12345', '0812345678'])('rejects %s', (v) => {
    expect(isValidPhone(v)).toBe(false)
  })
})

describe('isValidAccountNumber', () => {
  it('accepts 5 to 20 digits, ignoring spaces and dashes', () => {
    expect(isValidAccountNumber('2201234567')).toBe(true)
    expect(isValidAccountNumber('220-123 4567')).toBe(true)
    expect(isValidAccountNumber('1234')).toBe(false)
    expect(isValidAccountNumber('1'.repeat(21))).toBe(false)
    expect(isValidAccountNumber('22A1234567')).toBe(false)
  })
})

describe('isAllowedDocument', () => {
  it('accepts PDF and images up to 5 MB only', () => {
    expect(isAllowedDocument({ type: 'application/pdf', size: 1000 })).toBe(true)
    expect(isAllowedDocument({ type: 'image/webp', size: 5 * 1024 * 1024 })).toBe(true)
    expect(isAllowedDocument({ type: 'application/pdf', size: 5 * 1024 * 1024 + 1 })).toBe(false)
    expect(isAllowedDocument({ type: 'application/x-msdownload', size: 10 })).toBe(false)
  })
})

describe('userSchema', () => {
  it('accepts a complete person', () => {
    expect(issues(values())).toEqual([])
  })

  it('requires bank name, type and number together', () => {
    expect(issues(values((v) => (v.labor.bank_name = 'Banco Demo')))).toEqual([
      'labor.bank_account_type:users.form.bankIncomplete',
      'labor.bank_account_number:users.form.bankIncomplete',
    ])
  })

  it('rejects an invalid account number and phone', () => {
    const result = issues(
      values((v) => {
        v.phone = '12345'
        v.labor.bank_account_number = '12AB'
      }),
    )
    expect(result).toContain('phone:users.form.phoneInvalid')
    expect(result).toContain('labor.bank_account_number:users.form.accountInvalid')
  })

  it('needs a name and phone for the emergency contact', () => {
    expect(issues(values((v) => (v.labor.emergency_contact_relationship = 'mother')))).toEqual([
      'labor.emergency_contact_name:users.form.emergencyIncomplete',
      'labor.emergency_contact_phone:users.form.emergencyIncomplete',
    ])
  })

  it('checks dates against the hire date and today', () => {
    expect(issues(values((v) => (v.leave_date = '2019-12-31')))).toEqual(['leave_date:users.form.leaveBeforeHire'])
    expect(issues(values((v) => (v.labor.birth_date = '2021-01-01')))).toEqual(['labor.birth_date:users.form.birthAfterHire'])
    expect(issues(values((v) => (v.labor.birth_date = '2999-01-01')))).toEqual(['labor.birth_date:users.form.dateNotPast'])
  })

  it('validates each child block and keeps one block per child', () => {
    expect(issues(values((v) => (v.labor.children_count = '0')))).toEqual(['labor.children_count:users.form.countMismatch'])
    const result = issues(
      values((v) => {
        v.children.push(emptyChild())
        v.labor.children_count = '2'
      }),
    )
    expect(result).toContain('children.1.name:common.required')
    expect(result).toContain('children.1.birth_date:common.required')
  })

  it('only accepts the listed option codes', () => {
    const result = issues(values((v) => ((v.labor as { blood_type: string }).blood_type = 'Z+')))
    expect(result.some((i) => i.startsWith('labor.blood_type:'))).toBe(true)
    const relationship = issues(values((v) => ((v.labor as { emergency_contact_relationship: string }).emergency_contact_relationship = 'Vecino')))
    expect(relationship.some((i) => i.startsWith('labor.emergency_contact_relationship:'))).toBe(true)
  })

  it('limits the person files', () => {
    const doc = { id: 'd', name: 'a.pdf', size: 1, uploaded_at: '2026-12-17T00:00:00.000Z', url: null }
    const result = issues(values((v) => (v.documents = Array.from({ length: 21 }, (_, i) => ({ ...doc, id: `d${i}` })))))
    expect(result).toEqual(['documents:users.form.tooManyDocuments'])
  })

  it('enforces the Miro column lengths', () => {
    expect(issues(values((v) => (v.first_name = 'x'.repeat(51))))).toEqual(['first_name:users.form.tooLong'])
    expect(issues(values((v) => (v.labor.home_address = 'x'.repeat(256))))).toEqual(['labor.home_address:users.form.tooLong'])
  })
})

describe('form ↔ person mapping', () => {
  it('round-trips a person, turning empty strings into null and normalising the account', () => {
    const v = values((v) => {
      v.labor.bank_name = 'Banco Demo'
      v.labor.bank_account_type = 'savings'
      v.labor.bank_account_number = '220-123 4567'
    })
    const out = toPersonInput(userSchema.parse(v))
    expect(out.labor.bank_account_number).toBe('2201234567')
    expect(out.labor.home_city).toBeNull()
    expect(out.leave_date).toBeNull()
    expect(out.labor.children_count).toBe(1)
    expect(out.children).toEqual(person.children)
    expect(out.external_id).toBe('1001')
    expect(out.documents).toEqual([])
  })

  it('maps "Trabajo Cónyuge" Sí/No/empty to true/false/null', () => {
    const parse = (w: '' | 'yes' | 'no') => toPersonInput(userSchema.parse(values((v) => (v.labor.spouse_works = w)))).labor.spouse_works
    expect(parse('yes')).toBe(true)
    expect(parse('no')).toBe(false)
    expect(parse('')).toBeNull()
    expect(toFormValues({ ...person, labor: { ...person.labor, spouse_works: false } }, '2026-12-15').labor.spouse_works).toBe('no')
  })

  it('opens one empty child block per child counted but not yet registered', () => {
    const v = toFormValues({ ...person, labor: { ...person.labor, children_count: 3 } }, '2026-12-15')
    expect(v.children).toHaveLength(3)
    expect(v.children[0]?.name).toBe('Hijo Demo')
    expect(v.children[2]).toMatchObject({ name: '', birth_date: '', birth_certificate: null })
    expect(v.labor.children_count).toBe('3')
  })

  it('maps a free-text relationship saved before the list existed to "other"', () => {
    const v = toFormValues({ ...person, labor: { ...person.labor, emergency_contact_relationship: 'Tía' } }, '2026-12-15')
    expect(v.labor.emergency_contact_relationship).toBe('other')
  })

  it('opens a person saved before these fields existed', () => {
    const legacy = { ...person } as Partial<Person>
    delete legacy.labor
    delete legacy.children
    delete legacy.phone
    const v = toFormValues(legacy as Person, '2026-12-15')
    expect(v.labor.children_count).toBe('0')
    expect(v.phone).toBe('')
    expect(v.children).toEqual([])
  })
})

describe('form errors', () => {
  it('flattens nested form errors', () => {
    const errors = {
      phone: { type: 'custom', message: 'a' },
      labor: { bank_name: { type: 'custom', message: 'b' } },
      children: [undefined, { name: { type: 'custom', message: 'c' } }],
    }
    expect(errorPaths(errors as never)).toEqual([
      ['phone', 'a'],
      ['labor.bank_name', 'b'],
      ['children.1.name', 'c'],
    ])
  })
})
