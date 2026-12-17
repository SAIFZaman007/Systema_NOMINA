import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import i18n from '../i18n'
import { SECONDARY_NAV } from './navigation'
import { placeholderModule } from './PlaceholderPage'
import { Sidebar } from './Sidebar'

vi.mock('../features/auth/AuthContext', () => ({
  useAuth: () => ({ user: { full_name: 'Administrador', email: 'admin@example.com', avatar_url: null }, logout: vi.fn() }),
}))

beforeAll(async () => {
  await i18n.changeLanguage('es')
})
afterEach(cleanup)

function renderApp(path = '/usuarios') {
  const router = createMemoryRouter(
    [
      {
        element: (
          <>
            <Sidebar />
            <Outlet />
          </>
        ),
        children: [
          { path: '/usuarios', element: null },
          { path: '/reportes', lazy: placeholderModule('reports') },
          { path: '/contratos', lazy: placeholderModule('contracts') },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  return render(<RouterProvider router={router} />)
}

describe('Sidebar: Reportes and Contratos', () => {
  it('lists Reportes and Contratos right after Usuarios, in the secondary group', () => {
    expect(SECONDARY_NAV.map((i) => i.to)).toEqual(['/configuracion', '/usuarios', '/reportes', '/contratos'])
    renderApp()
    const group = within(document.getElementById('secondary-nav') as HTMLElement)
    const links = group.getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/configuracion', '/usuarios', '/reportes', '/contratos'])
    expect(group.getByRole('link', { name: /Reportes\s*Genera una simulación de rol/ })).toBeInTheDocument()
    expect(group.getByRole('link', { name: /Contratos\s*Revisa y genera nuevos contratos laborales/ })).toBeInTheDocument()
  })

  it('collapses with the rest of the secondary group', async () => {
    renderApp()
    await userEvent.click(screen.getByRole('button', { name: 'Más módulos' }))
    expect(screen.queryByRole('link', { name: /Reportes/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Contratos/ })).not.toBeInTheDocument()
  })

  it.each([
    ['/reportes', 'Reportes'],
    ['/contratos', 'Contratos'],
  ])('%s opens a "Próximamente" placeholder', async (path, title) => {
    renderApp(path)
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByText('Próximamente')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a Turnos' })).toHaveAttribute('href', '/turnos')
  })

  it('has English labels', async () => {
    await i18n.changeLanguage('en')
    renderApp()
    expect(screen.getByRole('link', { name: /Reports\s*Run a payroll simulation/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Contracts\s*Review and create employment contracts/ })).toBeInTheDocument()
    await i18n.changeLanguage('es')
  })
})
