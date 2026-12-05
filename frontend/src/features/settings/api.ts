import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { catalogKeys } from '../catalog/api'
import { settingsService } from './service'
import type { CostCenterInput, HourRules, PayrollSettings, PermissionMatrix } from './types'

export const settingsKeys = {
  permissions: (userId: string) => ['settings', 'permissions', userId] as const,
  payroll: ['settings', 'payroll'] as const,
  hourRules: ['settings', 'hour-rules'] as const,
}

export const usePermissions = (userId: string | null) =>
  useQuery({
    queryKey: settingsKeys.permissions(userId ?? ''),
    queryFn: () => settingsService.permissions(userId!),
    enabled: !!userId,
  })

export function useSavePermissions() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, matrix }: { userId: string; matrix: PermissionMatrix }) => settingsService.savePermissions(userId, matrix),
    onSuccess: (saved) => qc.setQueryData(settingsKeys.permissions(saved.user_id), saved),
  })
}

export const usePayrollSettings = () => useQuery({ queryKey: settingsKeys.payroll, queryFn: () => settingsService.payroll() })

export function useSavePayrollSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (value: PayrollSettings) => settingsService.savePayroll(value),
    onSuccess: (saved) => {
      qc.setQueryData(settingsKeys.payroll, saved)
      return qc.invalidateQueries({ queryKey: ['payroll'] })
    },
  })
}

export const useHourRules = () => useQuery({ queryKey: settingsKeys.hourRules, queryFn: () => settingsService.hourRules() })

export function useSaveHourRules() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (value: HourRules) => settingsService.saveHourRules(value),
    onSuccess: (saved) => qc.setQueryData(settingsKeys.hourRules, saved),
  })
}

export function useCostCenterMutations() {
  const qc = useQueryClient()
  const onSuccess = () => qc.invalidateQueries({ queryKey: catalogKeys.costCenters })
  return {
    create: useMutation({ mutationFn: (input: CostCenterInput) => settingsService.createCostCenter(input), onSuccess }),
    update: useMutation({
      mutationFn: ({ id, input }: { id: string; input: CostCenterInput }) => settingsService.updateCostCenter(id, input),
      onSuccess,
    }),
    remove: useMutation({ mutationFn: (id: string) => settingsService.deleteCostCenter(id), onSuccess }),
  }
}
