import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Dialog } from '../../components/Dialog'
import { Checkbox, SearchInput, Select } from '../../components/ui/Field'
import { Spinner } from '../../components/Spinner'
import { normalize } from '../../lib/mock'
import { fullName, type Person } from '../catalog/types'

interface PeoplePickerDialogProps {
  open: boolean
  title: string
  confirmLabel: string
  people: Person[]
  busy: boolean
  tone?: 'primary' | 'danger'
  onConfirm: (ids: string[]) => void
  onClose: () => void
}

/** Multi-select list of workers (used by Agregar and Quitar). */
export function PeoplePickerDialog({ open, title, confirmLabel, people, busy, tone = 'primary', onConfirm, onClose }: PeoplePickerDialogProps) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      {open && <PeoplePicker key={title} {...{ confirmLabel, people, busy, tone, onConfirm, onClose }} empty={t('schedules.noWorkers')} />}
    </Dialog>
  )
}

function PeoplePicker({
  confirmLabel,
  people,
  busy,
  tone,
  empty,
  onConfirm,
  onClose,
}: Omit<PeoplePickerDialogProps, 'open' | 'title'> & { empty: string }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const visible = useMemo(
    () => people.filter((p) => normalize(`${fullName(p)} ${p.cedula}`).includes(normalize(query))),
    [people, query],
  )
  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  return (
    <div className="space-y-3">
      <SearchInput label={t('schedules.searchWorker')} value={query} onChange={setQuery} />
      {visible.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink/60">{empty}</p>
      ) : (
        <ul className="max-h-72 divide-y divide-black/5 overflow-y-auto rounded-xl ring-1 ring-black/5">
          {visible.map((p) => (
            <li key={p.id} className="px-3 py-2">
              <Checkbox
                label={`${fullName(p)} · ${p.cedula}`}
                checked={selected.has(p.id)}
                onChange={(e) => toggle(p.id, e.target.checked)}
                className="w-full"
              />
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-xs text-ink/60">{t('schedules.selectedCount', { count: selected.size })}</span>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button variant={tone} disabled={busy || selected.size === 0} onClick={() => onConfirm([...selected])}>
            {busy && <Spinner className="size-4" />}
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

interface CopyFromDialogProps {
  open: boolean
  people: Person[]
  busy: boolean
  onConfirm: (sourceId: string, targetIds: string[]) => void
  onClose: () => void
}

/** "Copiar de Otro": copy one worker's week onto other workers. */
export function CopyFromDialog({ open, people, busy, onConfirm, onClose }: CopyFromDialogProps) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onClose={onClose} title={t('schedules.copyFrom.title')}>
      {open && <CopyFromForm {...{ people, busy, onConfirm, onClose }} />}
    </Dialog>
  )
}

function CopyFromForm({ people, busy, onConfirm, onClose }: Omit<CopyFromDialogProps, 'open'>) {
  const { t } = useTranslation()
  const [source, setSource] = useState('')
  const [targets, setTargets] = useState<Set<string>>(new Set())
  const candidates = people.filter((p) => p.id !== source)
  return (
    <div className="space-y-4">
      <Select
        label={t('schedules.copyFrom.source')}
        value={source}
        placeholder={t('schedules.copyFrom.sourcePlaceholder')}
        options={people.map((p) => ({ value: p.id, label: fullName(p) }))}
        onChange={(v) => {
          setSource(v)
          setTargets((prev) => new Set([...prev].filter((id) => id !== v)))
        }}
      />
      <fieldset disabled={!source}>
        <legend className="mb-1 text-[11px] font-medium tracking-wide text-ink-soft uppercase">{t('schedules.copyFrom.targets')}</legend>
        <div className="mb-2">
          <Checkbox
            label={t('shifts.selectAll')}
            checked={candidates.length > 0 && targets.size === candidates.length}
            onChange={(e) => setTargets(e.target.checked ? new Set(candidates.map((p) => p.id)) : new Set())}
          />
        </div>
        <ul className="max-h-60 divide-y divide-black/5 overflow-y-auto rounded-xl ring-1 ring-black/5 disabled:opacity-50">
          {candidates.map((p) => (
            <li key={p.id} className="px-3 py-2">
              <Checkbox
                label={fullName(p)}
                checked={targets.has(p.id)}
                onChange={(e) =>
                  setTargets((prev) => {
                    const next = new Set(prev)
                    if (e.target.checked) next.add(p.id)
                    else next.delete(p.id)
                    return next
                  })
                }
              />
            </li>
          ))}
        </ul>
      </fieldset>
      <p className="text-xs text-ink/60">{t('schedules.copyFrom.hint')}</p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button disabled={busy || !source || targets.size === 0} onClick={() => onConfirm(source, [...targets])}>
          {busy && <Spinner className="size-4" />}
          {t('schedules.copyFrom.confirm', { count: targets.size })}
        </Button>
      </div>
    </div>
  )
}
