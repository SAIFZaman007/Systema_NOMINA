import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { payrollService } from './service'
import { withEdit } from './calc'
import type { PayrollAdjustment, PayrollEntryEdit, PayrollRef, PayrollResult } from './types'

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

/**
 * Inline edit with an optimistic update: the row and totals change at once (same formulas as the
 * service) and roll back if the save fails.
 */
export function useUpdateEntry(ref: PayrollRef) {
  const qc = useQueryClient()
  const key = payrollKeys.get(ref)
  return useMutation({
    mutationFn: ({ employeeId, edit }: { employeeId: string; edit: PayrollEntryEdit }) => payrollService.updateEntry(ref, employeeId, edit),
    onMutate: async ({ employeeId, edit }) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<PayrollResult>(key)
      if (previous) qc.setQueryData(key, withEdit(previous, employeeId, edit))
      return { previous }
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) qc.setQueryData(key, context.previous)
    },
    onSuccess: (res) => qc.setQueryData(key, res),
  })
}

export const saveAdjustments = (ref: PayrollRef, adjustments: Record<string, PayrollAdjustment>) => payrollService.saveAdjustments(ref, adjustments)

export { payrollService }
