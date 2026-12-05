import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Dialog } from '../../components/Dialog'
import type { ShiftFilters } from './api'
import { TagPicker } from './TagsPopover'

type TriState = 'all' | 'true' | 'false'
const toTri = (v: boolean | undefined): TriState => (v === undefined ? 'all' : v ? 'true' : 'false')
const fromTri = (v: TriState) => (v === 'all' ? undefined : v === 'true')

interface Props {
  open: boolean
  /** Opens with the tag section in view (used by the "Filtrar Etiquetas" toolbar button). */
  focusTags?: boolean
  value: ShiftFilters
  onApply: (value: ShiftFilters) => void
  onClose: () => void
}

export function FiltersDialog({ open, focusTags = false, value, onApply, onClose }: Props) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onClose={onClose} title={t('shifts.filters.title')} size="sm">
      {open && <FiltersForm value={value} focusTags={focusTags} onApply={(v) => (onApply(v), onClose())} />}
    </Dialog>
  )
}

function FiltersForm({ value, focusTags, onApply }: { value: ShiftFilters; focusTags: boolean; onApply: (value: ShiftFilters) => void }) {
  const { t } = useTranslation()
  const [search, setSearch] = useState(value.search ?? '')
  const [transport, setTransport] = useState(toTri(value.has_transport))
  const [active, setActive] = useState(toTri(value.is_active))
  const [approved, setApproved] = useState(toTri(value.is_approved))
  const [tagIds, setTagIds] = useState<string[]>(value.tag_ids ?? [])

  const select = (id: string, label: string, state: TriState, set: (v: TriState) => void, yes: string, no: string) => (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-ink/70">
        {label}
      </label>
      <select id={id} value={state} onChange={(e) => set(e.target.value as TriState)} className="field text-left">
        <option value="all">{t('common.all')}</option>
        <option value="true">{yes}</option>
        <option value="false">{no}</option>
      </select>
    </div>
  )

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        onApply({
          ...value,
          search: search.trim() || undefined,
          has_transport: fromTri(transport),
          is_active: fromTri(active),
          is_approved: fromTri(approved),
          tag_ids: tagIds.length ? tagIds : undefined,
        })
      }}
    >
      <div>
        <label htmlFor="f-search" className="mb-1 block text-xs font-medium text-ink/70">
          {t('shifts.filters.search')}
        </label>
        <input id="f-search" type="search" value={search} maxLength={80} onChange={(e) => setSearch(e.target.value)} className="field text-left" />
      </div>
      {select('f-transport', t('shifts.filters.transport'), transport, setTransport, t('common.yes'), t('common.no'))}
      {select('f-active', t('shifts.filters.status'), active, setActive, t('shifts.filters.active'), t('shifts.filters.inactive'))}
      {select('f-approved', t('shifts.filters.approval'), approved, setApproved, t('shifts.filters.approved'), t('shifts.filters.pending'))}
      <fieldset
        ref={(node) => {
          if (node && focusTags) node.scrollIntoView({ block: 'nearest' })
        }}
      >
        <legend className="mb-1 block text-xs font-medium text-ink/70">{t('shifts.tags.filterTitle')}</legend>
        <div className="rounded-lg border border-line p-2.5">
          <TagPicker selected={tagIds} onChange={setTagIds} canCreate={false} />
        </div>
      </fieldset>
      <div className="flex justify-end gap-2 border-t border-black/5 pt-4">
        <Button variant="ghost" onClick={() => onApply({})}>
          {t('common.clear')}
        </Button>
        <Button type="submit">{t('common.apply')}</Button>
      </div>
    </form>
  )
}
