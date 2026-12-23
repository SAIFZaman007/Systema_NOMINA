/**
 * Minimal typed fetch client.
 * - The access token lives only in memory (never in localStorage).
 * - The refresh token is an HttpOnly cookie scoped to /api/v1/auth.
 * - A 401 triggers one shared refresh attempt, then the request is retried once.
 */
import i18n from '../i18n'

/**
 * API root. Empty host = same origin (nginx or Vite proxies /api). When the site is hosted apart from the API,
 * e.g. as a static site, set VITE_API_BASE_URL at build time to the API's address: "https://api.example.com".
 * A trailing slash or a pasted "/api/v1" is ignored. VITE_API_URL is the previous name, still accepted.
 */
export function resolveApiBase(env: { VITE_API_BASE_URL?: string; VITE_API_URL?: string }): string {
  const host = env.VITE_API_BASE_URL?.trim() || env.VITE_API_URL?.trim() || ''
  return `${host.replace(/\/+$/, '').replace(/\/api\/v1$/, '')}/api/v1`
}

export const API_BASE = resolveApiBase(import.meta.env)

export class ApiError extends Error {
  readonly status: number
  readonly detail: unknown

  constructor(status: number, detail: unknown, message?: string) {
    super(message ?? (typeof detail === 'string' ? detail : `Request failed with status ${status}`))
    this.status = status
    this.detail = detail
  }
}

export interface Session {
  access_token: string
  expires_in: number
  user: User
}

export interface User {
  id: string
  email: string
  full_name: string
  role: 'admin' | 'th' | 'operativo'
  avatar_url: string | null
}

let accessToken: string | null = null
let refreshing: Promise<Session | null> | null = null
let onSessionLost: (() => void) | null = null

export const setAccessToken = (token: string | null) => {
  accessToken = token
}
export const setSessionLostHandler = (handler: (() => void) | null) => {
  onSessionLost = handler
}

export function refreshSession(): Promise<Session | null> {
  refreshing ??= fetch(`${API_BASE}/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then(async (res) => {
      if (!res.ok) return null
      const session = (await res.json()) as Session
      accessToken = session.access_token
      return session
    })
    .catch(() => null)
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

type Query = Record<string, string | number | boolean | string[] | undefined | null>

interface RequestOptions extends Omit<RequestInit, 'body'> {
  query?: Query
  body?: unknown
  raw?: boolean
}

function buildUrl(path: string, query?: Query) {
  const url = new URL(`${API_BASE}${path}`, window.location.origin)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) value.forEach((v) => url.searchParams.append(key, v))
    else url.searchParams.set(key, String(value))
  }
  return url.toString()
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const { query, body, raw, headers, ...init } = options
  const isForm = body instanceof FormData
  return fetch(buildUrl(path, query), {
    ...init,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Accept-Language': i18n.language,
      ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  })
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response: Response
  try {
    response = await send(path, options)
    if (response.status === 401 && accessToken !== null) {
      const session = await refreshSession()
      if (session) response = await send(path, options)
      else {
        accessToken = null
        onSessionLost?.()
      }
    }
  } catch {
    throw new ApiError(0, null, i18n.t('common.networkError'))
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    throw new ApiError(response.status, payload?.detail ?? payload?.error ?? null)
  }
  if (options.raw) return response as T
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** Human readable message for an error thrown by `request`. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return i18n.t('common.networkError')
    if (error.status === 403) return i18n.t('common.forbidden')
    if (typeof error.detail === 'string') return error.detail
    if (Array.isArray(error.detail) && typeof error.detail[0]?.msg === 'string') {
      return String(error.detail[0].msg).replace(/^Value error, /, '')
    }
  }
  return i18n.t('common.genericError')
}
