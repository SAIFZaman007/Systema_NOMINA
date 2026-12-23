import { describe, expect, it } from 'vitest'

import type { Person } from '../catalog/types'
import type { Shift } from '../shifts/api'
import { csvToChanges, DAY_OFF_TOKEN, scheduleToCsvRows } from './scheduleCsv'
import type { ScheduleWeek } from './types'

const person = { id: 'p1', first_name: 'Ana', last_name: 'Mora', cedula: '0102030405' } as Person
const shift = { id: 's1', name: 'Mañana 1', entry_time: '06:00:00', exit_time: '14:00:00', entry_time_2: null, exit_time_2: null, tags: [] } as unknown as Shift
const week: ScheduleWeek = {
  location_id: 'loc',
  week_start: '2026-12-14',
  status: 'draft',
  employee_ids: ['p1'],
  cells: { p1: { '2026-12-14': { shift_id: null, day_off: true }, '2026-12-15': { shift_id: 's1', day_off: false } } },
  updated_at: '',
  published_at: null,
  approved_at: null,
}
const header = ['cedula', 'trabajador', 'L', 'M', 'X', 'J', 'V', 'S', 'D']

describe('schedule CSV day off', () => {
  it('exports a day off as LIBRE', () => {
    expect(DAY_OFF_TOKEN).toBe('LIBRE')
    const { rows } = scheduleToCsvRows(week, new Map([['p1', person]]), new Map([['s1', shift]]), header.slice(2))
    expect(rows[0]!.slice(2, 4)).toEqual(['LIBRE', 'Mañana 1'])
  })

  it('imports LIBRE and the former DESCANSO word as a day off', () => {
    const table = [header, ['0102030405', 'Ana Mora', 'libre', 'Descanso', 'manana 1', '', '', '', '']]
    const { changes, errors } = csvToChanges(table, week, [person], [shift])
    expect(errors).toEqual([])
    expect(changes.slice(0, 3).map((c) => c.value)).toEqual([
      { shift_id: null, day_off: true },
      { shift_id: null, day_off: true },
      { shift_id: 's1', day_off: false },
    ])
  })
})
