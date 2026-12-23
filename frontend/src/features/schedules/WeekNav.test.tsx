import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import i18n from '../../i18n'
import { WeekNav } from './WeekNav'

const WEEKS = ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'].map((value, i) => ({ value, label: `Semana ${i + 1} · ${value}` }))

beforeAll(async () => {
  await i18n.changeLanguage('es')
})
afterEach(cleanup)

it('shows one number per week of the month and moves to the chosen one', async () => {
  const onChange = vi.fn()
  render(<WeekNav week="2026-12-14" weeks={WEEKS} onChange={onChange} />)
  const numbers = screen.getAllByRole('button', { name: /^Semana \d/ })
  expect(numbers.map((b) => b.textContent)).toEqual(['1', '2', '3', '4', '5'])
  expect(numbers[2]).toHaveAttribute('aria-current', 'page')
  await userEvent.click(numbers[4]!)
  expect(onChange).toHaveBeenLastCalledWith('2026-12-28')
})

it('continues into the next and previous month', async () => {
  const onChange = vi.fn()
  const { rerender } = render(<WeekNav week="2026-12-28" weeks={WEEKS} onChange={onChange} />)
  await userEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }))
  expect(onChange).toHaveBeenLastCalledWith('2027-01-04')
  rerender(<WeekNav week="2026-11-30" weeks={WEEKS} onChange={onChange} />)
  await userEvent.click(screen.getByRole('button', { name: 'Semana anterior' }))
  expect(onChange).toHaveBeenLastCalledWith('2026-11-23')
})
