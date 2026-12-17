import { describe, expect, it } from 'vitest'

import { editableText, parseAmount } from './amount'

describe('parseAmount', () => {
  it.each([
    ['', 0],
    ['0', 0],
    ['12', 12],
    ['12,5', 12.5],
    ['12.5', 12.5],
    ['12,50', 12.5],
    [',5', 0.5],
    ['$ 1.234,56', 1234.56],
    ['1,234.56', 1234.56],
    ['  7 ', 7],
    ['+3', 3],
    ['100000', 100000],
  ])('reads %j', (text, expected) => {
    expect(parseAmount(text)).toEqual({ ok: true, value: expected })
  })

  it.each([
    ['-1', 'negative'],
    ['−1', 'negative'],
    ['12,345', 'decimals'],
    ['1.234', 'decimals'], // ambiguous: never silently read as 1234
    ['abc', 'invalid'],
    ['1,2,3', 'invalid'],
    ['1.2.3', 'invalid'],
    ['12.345.67', 'invalid'],
    ['12,5.3', 'invalid'],
    ['.', 'invalid'],
    ['1e3', 'invalid'],
    ['100000,01', 'max'],
    ['1.234.567', 'max'],
  ])('rejects %j as %s', (text, error) => {
    expect(parseAmount(text)).toEqual({ ok: false, error })
  })
})

describe('editableText', () => {
  it('uses the UI decimal mark and leaves 0 empty', () => {
    expect(editableText(12.5, 'es')).toBe('12,50')
    expect(editableText(12.5, 'en')).toBe('12.50')
    expect(editableText(30, 'es')).toBe('30')
    expect(editableText(0, 'es')).toBe('')
  })
})
