import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import i18n from '../../i18n'
import { ShiftTagFilter } from './ShiftTagFilter'

const TAGS = [
  { id: 'n1', name: 'Turno Nocturno 1' },
  { id: 'n2', name: 'Turno Nocturno 2' },
  { id: 'am', name: 'Mañana' },
]

beforeAll(async () => {
  Element.prototype.scrollIntoView = () => {} // not implemented by jsdom
  await i18n.changeLanguage('es')
})
afterEach(cleanup)

function Harness({ initial = [] }: { initial?: string[] }) {
  const [value, setValue] = useState(initial)
  const [showAll, setShowAll] = useState(false)
  return (
    <>
      <ShiftTagFilter
        tags={TAGS}
        loading={false}
        value={value}
        showAll={showAll}
        onChange={(ids) => {
          setValue(ids)
          setShowAll(false)
        }}
        onShowAllChange={setShowAll}
      />
      <output data-testid="value">{value.join(',')}</output>
    </>
  )
}

const box = () => screen.getByRole('combobox', { name: 'Etiquetas' })
const showAll = () => screen.getByRole('switch', { name: 'Ver todos los Turnos' })
const names = () => screen.queryAllByRole('option').map((o) => o.textContent)

describe('ShiftTagFilter', () => {
  it('filters the list while typing, ignoring accents, and ticks several tags', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(showAll()).toBeChecked()
    await user.type(box(), 'manana')
    expect(names()).toEqual(['Mañana'])
    await user.clear(box())
    await user.type(box(), 'nocturno')
    expect(names()).toEqual(['Turno Nocturno 1', 'Turno Nocturno 2'])
    await user.click(screen.getByRole('option', { name: 'Turno Nocturno 1' }))
    await user.click(screen.getByRole('option', { name: 'Turno Nocturno 2' }))
    expect(screen.getByTestId('value')).toHaveTextContent('n1,n2')
    expect(showAll()).not.toBeChecked()
  })

  it('works with the keyboard and closes with Escape', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(box())
    await user.keyboard('{ArrowDown}{Enter}')
    expect(screen.getByTestId('value')).toHaveTextContent('n2')
    expect(screen.getByRole('option', { name: 'Turno Nocturno 2' })).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('option')).toBeNull()
    expect(box()).toHaveAttribute('placeholder', 'Turno Nocturno 2')
  })

  it('"Ver todos los Turnos" pauses the filter and keeps the tags', async () => {
    const user = userEvent.setup()
    render(<Harness initial={['am']} />)
    expect(showAll()).not.toBeChecked()
    await user.click(showAll())
    expect(showAll()).toBeChecked()
    expect(box()).toHaveAttribute('placeholder', 'Mañana')
    await user.click(showAll())
    expect(showAll()).not.toBeChecked()
  })

  it('opens the tag list when the switch is turned off without tags', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(showAll())
    expect(box()).toHaveFocus()
    expect(names()).toHaveLength(3)
  })

  it('clears the tags with the ✕ button', async () => {
    const user = userEvent.setup()
    render(<Harness initial={['am', 'n1']} />)
    await user.click(screen.getByRole('button', { name: 'Limpiar etiquetas' }))
    expect(screen.queryByRole('button', { name: 'Limpiar etiquetas' })).toBeNull()
    expect(showAll()).toBeChecked()
  })
})
