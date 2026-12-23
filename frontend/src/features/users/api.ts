import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { usersService, type PersonInput, type UserFilters } from './service'

export const usersKeys = {
  all: ['users'] as const,
  list: (page: number, pageSize: number, filters: UserFilters) => ['users', 'list', page, pageSize, filters] as const,
}

export const useUsers = (page: number, pageSize: number, filters: UserFilters) =>
  useQuery({
    queryKey: usersKeys.list(page, pageSize, filters),
    queryFn: () => usersService.list(page, pageSize, filters),
    placeholderData: keepPreviousData,
  })

/** People are also the workers used by schedules, novedades and payroll: refresh those too. */
function useInvalidatePeople() {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: usersKeys.all }),
      qc.invalidateQueries({ queryKey: ['catalog', 'workers'] }),
      qc.invalidateQueries({ queryKey: ['payroll'] }),
    ])
}

export function useSaveUser() {
  const invalidate = useInvalidatePeople()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: PersonInput }) =>
      id ? usersService.update(id, input) : usersService.create(input),
    onSuccess: invalidate,
  })
}

export function useDeleteUsers() {
  const invalidate = useInvalidatePeople()
  return useMutation({ mutationFn: (ids: string[]) => usersService.remove(ids), onSuccess: invalidate })
}

export function useSyncUsers() {
  const invalidate = useInvalidatePeople()
  return useMutation({ mutationFn: () => usersService.sync(), onSuccess: invalidate })
}

export const useUploadDocument = () => useMutation({ mutationFn: (file: File) => usersService.uploadDocument(file) })

export const fetchAllUsers = (filters: UserFilters) => usersService.all(filters)
