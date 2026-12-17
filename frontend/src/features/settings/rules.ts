/**
 * Pure validation for Configuración (Reglas de Horas, Roles de Pago). The service runs the same checks
 * the API will repeat in Milestone 3 (422 on failure), and the forms use them to show inline errors.
 */
import { normalizeTime } from '../../lib/time'
import {
  ACCOUNT_TYPES,
  BANKS,
  EMAIL_VARIABLES,
  type BreakDiscountRule,
  type EmailVariable,
  type HourRules,
  type HourRuleKey,
  type PaymentAccount,
  type WeeklyBandRule,
} from './types'

export type RuleError = 'number' | 'range' | 'toAfterFrom' | 'discountTooBig' | 'time' | 'decimals'
export type RuleErrors = Partial<Record<string, RuleError>>

/** "0,5" and "0.5" are both accepted. Empty = null. */
export function parseNumber(raw: string | number | null | undefined): number | null | undefined {
  if (raw === null || raw === undefined) return null
  const text = String(raw).trim().replace(',', '.')
  if (text === '') return null
  if (!/^\d+(\.\d+)?$/.test(text)) return undefined
  return Number(text)
}

const decimals = (n: number) => (String(n).split('.')[1] ?? '').length

const MAX_PER_MINUTE = 100
const MAX_DAY = 24
const MAX_WEEK = 168

function checkBreak(rule: BreakDiscountRule, errors: RuleErrors) {
  if (!Number.isFinite(rule.from_hours) || rule.from_hours < 0 || rule.from_hours > MAX_DAY) errors.from_hours = 'range'
  if (rule.to_hours !== null && (!Number.isFinite(rule.to_hours) || rule.to_hours < 0 || rule.to_hours > MAX_DAY)) errors.to_hours = 'range'
  else if (rule.to_hours !== null && !errors.from_hours && rule.to_hours <= rule.from_hours) errors.to_hours = 'toAfterFrom'
  if (!Number.isFinite(rule.discount_hours) || rule.discount_hours <= 0 || rule.discount_hours > MAX_DAY) errors.discount_hours = 'range'
  // The break discounted can't reach the hours the band starts at (a 4 h day can't lose 4 h of break).
  else if (!errors.from_hours && rule.from_hours > 0 && rule.discount_hours >= rule.from_hours) errors.discount_hours = 'discountTooBig'
}

function checkBand(rule: WeeklyBandRule, errors: RuleErrors) {
  if (!Number.isFinite(rule.from_hours) || rule.from_hours < 0 || rule.from_hours > MAX_WEEK) errors.from_hours = 'range'
  if (rule.to_hours !== null && (!Number.isFinite(rule.to_hours) || rule.to_hours < 0 || rule.to_hours > MAX_WEEK)) errors.to_hours = 'range'
  else if (rule.to_hours !== null && !errors.from_hours && rule.to_hours <= rule.from_hours) errors.to_hours = 'toAfterFrom'
}

/** Field errors for one rule (empty object = valid). Keys are the rule's field names. */
export function validateHourRule<K extends HourRuleKey>(key: K, value: HourRules[K]): RuleErrors {
  const errors: RuleErrors = {}
  switch (key) {
    case 'late_charge': {
      const v = value as HourRules['late_charge']
      if (!Number.isFinite(v.amount_per_minute) || v.amount_per_minute < 0 || v.amount_per_minute > MAX_PER_MINUTE) errors.amount_per_minute = 'range'
      else if (decimals(v.amount_per_minute) > 4) errors.amount_per_minute = 'decimals'
      break
    }
    case 'break_discount_1':
    case 'break_discount_2':
      checkBreak(value as BreakDiscountRule, errors)
      break
    case 'night': {
      const v = value as HourRules['night']
      if (!normalizeTime(v.start)) errors.start = 'time'
      if (!normalizeTime(v.end)) errors.end = 'time'
      break
    }
    case 'supplementary':
    case 'extraordinary':
      checkBand(value as WeeklyBandRule, errors)
      break
    case 'schedule_limits': {
      const v = value as HourRules['schedule_limits']
      if (!(v.max_daily_hours >= 1 && v.max_daily_hours <= MAX_DAY)) errors.max_daily_hours = 'range'
      if (!(v.max_weekly_hours >= 1 && v.max_weekly_hours <= MAX_WEEK)) errors.max_weekly_hours = 'range'
      if (!(v.min_rest_hours >= 0 && v.min_rest_hours <= MAX_DAY)) errors.min_rest_hours = 'range'
      break
    }
  }
  return errors
}

/** Hours of break discounted from a day with `workedHours` effective hours, by the first matching active rule. */
export function breakDiscount(workedHours: number, rules: Pick<HourRules, 'break_discount_1' | 'break_discount_2'>): number {
  for (const rule of [rules.break_discount_1, rules.break_discount_2]) {
    if (rule.active && workedHours >= rule.from_hours && (rule.to_hours === null || workedHours < rule.to_hours)) return rule.discount_hours
  }
  return 0
}

/** Account number: 5–20 digits (dashes and spaces are removed). */
export function normalizeAccountNumber(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, '')
  return /^\d{5,20}$/.test(digits) ? digits : null
}

export function validatePaymentAccount(value: PaymentAccount): Partial<Record<keyof PaymentAccount, 'required' | 'invalid'>> {
  const errors: Partial<Record<keyof PaymentAccount, 'required' | 'invalid'>> = {}
  if (!(BANKS as readonly string[]).includes(value.bank)) errors.bank = 'required'
  if (!value.account_number.trim()) errors.account_number = 'required'
  else if (!normalizeAccountNumber(value.account_number)) errors.account_number = 'invalid'
  if (!(ACCOUNT_TYPES as readonly string[]).includes(value.account_type)) errors.account_type = 'required'
  return errors
}

export const EMAIL_MAX_LENGTH = 2000
const VARIABLE = /\[([A-Z_]+)\]/g

/** Placeholders in the body that are not one of EMAIL_VARIABLES (e.g. a typo like [NOMBER]). */
export function unknownVariables(body: string): string[] {
  const found = [...body.matchAll(VARIABLE)].map((m) => m[1]!)
  return [...new Set(found.filter((v) => !(EMAIL_VARIABLES as readonly string[]).includes(v)))]
}

export function validateEmailTemplate(body: string): 'required' | 'tooLong' | 'unknownVariable' | null {
  if (!body.trim()) return 'required'
  if (body.length > EMAIL_MAX_LENGTH) return 'tooLong'
  if (unknownVariables(body).length) return 'unknownVariable'
  return null
}

/** Fills the template for one employee. Values are plain text (the mail is sent as text/plain). */
export function renderEmail(body: string, values: Record<EmailVariable, string>): string {
  return body.replace(VARIABLE, (match, name: string) => (name in values ? values[name as EmailVariable] : match))
}

/** Inserts "[VAR]" at the caret (or replaces the selection), returning the new text and caret position. */
export function insertVariable(text: string, start: number, end: number, variable: EmailVariable): { text: string; caret: number } {
  const token = `[${variable}]`
  const a = Math.max(0, Math.min(start, text.length))
  const b = Math.max(a, Math.min(end, text.length))
  return { text: text.slice(0, a) + token + text.slice(b), caret: a + token.length }
}
