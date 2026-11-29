import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { request } from '../../lib/api'

export interface Tag {
  id: string
  name: string
}

export interface Shift {
  id: string
  name: string
  entry_time: string
  exit_time: string
  entry_time_2: string | null
  exit_time_2: string | null
  break_minutes: number
  has_transport: boolean
  is_active: boolean
  is_approved: boolean
  tags: Tag[]
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  pages: number
}

export interface ShiftFilters {
  search?: string
  has_transport?: boolean
  is_active?: boolean
  is_approved?: boolean
  tag_ids?: string[]
}

export type ShiftInput = Omit<Shift, 'id' | 'is_approved' | 'tags'> & { tag_ids: string[] }
export type ShiftPatch = Partial<ShiftInput>

export interface ImportResult {
  created: number
  updated: number
  errors: string[]
}

const keys = {
  all: ['shifts'] as const,
  list: (page: number, pageSize: number, filters: ShiftFilters) => ['shifts', 'list', page, pageSize, filters] as const,
  tags: ['tags'] as const,
}

export function useShifts(page: number, pageSize: number, filters: ShiftFilters) {
  return useQuery({
    queryKey: keys.list(page, pageSize, filters),
    queryFn: ({ signal }) =>
      request<Page<Shift>>('/shifts', { signal, query: { page, page_size: pageSize, ...filters } }),
    placeholderData: keepPreviousData,
  })
}

export function useTags() {
  return useQuery({ queryKey: keys.tags, queryFn: ({ signal }) => request<Tag[]>('/tags', { signal }), staleTime: 60_000 })
}

function useInvalidateShifts() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: keys.all })
}

export function useCreateShift() {
  const invalidate = useInvalidateShifts()
  return useMutation({
    mutationFn: (body: ShiftInput) => request<Shift>('/shifts', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

/** Inline edits update the cached row optimistically so the grid feels instant. */
export function useUpdateShift() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ShiftPatch }) =>
      request<Shift>(`/shifts/${id}`, { method: 'PATCH', body: patch }),
    onSuccess: (updated) => {
      qc.setQueriesData<Page<Shift>>({ queryKey: ['shifts', 'list'] }, (page) =>
        page ? { ...page, items: page.items.map((s) => (s.id === updated.id ? updated : s)) } : page,
      )
    },
    onError: () => qc.invalidateQueries({ queryKey: keys.all }),
  })
}

export function useDeleteShift() {
  const invalidate = useInvalidateShifts()
  return useMutation({
    mutationFn: (id: string) => request<void>(`/shifts/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

export function useApproveShifts() {
  const invalidate = useInvalidateShifts()
  return useMutation({
    mutationFn: (ids: string[]) => request<{ approved: number }>('/shifts/approve', { method: 'POST', body: { ids } }),
    onSuccess: invalidate,
  })
}

export function useImportShifts() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (file: File) => {
      const body = new FormData()
      body.append('file', file)
      return request<ImportResult>('/shifts/import', { method: 'POST', body })
    },
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: keys.all }), qc.invalidateQueries({ queryKey: keys.tags })]),
  })
}

export function useCreateTag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => request<Tag>('/tags', { method: 'POST', body: { name } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.tags }),
  })
}

export async function downloadShifts(filters: ShiftFilters) {
  const response = await request<Response>('/shifts/export', { query: { ...filters }, raw: true })
  const url = URL.createObjectURL(await response.blob())
  const link = Object.assign(document.createElement('a'), { href: url, download: 'turnos.csv' })
  link.click()
  URL.revokeObjectURL(url)
}
