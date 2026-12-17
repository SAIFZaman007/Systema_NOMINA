import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import i18n from '../../i18n'
import { ApprovalButton } from './ApprovalButton'
import { approvalOf, CHANGE_STATUSES } from './types'

beforeAll(async () => {
  await i18n.changeLanguage('es')
})
afterEach(cleanup)

describe('approvalOf', () => {
  it('maps grey to not reviewed, red to NO and the other colours to SI', () => {
    expect(Object.fromEntries(CHANGE_STATUSES.map((s) => [s, approvalOf(s)]))).toEqual({
      green: 'yes',
      purple: 'yes',
      grey: 'pending',
      yellow: 'yes',
      blue: 'yes',
      red: 'no',
    })
  })
})

describe('ApprovalButton', () => {
  it('shows SI with the colour name in its accessible label', () => {
    render(<ApprovalButton status="purple" label="Ana 01-12-2026" disabled={false} onChange={() => {}} />)
    const button = screen.getByRole('button', { name: /Ana 01-12-2026/ })
    expect(button).toHaveTextContent('SI')
    expect(button).toHaveAccessibleName(expect.stringContaining('SI · Morado'))
  })

  it('shows NO for red and no text for grey', () => {
    const { rerender } = render(<ApprovalButton status="red" label="x" disabled={false} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: /x/ })).toHaveTextContent('NO')
    rerender(<ApprovalButton status="grey" label="x" disabled={false} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: /Sin revisar · Gris/ })).toHaveTextContent('')
  })

  it('offers the six statuses and reports the new one', async () => {
    const onChange = vi.fn()
    render(<ApprovalButton status="grey" label="x" disabled={false} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: /x/ }))
    const items = screen.getAllByRole('menuitemradio')
    expect(items.map((i) => i.textContent)).toEqual(['SI · Verde', 'SI · Morado', 'Sin revisar · Gris', 'SI · Amarillo', 'SI · Azul', 'NO · Rojo'])
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'NO · Rojo' }))
    expect(onChange).toHaveBeenCalledWith('red')
  })
})
