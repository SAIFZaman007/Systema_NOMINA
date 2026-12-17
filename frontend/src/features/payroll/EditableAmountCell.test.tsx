import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import i18n from '../../i18n'
import { EditableAmountCell } from './EditableAmountCell'

beforeAll(async () => {
  await i18n.changeLanguage('es')
})
afterEach(cleanup)

function setup(values = [10, 20], disabled = false) {
  const onPreview = vi.fn()
  const onCommit = vi.fn()
  const onDiscard = vi.fn()
  render(
    <table>
      <tbody>
        {values.map((value, row) => (
          <tr key={row}>
            <td>
              <EditableAmountCell value={value} label={`Multas, fila ${row}`} row={row} column="fines" disabled={disabled} onPreview={onPreview} onCommit={(v) => onCommit(row, v)} onDiscard={onDiscard} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>,
  )
  return { onPreview, onCommit, onDiscard, cells: values.map((_, row) => screen.getByLabelText(`Multas, fila ${row}`) as HTMLInputElement) }
}

describe('EditableAmountCell', () => {
  it('shows money, edits a plain number and previews while typing', async () => {
    const user = userEvent.setup()
    const { cells, onPreview } = setup()
    expect(cells[0]!.value).toMatch(/10,00/)
    await user.click(cells[0]!)
    expect(cells[0]!.value).toBe('10')
    await user.clear(cells[0]!)
    await user.type(cells[0]!, '12,5')
    expect(onPreview).toHaveBeenLastCalledWith(12.5)
  })

  it('Enter saves once and moves to the next row; Shift+Enter moves up', async () => {
    const user = userEvent.setup()
    const { cells, onCommit } = setup()
    await user.click(cells[0]!)
    await user.clear(cells[0]!)
    await user.type(cells[0]!, '15,75{Enter}')
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(0, 15.75)
    expect(cells[1]).toHaveFocus()
    await user.keyboard('{Shift>}{Enter}{/Shift}')
    expect(cells[0]).toHaveFocus()
    expect(onCommit).toHaveBeenCalledTimes(1) // row 1 was not changed
  })

  it('Tab saves the value', async () => {
    const user = userEvent.setup()
    const { cells, onCommit } = setup()
    await user.click(cells[1]!)
    await user.clear(cells[1]!)
    await user.type(cells[1]!, '3.5')
    await user.tab()
    expect(onCommit).toHaveBeenCalledWith(1, 3.5)
  })

  it('Esc restores the saved value and saves nothing', async () => {
    const user = userEvent.setup()
    const { cells, onCommit, onPreview } = setup()
    await user.click(cells[0]!)
    await user.clear(cells[0]!)
    await user.type(cells[0]!, '99{Escape}')
    expect(cells[0]!.value).toBe('10')
    expect(onPreview).toHaveBeenLastCalledWith(null)
    await user.tab()
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('flags invalid text, keeps the focus on Enter and discards it on blur', async () => {
    const user = userEvent.setup()
    const { cells, onCommit, onDiscard } = setup()
    await user.click(cells[0]!)
    await user.clear(cells[0]!)
    await user.type(cells[0]!, '-4')
    expect(screen.getByRole('alert')).toHaveTextContent('negativo')
    expect(cells[0]).toHaveAttribute('aria-invalid', 'true')
    await user.keyboard('{Enter}')
    expect(cells[0]).toHaveFocus()
    await user.clear(cells[0]!)
    await user.type(cells[0]!, '1,234')
    expect(screen.getByRole('alert')).toHaveTextContent('2 decimales')
    await user.tab()
    expect(onCommit).not.toHaveBeenCalled()
    expect(onDiscard).toHaveBeenCalledWith(expect.stringContaining('2 decimales'))
    expect(cells[0]!.value).toMatch(/10,00/)
  })

  it('an emptied cell saves 0', async () => {
    const user = userEvent.setup()
    const { cells, onCommit } = setup()
    await user.click(cells[0]!)
    await user.clear(cells[0]!)
    await user.tab()
    expect(onCommit).toHaveBeenCalledWith(0, 0)
  })

  it('is read-only while disabled', async () => {
    const user = userEvent.setup()
    const { cells, onCommit } = setup([10, 20], true)
    await user.click(cells[0]!)
    await user.type(cells[0]!, '5')
    await user.tab()
    expect(onCommit).not.toHaveBeenCalled()
  })
})
