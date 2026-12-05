import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Dialog } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { useToast } from '../../components/Toast'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { FormField, inputClass } from '../../components/ui/Field'
import { Badge, EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { errorMessage } from '../../lib/api'
import { useCostCenters } from '../catalog/api'
import type { CostCenter } from '../catalog/types'
import { useCostCenterMutations } from './api'
import type { CostCenterInput } from './types'

export function CostCentersTab({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const query = useCostCenters()
  const { remove } = useCostCenterMutations()
  const [editing, setEditing] = useState<CostCenter | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<CostCenter | null>(null)

  if (query.isError) return <ErrorState message={t('settings.loadError')} onRetry={() => void query.refetch()} />
  if (!query.data) return <SkeletonRows rows={4} />
  return (
    <div className="mx-auto w-full max-w-2xl">
      {canEdit && (
        <div className="mb-3 flex justify-end">
          <Button onClick={() => setEditing(null)}>
            <Plus aria-hidden className="size-4" /> {t('settings.centers.add')}
          </Button>
        </div>
      )}
      {query.data.length === 0 ? (
        <EmptyState message={t('settings.centers.empty')} />
      ) : (
        <div className="relative overflow-x-auto rounded-xl bg-white">
          <table className="w-full min-w-[520px] text-sm">
            <caption className="sr-only">{t('settings.tabs.centers')}</caption>
            <thead className="text-left text-[13px] text-ink-soft">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t('settings.centers.code')}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t('settings.centers.name')}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t('settings.centers.iess')}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t('shifts.filters.status')}</th>
                <th scope="col" className="px-4 py-2.5"><span className="sr-only">{t('common.actions')}</span></th>
              </tr>
            </thead>
            <tbody className="bg-panel-row">
              {query.data.map((c) => (
                <tr key={c.id} className="border-t border-black/5">
                  <td className="px-4 py-2 font-medium tabular-nums">{c.code}</td>
                  <td className="px-4 py-2">{c.name}</td>
                  <td className="px-4 py-2 tabular-nums">{c.iess_code}</td>
                  <td className="px-4 py-2">{c.is_active ? <Badge tone="success">{t('shifts.filters.active')}</Badge> : <Badge>{t('shifts.inactive')}</Badge>}</td>
                  <td className="px-2 py-2 text-right whitespace-nowrap">
                    {canEdit && (
                      <>
                        <button type="button" onClick={() => setEditing(c)} aria-label={`${t('common.edit')} ${c.name}`} className="grid size-8 place-items-center rounded-lg text-icon hover:bg-black/5 [display:inline-grid]">
                          <Pencil aria-hidden className="size-4" />
                        </button>
                        <button type="button" onClick={() => setDeleting(c)} aria-label={`${t('common.delete')} ${c.name}`} className="grid size-8 place-items-center rounded-lg text-red-600 hover:bg-red-50 [display:inline-grid]">
                          <Trash2 aria-hidden className="size-4" />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <CostCenterDialog center={editing} onClose={() => setEditing(undefined)} />
      <ConfirmDialog
        open={!!deleting}
        title={t('settings.centers.delete')}
        confirmLabel={t('common.delete')}
        tone="danger"
        busy={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => (setDeleting(null), toast('success', t('settings.centers.deleted'))),
            onError: (e) => (setDeleting(null), toast('error', errorMessage(e))),
          })
        }
      >
        <p>{t('settings.centers.confirmDelete', { name: deleting?.name ?? '' })}</p>
      </ConfirmDialog>
    </div>
  )
}

function CostCenterDialog({ center, onClose }: { center: CostCenter | null | undefined; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Dialog open={center !== undefined} onClose={onClose} title={center ? t('settings.centers.edit') : t('settings.centers.add')} size="sm">
      {center !== undefined && <CostCenterForm key={center?.id ?? 'new'} center={center} onDone={onClose} />}
    </Dialog>
  )
}

function CostCenterForm({ center, onDone }: { center: CostCenter | null; onDone: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { create, update } = useCostCenterMutations()
  const [value, setValue] = useState<CostCenterInput>({
    code: center?.code ?? '',
    name: center?.name ?? '',
    iess_code: center?.iess_code ?? '',
    is_active: center?.is_active ?? true,
  })
  const [errors, setErrors] = useState<Partial<Record<keyof CostCenterInput, string>>>({})
  const busy = create.isPending || update.isPending

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = { ...value, code: value.code.trim().toUpperCase(), name: value.name.trim(), iess_code: value.iess_code.trim().toUpperCase() }
    const next: typeof errors = {}
    if (!/^[A-Z0-9-]{1,20}$/.test(clean.code)) next.code = t('settings.centers.codeInvalid')
    if (!clean.name) next.name = t('common.required')
    if (!clean.iess_code) next.iess_code = t('common.required')
    setErrors(next)
    if (Object.keys(next).length) return
    try {
      if (center) await update.mutateAsync({ id: center.id, input: clean })
      else await create.mutateAsync(clean)
      toast('success', t('common.saved'))
      onDone()
    } catch (error) {
      toast('error', errorMessage(error))
    }
  }

  const field = (key: 'code' | 'name' | 'iess_code', label: string, max: number) => (
    <FormField label={label} htmlFor={`cc-${key}`} error={errors[key]}>
      <input id={`cc-${key}`} className={inputClass} maxLength={max} value={value[key]} aria-invalid={!!errors[key]} onChange={(e) => setValue((v) => ({ ...v, [key]: e.target.value }))} />
    </FormField>
  )

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      {field('code', t('settings.centers.code'), 20)}
      {field('name', t('settings.centers.name'), 80)}
      {field('iess_code', t('settings.centers.iess'), 20)}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-icon" checked={value.is_active} onChange={(e) => setValue((v) => ({ ...v, is_active: e.target.checked }))} />
        {t('shifts.filters.active')}
      </label>
      <div className="flex justify-end gap-2 border-t border-black/5 pt-4">
        <Button variant="ghost" onClick={onDone} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={busy}>
          {busy && <Spinner className="size-4" />}
          {t('common.save')}
        </Button>
      </div>
    </form>
  )
}
