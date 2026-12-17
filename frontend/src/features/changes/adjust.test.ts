import { describe, expect, it } from 'vitest'

import { initialDraft, validateAdjustment, type AdjustDraft } from './adjust'
import type { ScheduleChange } from './types'

const change = { date: '2026-12-10' } as Pick<ScheduleChange, 'date'>
const draft = (over: Partial<AdjustDraft> = {}): AdjustDraft => ({
  entry_date: '2026-12-10',
  entry_time: '08:00',
  exit_date: '2026-12-10',
  exit_time: '16:30',
  note: 'Corrección de marcación',
  ...over,
})

describe('validateAdjustment (Editar Horas)', () => {
  it('returns the four new marks and the trimmed note', () => {
    expect(validateAdjustment(change, draft({ entry_time: '8:05', note: '  ok  ' }))).toEqual({
      input: { entry_date: '2026-12-10', entry_time: '08:05', exit_date: '2026-12-10', exit_time: '16:30', note: 'ok' },
    })
  })

  it('accepts a night shift that ends the next day', () => {
    const result = validateAdjustment(change, draft({ entry_time: '19:00', exit_date: '2026-12-11', exit_time: '03:00' }))
    expect(result).toHaveProperty('input')
  })

  it('accepts an entry the day before (shift started before midnight)', () => {
    expect(validateAdjustment(change, draft({ entry_date: '2026-12-09', entry_time: '23:00', exit_time: '06:00' }))).toHaveProperty('input')
  })

  it('rejects an exit before or equal to the entry', () => {
    expect(validateAdjustment(change, draft({ exit_time: '07:00' }))).toEqual({ errors: { exit_time: 'exitBeforeEntry' } })
    expect(validateAdjustment(change, draft({ exit_time: '08:00' }))).toEqual({ errors: { exit_time: 'exitBeforeEntry' } })
  })

  it('rejects a workday over 24 hours', () => {
    expect(validateAdjustment(change, draft({ exit_date: '2026-12-11', exit_time: '09:00' }))).toEqual({ errors: { exit_date: 'tooLong' } })
  })

  it('rejects an entry date more than one day from the novedad', () => {
    expect(validateAdjustment(change, draft({ entry_date: '2026-12-12' }))).toMatchObject({ errors: { entry_date: 'entryDateRange' } })
  })

  it('flags bad times, a missing date and a missing note', () => {
    expect(validateAdjustment(change, draft({ entry_time: '25:00', exit_date: '', note: ' ' }))).toEqual({
      errors: { entry_time: 'invalidTime', exit_date: 'dateRequired', note: 'noteRequired' },
    })
  })

  it('clears a mark when its time is left empty', () => {
    expect(validateAdjustment(change, draft({ exit_time: '', exit_date: '' }))).toEqual({
      input: { entry_date: '2026-12-10', entry_time: '08:00', exit_date: null, exit_time: null, note: 'Corrección de marcación' },
    })
  })
})

describe('initialDraft', () => {
  const base = {
    date: '2026-12-10',
    bio_entry_time: '08:10',
    bio_exit_date: '2026-12-10',
    bio_exit_time: null,
    adjustment: null,
  } as ScheduleChange

  it('starts from the biometric marks', () => {
    expect(initialDraft(base)).toEqual({ entry_date: '2026-12-10', entry_time: '08:10', exit_date: '2026-12-10', exit_time: '', note: '' })
  })

  it('starts from the last adjustment, reading a missing entry_date (older data) as the novedad date', () => {
    const adjusted = { ...base, adjustment: { entry_date: null, entry_time: '08:00', exit_date: '2026-12-10', exit_time: '17:00', note: 'x', adjusted_at: '', adjusted_by: '' } }
    expect(initialDraft(adjusted)).toMatchObject({ entry_date: '2026-12-10', entry_time: '08:00', exit_time: '17:00', note: '' })
  })
})
