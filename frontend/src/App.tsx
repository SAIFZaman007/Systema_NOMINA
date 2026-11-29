import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, Navigate } from 'react-router'
import { RouterProvider } from 'react-router/dom'

import { AppLayout } from './components/AppLayout'
import { PRIMARY_NAV, SECONDARY_NAV } from './components/navigation'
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

const pending = [...PRIMARY_NAV, ...SECONDARY_NAV].filter((item) => item.key !== 'shifts')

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
          { path: 'turnos', lazy: () => import('./features/shifts/TurnosPage').then((m) => ({ Component: m.TurnosPage })) },
          ...pending.map((item) => ({ path: item.to.slice(1), element: <PlaceholderPage navKey={item.key} /> })),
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
