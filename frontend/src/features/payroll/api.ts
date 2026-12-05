import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { payrollService } from './service'
import type { PayrollAdjustment, PayrollRef, PayrollResult } from './types'

export const payrollKeys = { get: (ref: PayrollRef) => ['payroll', ref.location_id, ref.year, ref.month] as const }

export const usePayroll = (ref: PayrollRef | null) =>
  useQuery({
    queryKey: payrollKeys.get(ref ?? { location_id: '', year: 0, month: 0 }),
    queryFn: () => payrollService.get(ref!),
    enabled: !!ref,
  })

export function usePayrollAction<A>(ref: PayrollRef, action: (ref: PayrollRef, arg: A) => Promise<PayrollResult>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (arg: A) => action(ref, arg), onSuccess: (res) => qc.setQueryData(payrollKeys.get(ref), res) })
}

export const saveAdjustments = (ref: PayrollRef, adjustments: Record<string, PayrollAdjustment>) => payrollService.saveAdjustments(ref, adjustments)

export { payrollService }
