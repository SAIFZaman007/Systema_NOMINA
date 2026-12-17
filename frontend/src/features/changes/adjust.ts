/** "Editar Horas": validation of the four new marks (Nueva Fecha/Hora Entrada, Nueva Fecha/Hora Salida). */
import { addDays } from '../../lib/dates'
import { hhmmToMinutes, normalizeTime } from '../../lib/time'
import type { AdjustInput, ScheduleChange } from './types'

export interface AdjustDraft {
  entry_date: string
  entry_time: string
  exit_date: string
  exit_time: string
  note: string
}

export type AdjustField = keyof AdjustDraft
export type AdjustError = 'invalidTime' | 'invalidDate' | 'entryDateRange' | 'exitBeforeEntry' | 'tooLong' | 'noteRequired' | 'dateRequired'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
/** A corrected workday can't last longer than this (entry → exit). */
export const MAX_SHIFT_HOURS = 24

/** Starting values: the last adjustment if there is one, otherwise the biometric marks. */
export function initialDraft(change: ScheduleChange): AdjustDraft {
  const a = change.adjustment
  return {
    entry_date: a ? (a.entry_date ?? change.date) : change.date,
    entry_time: (a ? a.entry_time : change.bio_entry_time) ?? '',
    exit_date: (a ? a.exit_date : change.bio_exit_date) ?? change.date,
    exit_time: (a ? a.exit_time : change.bio_exit_time) ?? '',
    note: '',
  }
}

const stamp = (date: string, time: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / 60_000) + hhmmToMinutes(time)

/**
 * Checks a draft against the novedad. The entry may move one day either side of the novedad's date
 * (night shifts); the exit must come after the entry and within MAX_SHIFT_HOURS. An empty time clears
 * that mark (e.g. a missing biometric mark that HR leaves empty). A note is always required (audit trail).
 */
export function validateAdjustment(change: Pick<ScheduleChange, 'date'>, draft: AdjustDraft): { input: AdjustInput } | { errors: Partial<Record<AdjustField, AdjustError>> } {
  const errors: Partial<Record<AdjustField, AdjustError>> = {}
  const entryTime = normalizeTime(draft.entry_time)
  const exitTime = normalizeTime(draft.exit_time)
  if (entryTime === null) errors.entry_time = 'invalidTime'
  if (exitTime === null) errors.exit_time = 'invalidTime'
  if (entryTime && !draft.entry_date) errors.entry_date = 'dateRequired'
  else if (draft.entry_date && !ISO_DATE.test(draft.entry_date)) errors.entry_date = 'invalidDate'
  else if (draft.entry_date && (draft.entry_date < addDays(change.date, -1) || draft.entry_date > addDays(change.date, 1))) errors.entry_date = 'entryDateRange'
  if (exitTime && !draft.exit_date) errors.exit_date = 'dateRequired'
  else if (draft.exit_date && !ISO_DATE.test(draft.exit_date)) errors.exit_date = 'invalidDate'
  if (!errors.entry_date && !errors.exit_date && !errors.entry_time && !errors.exit_time && entryTime && exitTime) {
    const span = stamp(draft.exit_date, exitTime) - stamp(draft.entry_date, entryTime)
    if (span <= 0) errors.exit_time = 'exitBeforeEntry'
    else if (span > MAX_SHIFT_HOURS * 60) errors.exit_date = 'tooLong'
  }
  if (!draft.note.trim()) errors.note = 'noteRequired'
  if (Object.keys(errors).length) return { errors }
  return {
    input: {
      entry_date: entryTime ? draft.entry_date : null,
      entry_time: entryTime || null,
      exit_date: exitTime ? draft.exit_date : null,
      exit_time: exitTime || null,
      note: draft.note.trim().slice(0, 300),
    },
  }
}
