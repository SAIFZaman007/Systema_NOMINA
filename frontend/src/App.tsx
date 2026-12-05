import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { RouterProvider } from 'react-router/dom'

import { AppLayout } from './components/AppLayout'
import { PRIMARY_NAV, SECONDARY_NAV, type NavItem } from './components/navigation'
import { PlaceholderPage } from './components/PlaceholderPage'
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

/** Modules delivered so far; the remaining sidebar entries keep the placeholder page. */
const MODULES: Partial<Record<NavItem['key'], () => Promise<{ Component: ComponentType }>>> = {
  shifts: () => import('./features/shifts/TurnosPage').then((m) => ({ Component: m.TurnosPage })),
  schedules: () => import('./features/schedules/SchedulesPage').then((m) => ({ Component: m.SchedulesPage })),
  payroll: () => import('./features/payroll/PayrollPage').then((m) => ({ Component: m.PayrollPage })),
  settings: () => import('./features/settings/SettingsPage').then((m) => ({ Component: m.SettingsPage })),
  users: () => import('./features/users/UsersPage').then((m) => ({ Component: m.UsersPage })),
  changes: () => import('./features/changes/ChangesPage').then((m) => ({ Component: m.ChangesPage })),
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
          ...NAV.map((item) => {
            const load = MODULES[item.key]
            return load ? { path: item.to.slice(1), lazy: load } : { path: item.to.slice(1), element: <PlaceholderPage navKey={item.key} /> }
          }),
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
