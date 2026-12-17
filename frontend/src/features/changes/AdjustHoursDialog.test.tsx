import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import i18n from '../../i18n'
import { AdjustHoursDialog } from './AdjustHoursDialog'
import type { ScheduleChange } from './types'

beforeAll(async () => {
  await i18n.changeLanguage('es')
  // jsdom has no modal <dialog> support.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
  }
})
afterEach(cleanup)

const change: ScheduleChange = {
  id: 'c1',
  location_id: 'l1',
  employee_id: 'e1',
  date: '2026-12-10',
  workday: 'day',
  bio_entry_time: '08:14',
  bio_exit_date: '2026-12-10',
  bio_exit_time: '16:09',
  assigned: '08:00 - 16:00',
  type: 'late',
  reason: 'Sin justificación',
  attachment: null,
  status: 'grey',
  adjustment: null,
  decided_at: null,
}

describe('AdjustHoursDialog', () => {
  it('is a popup with the four design fields prefilled from the biometric marks', () => {
    render(<AdjustHoursDialog change={change} workerName="José Castillo" busy={false} onSave={() => {}} onClose={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'Editar horas' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nueva Fecha Entrada')).toHaveValue('2026-12-10')
    expect(screen.getByLabelText('Nueva Hora Entrada')).toHaveValue('08:14')
    expect(screen.getByLabelText('Nueva Fecha Salida')).toHaveValue('2026-12-10')
    expect(screen.getByLabelText('Nueva Hora Salida')).toHaveValue('16:09')
    expect(screen.getByText('José Castillo')).toBeInTheDocument()
  })

  it('requires a reason before saving', async () => {
    const onSave = vi.fn()
    render(<AdjustHoursDialog change={change} workerName="José Castillo" busy={false} onSave={onSave} onClose={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Motivo del ajuste')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Motivo del ajuste')).toHaveFocus()
  })

  it('saves the corrected marks with the reason', async () => {
    const onSave = vi.fn()
    render(<AdjustHoursDialog change={change} workerName="José Castillo" busy={false} onSave={onSave} onClose={() => {}} />)
    const entry = screen.getByLabelText('Nueva Hora Entrada')
    await userEvent.clear(entry)
    await userEvent.type(entry, '08:00')
    await userEvent.type(screen.getByLabelText('Motivo del ajuste'), 'Falla del biométrico')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onSave).toHaveBeenCalledWith({ entry_date: '2026-12-10', entry_time: '08:00', exit_date: '2026-12-10', exit_time: '16:09', note: 'Falla del biométrico' })
  })

  it('renders nothing while no novedad is selected', () => {
    render(<AdjustHoursDialog change={null} workerName="" busy={false} onSave={() => {}} onClose={() => {}} />)
    expect(screen.queryByLabelText('Nueva Hora Entrada')).not.toBeInTheDocument()
  })
})
