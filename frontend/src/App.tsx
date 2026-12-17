import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { RouterProvider } from 'react-router/dom'

import { AppLayout } from './components/AppLayout'
import { PRIMARY_NAV, SECONDARY_NAV, type NavItem } from './components/navigation'
import { placeholderModule } from './components/PlaceholderPage'
import { ToastProvider } from './components/Toast'
import { ApiError } from './lib/api'
import { AuthProvider } from './features/auth/AuthContext'
import { RequireAuth } from './features/auth/RequireAuth'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
    },
  },
})

/** One code-split page per sidebar entry; Reportes and Contratos show a "Próximamente" placeholder. */
const MODULES: Record<NavItem['key'], () => Promise<{ Component: ComponentType }>> = {
  shifts: () => import('./features/shifts/TurnosPage').then((m) => ({ Component: m.TurnosPage })),
  schedules: () => import('./features/schedules/SchedulesPage').then((m) => ({ Component: m.SchedulesPage })),
  payroll: () => import('./features/payroll/PayrollPage').then((m) => ({ Component: m.PayrollPage })),
  settings: () => import('./features/settings/SettingsPage').then((m) => ({ Component: m.SettingsPage })),
  users: () => import('./features/users/UsersPage').then((m) => ({ Component: m.UsersPage })),
  changes: () => import('./features/changes/ChangesPage').then((m) => ({ Component: m.ChangesPage })),
  reports: placeholderModule('reports'),
  contracts: placeholderModule('contracts'),
}

const NAV = [...PRIMARY_NAV, ...SECONDARY_NAV]

// Route modules are code-split and loaded on demand.
const router = createBrowserRouter([
  { path: '/login', lazy: () => import('./features/auth/LoginPage').then((m) => ({ Component: m.LoginPage })) },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <Navigate to="/turnos" replace /> },
          ...NAV.map((item) => ({ path: item.to.slice(1), lazy: MODULES[item.key] })),
          { path: '*', element: <Navigate to="/turnos" replace /> },
        ],
      },
    ],
  },
])

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  )
}
