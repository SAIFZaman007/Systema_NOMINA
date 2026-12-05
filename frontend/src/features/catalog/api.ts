import { useQuery } from '@tanstack/react-query'

import { catalogService } from './service'

export const catalogKeys = {
  locations: ['catalog', 'locations'] as const,
  costCenters: ['catalog', 'cost-centers'] as const,
  people: ['catalog', 'workers', 'people'] as const,
  workers: (locationId?: string) => ['catalog', 'workers', locationId ?? 'all'] as const,
}

export const useLocations = () =>
  useQuery({ queryKey: catalogKeys.locations, queryFn: () => catalogService.locations(), staleTime: 5 * 60_000 })

export const useCostCenters = () =>
  useQuery({ queryKey: catalogKeys.costCenters, queryFn: () => catalogService.costCenters(), staleTime: 60_000 })

export const useWorkers = (locationId?: string) =>
  useQuery({ queryKey: catalogKeys.workers(locationId), queryFn: () => catalogService.workers(locationId), staleTime: 60_000 })

export const usePeople = () => useQuery({ queryKey: catalogKeys.people, queryFn: () => catalogService.people(), staleTime: 60_000 })
