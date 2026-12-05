import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { request } from '../../lib/api'
import type { Page, Shift } from '../shifts/api'
import { applyChanges } from './logic'
import { schedulesService } from './service'
import type { CellChange, ScheduleWeek, WeekRef } from './types'

export const scheduleKeys = {
  week: (ref: WeekRef) => ['schedules', ref.location_id, ref.week_start] as const,
  shiftCatalog: ['schedules', 'shift-catalog'] as const,
}

export const useScheduleWeek = (ref: WeekRef | null) =>
  useQuery({
    queryKey: scheduleKeys.week(ref ?? { location_id: '', week_start: '' }),
    queryFn: () => schedulesService.week(ref!),
    enabled: !!ref,
  })

/**
 * Active shifts from the real Turnos API (Milestone 1 backend), all pages.
 * Shares the `shifts` cache prefix so edits in Turnos refresh this list.
 */
export const useShiftCatalog = () =>
  useQuery({
    queryKey: ['shifts', 'catalog'],
    queryFn: async ({ signal }) => {
      const items: Shift[] = []
      for (let page = 1; ; page++) {
        const res = await request<Page<Shift>>('/shifts', { signal, query: { page, page_size: 100, is_active: true } })
        items.push(...res.items)
        if (page >= res.pages) break
      }
      return items.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }))
    },
    staleTime: 60_000,
  })

/** Cell edits are applied optimistically so the grid reacts instantly; errors roll back. */
export function useSetCells(ref: WeekRef) {
  const qc = useQueryClient()
  const key = scheduleKeys.week(ref)
  return useMutation({
    mutationFn: (changes: CellChange[]) => schedulesService.setCells(ref, changes),
    onMutate: async (changes) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<ScheduleWeek>(key)
      if (previous) qc.setQueryData(key, applyChanges(previous, changes))
      return { previous }
    },
    onError: (_error, _changes, context) => context?.previous && qc.setQueryData(key, context.previous),
    onSuccess: (week) => qc.setQueryData(key, week),
  })
}

/** Generic week action whose response is the updated week. */
export function useWeekAction<A>(ref: WeekRef, action: (ref: WeekRef, arg: A) => Promise<ScheduleWeek>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (arg: A) => action(ref, arg),
    onSuccess: (week) => qc.setQueryData(scheduleKeys.week(ref), week),
  })
}

export { schedulesService }
