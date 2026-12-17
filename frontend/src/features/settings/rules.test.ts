import { describe, expect, it } from 'vitest'

import { breakDiscount, insertVariable, normalizeAccountNumber, parseNumber, renderEmail, unknownVariables, validateEmailTemplate, validateHourRule, validatePaymentAccount } from './rules'
import { DEFAULT_EMAIL_BODY, DEFAULT_HOUR_RULES } from './service'

describe('validateHourRule', () => {
  it('accepts the design defaults', () => {
    for (const key of Object.keys(DEFAULT_HOUR_RULES) as (keyof typeof DEFAULT_HOUR_RULES)[]) expect(validateHourRule(key, DEFAULT_HOUR_RULES[key])).toEqual({})
  })

  it('checks the late charge amount', () => {
    expect(validateHourRule('late_charge', { active: true, amount_per_minute: -1 })).toEqual({ amount_per_minute: 'range' })
    expect(validateHourRule('late_charge', { active: true, amount_per_minute: 0.12345 })).toEqual({ amount_per_minute: 'decimals' })
  })

  it('checks break bands', () => {
    expect(validateHourRule('break_discount_1', { active: true, from_hours: 6, to_hours: 4, discount_hours: 0.5 })).toEqual({ to_hours: 'toAfterFrom' })
    expect(validateHourRule('break_discount_1', { active: true, from_hours: 4, to_hours: 6, discount_hours: 4 })).toEqual({ discount_hours: 'discountTooBig' })
    expect(validateHourRule('break_discount_2', { active: true, from_hours: 30, to_hours: null, discount_hours: 0 })).toEqual({ from_hours: 'range', discount_hours: 'range' })
  })

  it('checks weekly bands and night times', () => {
    expect(validateHourRule('supplementary', { active: true, from_hours: 52, to_hours: 40 })).toEqual({ to_hours: 'toAfterFrom' })
    expect(validateHourRule('extraordinary', { active: true, from_hours: 52, to_hours: null })).toEqual({})
    expect(validateHourRule('night', { active: true, start: '7pm', end: '06:00' })).toEqual({ start: 'time' })
  })
})

describe('breakDiscount', () => {
  it('uses the first active band that contains the hours', () => {
    expect(breakDiscount(3.5, DEFAULT_HOUR_RULES)).toBe(0)
    expect(breakDiscount(5, DEFAULT_HOUR_RULES)).toBe(0.5)
    expect(breakDiscount(7, DEFAULT_HOUR_RULES)).toBe(0)
    expect(breakDiscount(9, DEFAULT_HOUR_RULES)).toBe(1)
    expect(breakDiscount(9, { ...DEFAULT_HOUR_RULES, break_discount_2: { ...DEFAULT_HOUR_RULES.break_discount_2, active: false } })).toBe(0)
  })
})

describe('parseNumber', () => {
  it('reads dot or comma decimals and rejects text', () => {
    expect(parseNumber('0,5')).toBe(0.5)
    expect(parseNumber('')).toBeNull()
    expect(parseNumber('-1')).toBeUndefined()
    expect(parseNumber('1e3')).toBeUndefined()
  })
})

describe('payment accounts', () => {
  it('normalizes and validates the account number', () => {
    expect(normalizeAccountNumber('1234-5678 9')).toBe('123456789')
    expect(normalizeAccountNumber('12a45')).toBeNull()
    expect(validatePaymentAccount({ bank: 'Produbanco', account_number: '123', account_type: 'checking' })).toEqual({ account_number: 'invalid' })
    expect(validatePaymentAccount({ bank: 'Otro' as never, account_number: '', account_type: 'x' as never })).toEqual({ bank: 'required', account_number: 'required', account_type: 'required' })
  })
})

describe('e-mail template', () => {
  it('fills the variables and keeps unknown ones visible', () => {
    expect(renderEmail(DEFAULT_EMAIL_BODY, { NOMBRE: 'Ana', MES_ROL: 'diciembre de 2026' })).toBe('Estimado Ana,\n\nLe enviamos su Rol de pago del mes diciembre de 2026.\n\nSaludos,')
    expect(renderEmail('Hola [OTRA]', { NOMBRE: 'Ana', MES_ROL: 'x' })).toBe('Hola [OTRA]')
  })

  it('validates the body', () => {
    expect(validateEmailTemplate(DEFAULT_EMAIL_BODY)).toBeNull()
    expect(validateEmailTemplate('  ')).toBe('required')
    expect(validateEmailTemplate('Hola [NOMBER]')).toBe('unknownVariable')
    expect(unknownVariables('[NOMBER] [NOMBRE] [NOMBER]')).toEqual(['NOMBER'])
  })

  it('inserts a variable at the caret or over the selection', () => {
    expect(insertVariable('Hola , saludos', 5, 5, 'NOMBRE')).toEqual({ text: 'Hola [NOMBRE], saludos', caret: 13 })
    expect(insertVariable('Mes: XX', 5, 7, 'MES_ROL')).toEqual({ text: 'Mes: [MES_ROL]', caret: 14 })
  })
})
