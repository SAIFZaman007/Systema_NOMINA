import { useQueryClient } from '@tanstack/react-query'
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

import {
  request,
  refreshSession,
  setAccessToken,
  setSessionLostHandler,
  type Session,
  type User,
} from '../../lib/api'

interface LoginInput {
  email: string
  password: string
  remember_me: boolean
}

interface AuthState {
  user: User | null
  status: 'loading' | 'authenticated' | 'anonymous'
  canManage: boolean
  login: (input: LoginInput) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<AuthState['status']>('loading')

  const clear = useCallback(() => {
    setAccessToken(null)
    setUser(null)
    setStatus('anonymous')
    queryClient.clear()
  }, [queryClient])

  // Restore the session from the HttpOnly refresh cookie on first load.
  useEffect(() => {
    setSessionLostHandler(clear)
    let cancelled = false
    void refreshSession().then((session) => {
      if (cancelled) return
      setUser(session?.user ?? null)
      setStatus(session ? 'authenticated' : 'anonymous')
    })
    return () => {
      cancelled = true
      setSessionLostHandler(null)
    }
  }, [clear])

  const login = useCallback(async (input: LoginInput) => {
    const session = await request<Session>('/auth/login', { method: 'POST', body: input })
    setAccessToken(session.access_token)
    setUser(session.user)
    setStatus('authenticated')
  }, [])

  const logout = useCallback(async () => {
    try {
      await request('/auth/logout', { method: 'POST' })
    } finally {
      clear()
    }
  }, [clear])

  const value = useMemo<AuthState>(
    () => ({ user, status, canManage: user?.role === 'admin' || user?.role === 'th', login, logout }),
    [user, status, login, logout],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth() {
  const ctx = use(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
