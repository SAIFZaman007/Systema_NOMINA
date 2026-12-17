/**
 * In-browser mock backend used by the Milestone 2 modules until the real API lands (Milestone 3).
 *
 * Every feature talks to a typed `*Service` interface. Today those interfaces are implemented here,
 * in memory, with simulated latency and real error codes (ApiError 404/409/422) so loading, error and
 * conflict states behave exactly like they will against the backend. In Milestone 3 each service is
 * re-implemented with `request()` from ./api and no component has to change.
 *
 * Data is kept per browser tab in sessionStorage, so a demo survives reloads but never leaks across
 * users or tabs. Nothing sensitive is stored.
 */
import { ApiError } from './api'

const STORAGE_PREFIX = 'sn-mock-v1:'

export const delay = (ms = 220 + Math.random() * 260) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export const uid = () => crypto.randomUUID()

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  pages: number
}

export function paginate<T>(rows: T[], page: number, pageSize: number): Page<T> {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(Math.max(1, page), pages)
  return {
    items: rows.slice((current - 1) * pageSize, current * pageSize),
    total: rows.length,
    page: current,
    page_size: pageSize,
    pages,
  }
}

export const notFound = (what = 'Recurso') => new ApiError(404, `${what} no encontrado.`)
export const conflict = (detail: string) => new ApiError(409, detail)
export const invalid = (detail: string) => new ApiError(422, detail)

/** A small persisted table. `seed` runs only when the tab has no data yet. */
export function createTable<T>(name: string, seed: () => T[]) {
  const key = STORAGE_PREFIX + name
  let rows: T[] | null = null

  const persist = () => {
    try {
      sessionStorage.setItem(key, JSON.stringify(rows))
    } catch {
      /* storage full or disabled: keep working in memory */
    }
  }
  const load = (): T[] => {
    if (rows) return rows
    let raw: string | null = null
    try {
      raw = sessionStorage.getItem(key)
    } catch {
      /* storage disabled: seed in memory */
    }
    if (raw) {
      try {
        rows = JSON.parse(raw) as T[]
        return rows
      } catch {
        /* corrupt entry: reseed below */
      }
    }
    rows = seed()
    // Persist the seed right away: seeds use random ids, so a table that is only seeded again after a
    // reload would no longer match the ids other tables saved (e.g. novedades → people).
    persist()
    return rows
  }

  return {
    all: (): T[] => structuredClone(load()),
    replace(next: T[]) {
      rows = structuredClone(next)
      persist()
    },
    update(mutator: (rows: T[]) => T[] | void) {
      const draft = structuredClone(load())
      rows = mutator(draft) ?? draft
      persist()
    },
  }
}

/** A persisted single value (settings documents). */
export function createRecord<T>(name: string, seed: () => T) {
  const table = createTable<T>(name, () => [seed()])
  return {
    // Defaults first, so a document saved before a field was added still loads with that field.
    get: (): T => {
      const stored = table.all()[0]
      return stored && typeof stored === 'object' ? { ...seed(), ...stored } : (stored ?? seed())
    },
    set: (value: T) => table.replace([value]),
  }
}

/** Deterministic pseudo-random generator so seeded demo data is stable between reloads. */
export function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

export const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
