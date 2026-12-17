import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { catalogKeys } from '../catalog/api'
import { settingsService } from './service'
import type { CostCenterInput, HourRuleKey, HourRules, LocationInput, PaymentAccount, PayrollEmailTemplate, PayrollItemInput, PayrollSettings, PermissionMatrix } from './types'

/** One rule of "Reglas de Horas" with its value (a union, so key and value always match). */
export type HourRuleSave = { [K in HourRuleKey]: { key: K; value: HourRules[K] } }[HourRuleKey]

export const settingsKeys = {
  permissions: (userId: string) => ['settings', 'permissions', userId] as const,
  payroll: ['settings', 'payroll'] as const,
  hourRules: ['settings', 'hour-rules'] as const,
  items: ['settings', 'payroll-items'] as const,
  accounts: (q: string) => ['settings', 'accounts', q] as const,
  paymentAccounts: ['settings', 'payment-accounts'] as const,
  email: ['settings', 'payroll-email'] as const,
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

export function useSaveHourRule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ key, value }: HourRuleSave) => settingsService.saveHourRule(key, value as never),
    onSuccess: (saved) => {
      qc.setQueryData(settingsKeys.hourRules, saved)
      // Atrasos in the Rol depend on "Cobrar Atrasos".
      return qc.invalidateQueries({ queryKey: ['payroll'] })
    },
  })
}

export const usePayrollItems = () => useQuery({ queryKey: settingsKeys.items, queryFn: () => settingsService.payrollItems() })

export function usePayrollItemMutations() {
  const qc = useQueryClient()
  const onSuccess = () => qc.invalidateQueries({ queryKey: settingsKeys.items })
  return {
    create: useMutation({ mutationFn: (input: PayrollItemInput) => settingsService.createPayrollItem(input), onSuccess }),
    update: useMutation({ mutationFn: ({ id, input }: { id: string; input: PayrollItemInput }) => settingsService.updatePayrollItem(id, input), onSuccess }),
    setAccount: useMutation({ mutationFn: ({ id, code }: { id: string; code: string | null }) => settingsService.setItemAccount(id, code), onSuccess }),
  }
}

export const useAccounts = (query: string) =>
  useQuery({ queryKey: settingsKeys.accounts(query), queryFn: () => settingsService.accounts(query), staleTime: 60_000, placeholderData: (prev) => prev })

export const usePaymentAccounts = () => useQuery({ queryKey: settingsKeys.paymentAccounts, queryFn: () => settingsService.paymentAccounts() })

export function useSavePaymentAccount() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (value: PaymentAccount) => settingsService.savePaymentAccount(value), onSuccess: () => qc.invalidateQueries({ queryKey: settingsKeys.paymentAccounts }) })
}

export const useEmailTemplate = () => useQuery({ queryKey: settingsKeys.email, queryFn: () => settingsService.emailTemplate() })

export function useSaveEmailTemplate() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (value: PayrollEmailTemplate) => settingsService.saveEmailTemplate(value), onSuccess: (saved) => qc.setQueryData(settingsKeys.email, saved) })
}

export function useLocationMutations() {
  const qc = useQueryClient()
  const onSuccess = () => qc.invalidateQueries({ queryKey: catalogKeys.locations })
  return {
    create: useMutation({ mutationFn: (input: LocationInput) => settingsService.createLocation(input), onSuccess }),
    setCenter: useMutation({ mutationFn: ({ id, centerId }: { id: string; centerId: string | null }) => settingsService.setLocationCostCenter(id, centerId), onSuccess }),
  }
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
