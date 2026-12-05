import { Plus, Tag as TagIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Popover } from '../../components/Popover'
import { useToast } from '../../components/Toast'
import { errorMessage } from '../../lib/api'
import { useCreateTag, useTags } from './api'

interface TagPickerProps {
  selected: string[]
  onChange: (ids: string[]) => void
  canCreate: boolean
}

export function TagPicker({ selected, onChange, canCreate }: TagPickerProps) {
  const { t } = useTranslation()
  const toast = useToast()
  const { data: tags = [], isLoading } = useTags()
  const createTag = useCreateTag()
  const [name, setName] = useState('')

  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])

  const create = async () => {
    const value = name.trim()
    if (!value || createTag.isPending) return
    try {
      const tag = await createTag.mutateAsync(value)
      onChange([...selected, tag.id])
      setName('')
    } catch (error) {
      toast('error', errorMessage(error))
    }
  }

  return (
    <div className="space-y-2 text-sm">
      {isLoading ? (
        <p className="text-ink/50">{t('common.loading')}</p>
      ) : tags.length === 0 ? (
        <p className="text-ink/50">{t('shifts.tags.none')}</p>
      ) : (
        <ul className="max-h-48 space-y-0.5 overflow-y-auto">
          {tags.map((tag) => (
            <li key={tag.id}>
              <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 hover:bg-black/[.04]">
                <input
                  type="checkbox"
                  checked={selected.includes(tag.id)}
                  onChange={() => toggle(tag.id)}
                  className="size-4 accent-icon"
                />
                <span className="truncate">{tag.name}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {canCreate && (
        // Not a <form>: this picker is also rendered inside the "Agregar turno" form, and a nested form
        // made the "+" button submit (and close) the shift dialog instead of creating the tag.
        <div role="group" aria-label={t('shifts.tags.add')} className="flex gap-1.5 border-t border-black/5 pt-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              void create()
            }}
            maxLength={50}
            placeholder={t('shifts.tags.newPlaceholder')}
            aria-label={t('shifts.tags.newPlaceholder')}
            className="field h-8 text-left"
          />
          <button
            type="button"
            onClick={() => void create()}
            disabled={!name.trim() || createTag.isPending}
            aria-label={t('shifts.tags.add')}
            className="grid size-8 shrink-0 place-items-center rounded-md bg-icon text-white disabled:opacity-50"
          >
            <Plus className="size-4" />
          </button>
        </div>
      )}
    </div>
  )
}

/** The tag icon with a count, as in the Figma "Etiquetas" column. */
export function TagsCell({
  shiftName,
  selected,
  onChange,
  canEdit,
}: {
  shiftName: string
  selected: string[]
  onChange: (ids: string[]) => void
  canEdit: boolean
}) {
  const { t } = useTranslation()
  return (
    <Popover
      label={t('shifts.tags.manage', { name: shiftName })}
      trigger={({ id, open, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={id}
          aria-label={`${t('shifts.tags.manage', { name: shiftName })}: ${t('shifts.tags.count', { count: selected.length })}`}
          className="relative grid size-10 place-items-center rounded-lg text-ink transition-colors hover:bg-black/5"
        >
          <TagIcon aria-hidden className="size-6" strokeWidth={2} />
          <span className="absolute right-0.5 bottom-0 text-xs font-semibold">{selected.length}</span>
        </button>
      )}
    >
      {() => (
        <>
          <p className="mb-2 font-medium text-brand-navy">{t('shifts.tags.manage', { name: shiftName })}</p>
          {canEdit ? (
            <TagPicker selected={selected} onChange={onChange} canCreate />
          ) : (
            <SelectedTagList ids={selected} />
          )}
        </>
      )}
    </Popover>
  )
}

function SelectedTagList({ ids }: { ids: string[] }) {
  const { t } = useTranslation()
  const { data: tags = [] } = useTags()
  const names = tags.filter((tag) => ids.includes(tag.id))
  if (!names.length) return <p className="text-ink/50">{t('shifts.tags.none')}</p>
  return (
    <ul className="flex flex-wrap gap-1.5">
      {names.map((tag) => (
        <li key={tag.id} className="rounded-full bg-side-top px-2 py-0.5 text-xs text-side-text">
          {tag.name}
        </li>
      ))}
    </ul>
  )
}
