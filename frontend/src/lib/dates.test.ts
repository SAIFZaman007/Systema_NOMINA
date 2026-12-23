import { describe, expect, it } from 'vitest'

import { shiftWeek, weekDays } from './dates'

describe('shiftWeek', () => {
  it('moves one week forward and back from a Monday', () => {
    expect(shiftWeek('2026-12-14', 1)).toBe('2026-12-21')
    expect(shiftWeek('2026-12-14', -1)).toBe('2026-12-07')
  })

  it('normalises any day to its Monday first', () => {
    expect(shiftWeek('2026-12-17', 1)).toBe('2026-12-21')
    expect(shiftWeek('2026-12-20', 0)).toBe('2026-12-14')
  })

  it('crosses month and year boundaries', () => {
    expect(shiftWeek('2026-12-28', 1)).toBe('2027-01-04')
    expect(shiftWeek('2027-01-04', -1)).toBe('2026-12-28')
    expect(weekDays(shiftWeek('2026-12-28', 1))[6]).toBe('2027-01-10')
  })

  it('is stable across a DST change (local dates, no time drift)', () => {
    expect(shiftWeek('2026-03-02', 4)).toBe('2026-03-30')
    expect(shiftWeek('2026-10-19', 2)).toBe('2026-11-02')
  })
})
