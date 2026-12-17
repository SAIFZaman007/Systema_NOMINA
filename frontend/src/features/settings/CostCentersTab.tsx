import { ChevronRight, Pencil, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Dialog } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { useToast } from '../../components/Toast'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { FormField, inputClass } from '../../components/ui/Field'
import { Badge, EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { errorMessage } from '../../lib/api'
import { useCostCenters, useLocations } from '../catalog/api'
import type { CostCenter, Location } from '../catalog/types'
import { useCostCenterMutations, useLocationMutations } from './api'
import type { CostCenterInput } from './types'
import { AddButton, Card, SectionTitle } from './ui'

export function CostCentersTab({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const query = useCostCenters()
  const { remove } = useCostCenterMutations()
  const [editing, setEditing] = useState<CostCenter | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<CostCenter | null>(null)

  const locations = useLocations()
  const [addingLocation, setAddingLocation] = useState(false)

  if (query.isError || locations.isError)
    return <ErrorState message={t('settings.loadError')} onRetry={() => void Promise.all([query.refetch(), locations.refetch()])} />
  if (!query.data || !locations.data) return <SkeletonRows rows={4} />
  return (
    <div className="space-y-5">
    <Card>
      <SectionTitle>{t('settings.tabs.centers')}</SectionTitle>
      {canEdit && (
        <div className="mb-4 flex flex-wrap justify-between gap-3">
          <AddButton label={t('settings.mapping.addLocation')} onClick={() => setAddingLocation(true)} />
          <AddButton label={t('settings.mapping.addCenter')} onClick={() => setEditing(null)} />
        </div>
      )}
      <ul aria-label={t('settings.mapping.label')} className="space-y-3 sm:space-y-6 sm:px-6">
        {locations.data.map((l) => (
          <MappingRow key={l.id} location={l} centers={query.data} canEdit={canEdit} />
        ))}
      </ul>
      <p className="mt-4 text-xs text-ink/55">{t('settings.mapping.note')}</p>
    </Card>
    <Card>
      <SectionTitle>{t('settings.centers.registered')}</SectionTitle>
      {query.data.length === 0 ? (
        <EmptyState message={t('settings.centers.empty')} />
      ) : (
        <div className="relative overflow-x-auto rounded-xl bg-white ring-1 ring-black/5">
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
    </Card>
      <CostCenterDialog center={editing} onClose={() => setEditing(undefined)} />
      <LocationDialog open={addingLocation} centers={query.data} onClose={() => setAddingLocation(false)} />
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

/** "Local → Centro de costo": changing the select saves the mapping right away. */
function MappingRow({ location, centers, canEdit }: { location: Location; centers: CostCenter[]; canEdit: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { setCenter } = useLocationMutations()
  const id = useId()
  const current = location.cost_center_id ?? ''
  const busy = setCenter.isPending
  return (
    <li className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-6">
      <span id={`${id}-loc`} className="truncate rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink shadow-xs sm:px-4">
        {location.name}
      </span>
      <span aria-hidden className="flex w-8 items-center text-icon sm:w-48">
        <span className="h-0.5 flex-1 rounded bg-current" />
        <ChevronRight className="-ml-2.5 size-5" strokeWidth={2.25} />
      </span>
      <div className="relative">
        <label htmlFor={id} className="sr-only">
          {t('settings.mapping.centerFor', { local: location.name })}
        </label>
        <select
          id={id}
          value={current}
          disabled={!canEdit || busy}
          onChange={(e) =>
            setCenter.mutate(
              { id: location.id, centerId: e.target.value || null },
              { onSuccess: () => toast('success', t('settings.mapping.saved', { local: location.name })), onError: (err) => toast('error', errorMessage(err)) },
            )
          }
          className={`${inputClass} h-10 w-full`}
        >
          <option value="">{t('settings.mapping.unassigned')}</option>
          {centers
            .filter((c) => c.is_active || c.id === current)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
        {busy && <Spinner className="absolute top-1/2 right-8 size-4 -translate-y-1/2" />}
      </div>
    </li>
  )
}

function LocationDialog({ open, centers, onClose }: { open: boolean; centers: CostCenter[]; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onClose={onClose} title={t('settings.mapping.addLocation')} size="sm">
      {open && <LocationForm centers={centers} onDone={onClose} />}
    </Dialog>
  )
}

function LocationForm({ centers, onDone }: { centers: CostCenter[]; onDone: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { create } = useLocationMutations()
  const [name, setName] = useState('')
  const [centerId, setCenterId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError(t('common.required'))
    create.mutate(
      { name, cost_center_id: centerId || null },
      { onSuccess: () => (toast('success', t('settings.mapping.locationCreated')), onDone()), onError: (err) => setError(errorMessage(err)) },
    )
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label={t('settings.mapping.locationName')} htmlFor="loc-name" error={error ?? undefined}>
        <input id="loc-name" className={inputClass} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!error} autoFocus />
      </FormField>
      <FormField label={t('settings.tabs.centers')} htmlFor="loc-center">
        <select id="loc-center" className={inputClass} value={centerId} onChange={(e) => setCenterId(e.target.value)}>
          <option value="">{t('settings.mapping.unassigned')}</option>
          {centers
            .filter((c) => c.is_active)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </FormField>
      <div className="flex justify-end gap-2 border-t border-black/5 pt-4">
        <Button variant="ghost" onClick={onDone} disabled={create.isPending}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending && <Spinner className="size-4" />}
          {t('common.save')}
        </Button>
      </div>
    </form>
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
