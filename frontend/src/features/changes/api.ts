import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { changesService, type ChangeImportRow } from './service'
import type { AdjustInput, ChangeFilters, ChangeStatus } from './types'

export const changesKeys = {
  all: ['changes'] as const,
  list: (filters: ChangeFilters, page: number) => ['changes', 'list', filters, page] as const,
  period: (location: string, month: string) => ['changes', 'period', location, month] as const,
}

export const useChanges = (filters: ChangeFilters | null, page: number, pageSize: number) =>
  useQuery({
    queryKey: changesKeys.list(filters ?? { location_id: '', month: '' }, page),
    queryFn: () => changesService.list(filters!, page, pageSize),
    enabled: !!filters,
    placeholderData: keepPreviousData,
  })

export const usePeriod = (location: string, month: string) =>
  useQuery({ queryKey: changesKeys.period(location, month), queryFn: () => changesService.period(location, month), enabled: !!location })

function useInvalidate() {
  const qc = useQueryClient()
  return () => Promise.all([qc.invalidateQueries({ queryKey: changesKeys.all }), qc.invalidateQueries({ queryKey: ['payroll'] })])
}

export function useSetStatus() {
  const invalidate = useInvalidate()
  return useMutation({ mutationFn: ({ ids, status }: { ids: string[]; status: ChangeStatus }) => changesService.setStatus(ids, status), onSuccess: invalidate })
}

export function useAdjustHours() {
  const invalidate = useInvalidate()
  return useMutation({ mutationFn: ({ id, input, by }: { id: string; input: AdjustInput; by: string }) => changesService.adjust(id, input, by), onSuccess: invalidate })
}

export function useAttach() {
  const invalidate = useInvalidate()
  return useMutation({ mutationFn: ({ id, file }: { id: string; file: File }) => changesService.attach(id, file), onSuccess: invalidate })
}

export function useClosePeriod() {
  const invalidate = useInvalidate()
  return useMutation({ mutationFn: ({ location, month }: { location: string; month: string }) => changesService.closePeriod(location, month), onSuccess: invalidate })
}

export function useImportChanges() {
  const invalidate = useInvalidate()
  return useMutation({ mutationFn: ({ location, rows }: { location: string; rows: ChangeImportRow[] }) => changesService.import(location, rows), onSuccess: invalidate })
}

export { changesService }
