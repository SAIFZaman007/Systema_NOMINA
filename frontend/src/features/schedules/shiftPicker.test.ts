import { describe, expect, it } from 'vitest'

import type { Shift } from '../shifts/api'
import { filterShiftsByTags, parseTagParam, pickerOptions } from './shiftPicker'

const shift = (id: string, tagIds: string[]): Shift => ({
  id,
  name: id,
  entry_time: '08:00:00',
  exit_time: '16:00:00',
  entry_time_2: null,
  exit_time_2: null,
  break_minutes: 0,
  has_transport: false,
  is_active: true,
  is_approved: true,
  tags: tagIds.map((t) => ({ id: t, name: t })),
})

const morning = shift('morning', ['am'])
const split = shift('split', ['am', 'part'])
const night = shift('night', ['pm'])
const untagged = shift('untagged', [])
const all = [morning, split, night, untagged]

describe('filterShiftsByTags', () => {
  it('returns every shift when no tag is selected', () => {
    expect(filterShiftsByTags(all, [])).toBe(all)
  })

  it('keeps shifts with any of the selected tags, in order', () => {
    expect(filterShiftsByTags(all, ['am']).map((s) => s.id)).toEqual(['morning', 'split'])
    expect(filterShiftsByTags(all, ['part', 'pm']).map((s) => s.id)).toEqual(['split', 'night'])
  })

  it('returns nothing for an unknown tag', () => {
    expect(filterShiftsByTags(all, ['nope'])).toEqual([])
  })
})

describe('pickerOptions', () => {
  it('keeps the list as is when the current shift is in it or there is none', () => {
    const list = [morning, split]
    expect(pickerOptions(list, morning)).toBe(list)
    expect(pickerOptions(list, undefined)).toBe(list)
  })

  it('adds the assigned shift first when the filter hides it', () => {
    expect(pickerOptions([morning], night).map((s) => s.id)).toEqual(['night', 'morning'])
  })
})

describe('parseTagParam', () => {
  it('splits, trims and de-duplicates ids', () => {
    expect(parseTagParam(' a, b,,a ')).toEqual(['a', 'b'])
    expect(parseTagParam(null)).toEqual([])
  })

  it('drops ids of tags that no longer exist', () => {
    expect(parseTagParam('a,b', [{ id: 'b' }])).toEqual(['b'])
  })
})
