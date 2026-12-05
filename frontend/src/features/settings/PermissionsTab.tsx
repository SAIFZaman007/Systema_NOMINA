import { Minus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { useToast } from '../../components/Toast'
import { ErrorState, SkeletonRows } from '../../components/ui/States'
import { errorMessage } from '../../lib/api'
import { usePeople } from '../catalog/api'
import { fullName, type Person } from '../catalog/types'
import { usePermissions, useSavePermissions } from './api'
import { isApplicable, PERMISSION_ACTIONS, PERMISSION_MODULES, type PermissionMatrix } from './types'
import { UserCombobox } from './UserCombobox'

export function PermissionsTab({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation()
  const people = usePeople()
  const [person, setPerson] = useState<Person | null>(null)

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5">
      <div className="w-full max-w-sm">
        <UserCombobox people={people.data ?? []} label={t('settings.permissions.search')} onSelect={setPerson} />
      </div>
      {person ? <Matrix key={person.id} person={person} canEdit={canEdit} /> : <p className="py-10 text-center text-sm text-side-text">{t('settings.permissions.pick')}</p>}
    </div>
  )
}

function Matrix({ person, canEdit }: { person: Person; canEdit: boolean }) {
  const { t } = useTranslation()
  const query = usePermissions(person.id)
  if (query.isError) return <ErrorState message={t('settings.loadError')} onRetry={() => void query.refetch()} />
  if (!query.data) return <SkeletonRows rows={10} className="h-6 w-full max-w-md" />
  return <MatrixEditor key={query.data.updated_at ?? 'default'} person={person} saved={query.data.matrix} canEdit={canEdit} />
}

function MatrixEditor({ person, saved, canEdit }: { person: Person; saved: PermissionMatrix; canEdit: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const save = useSavePermissions()
  const [draft, setDraft] = useState<PermissionMatrix>(() => structuredClone(saved))

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
  const toggle = (module: (typeof PERMISSION_MODULES)[number], action: (typeof PERMISSION_ACTIONS)[number], value: boolean) =>
    setDraft((d) => {
      const next = structuredClone(d)
      next[module][action] = value
      // Any write permission implies being able to view the module.
      if (value && action !== 'view') next[module].view = true
      if (!value && action === 'view') for (const a of PERMISSION_ACTIONS) next[module][a] = false
      return next
    })

  return (
    <div className="w-full max-w-md">
      <div className="relative overflow-x-auto rounded-lg bg-white">
        <table className="w-full min-w-[380px] text-sm">
          <caption className="px-2 pt-2 pb-1 text-left text-base font-medium tracking-wide text-ink uppercase">
            {t('settings.permissions.user', { name: fullName(person) })}
          </caption>
          <thead>
            <tr className="text-[13px] tracking-wider uppercase">
              <th scope="col" className="px-2 py-1.5 text-left font-medium">
                {t('settings.permissions.permission')}
              </th>
              {PERMISSION_ACTIONS.map((a) => (
                <th key={a} scope="col" className="px-2 py-1.5 text-center font-medium">
                  {t(`settings.permissions.actions.${a}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="bg-panel-row">
            {PERMISSION_MODULES.map((m) => (
              <tr key={m}>
                <th scope="row" className="px-2.5 py-1.5 text-left text-[13px] font-normal">
                  {t(`settings.permissions.modules.${m}`)}
                </th>
                {PERMISSION_ACTIONS.map((a) => (
                  <td key={a} className="px-2 py-1.5 text-center">
                    {isApplicable(m, a) ? (
                      <input
                        type="checkbox"
                        checked={draft[m][a]}
                        disabled={!canEdit}
                        onChange={(e) => toggle(m, a, e.target.checked)}
                        aria-label={`${t(`settings.permissions.modules.${m}`)} · ${t(`settings.permissions.actions.${a}`)}`}
                        className="size-4 cursor-pointer accent-plum disabled:cursor-default"
                      />
                    ) : (
                      <span title={t('settings.permissions.na')} className="inline-flex text-ink/60">
                        <Minus aria-hidden className="size-4" />
                        <span className="sr-only">{t('settings.permissions.na')}</span>
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canEdit && (
        <div className="mt-4 flex items-center justify-end gap-2">
          {dirty && <span className="mr-auto text-xs text-side-text">{t('common.unsaved')}</span>}
          <Button variant="ghost" disabled={!dirty || save.isPending} onClick={() => setDraft(structuredClone(saved))}>
            {t('common.discard')}
          </Button>
          <Button
            disabled={!dirty || save.isPending}
            onClick={() => save.mutate({ userId: person.id, matrix: draft }, { onSuccess: () => toast('success', t('common.saved')), onError: (e) => toast('error', errorMessage(e)) })}
          >
            {save.isPending && <Spinner className="size-4" />}
            {t('common.save')}
          </Button>
        </div>
      )}
      <p className="mt-3 text-xs text-side-text">{t('settings.permissions.note')}</p>
    </div>
  )
}
