import { CircleX, Search } from 'lucide-react'
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { normalize } from '../../lib/mock'
import type { Tag } from '../shifts/api'

interface ShiftTagFilterProps {
  tags: Tag[]
  loading: boolean
  /** Selected Turnos tag ids. */
  value: string[]
  /** "Ver todos los Turnos": the tags stay selected but are not applied. */
  showAll: boolean
  onChange: (ids: string[]) => void
  onShowAllChange: (showAll: boolean) => void
}

/**
 * Shift tag filter of the Asignar Horarios header (client design, Dec 22 2026): the "Ver todos los Turnos"
 * switch and a searchable "Etiquetas" box with a multi-select list. It narrows the shifts offered in every
 * cell (arrow-down menu and Horario select); the grid rows and existing assignments are not filtered.
 * Uses the Turnos tags with the same "any tag" rule as the Filtrar dialog of Turnos.
 */
export function ShiftTagFilter({ tags, loading, value, showAll, onChange, onShowAllChange }: ShiftTagFilterProps) {
  const { t } = useTranslation()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const matches = useMemo(() => {
    const q = normalize(query)
    return tags.filter((tag) => normalize(tag.name).includes(q))
  }, [tags, query])
  const selectedNames = tags.filter((tag) => value.includes(tag.id)).map((tag) => tag.name)
  const applied = value.length > 0 && !showAll
  const activeTag = open ? matches[active] : undefined

  const close = () => {
    setOpen(false)
    setQuery('')
    setActive(0)
  }
  const toggle = (tag: Tag) => onChange(value.includes(tag.id) ? value.filter((x) => x !== tag.id) : [...value, tag.id])
  const move = (index: number) => {
    setActive(index)
    document.getElementById(`${id}-${matches[index]?.id}`)?.scrollIntoView({ block: 'nearest' })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) setOpen(true)
      else if (matches.length) move(Math.min(Math.max(active + (e.key === 'ArrowDown' ? 1 : -1), 0), matches.length - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (activeTag) toggle(activeTag)
      else setOpen(true)
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      close()
    }
  }

  return (
    <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center sm:gap-4">
      <div className="flex items-center gap-2">
        <button
          id={`${id}-all`}
          type="button"
          role="switch"
          aria-checked={!applied}
          // With no tag selected every shift is already visible: turning the switch off means "let me choose tags".
          onClick={() => (value.length ? onShowAllChange(!showAll) : input.current?.focus())}
          className={`relative h-6 w-11 shrink-0 rounded-full border-2 transition-colors ${applied ? 'border-ink/50 bg-white' : 'border-icon bg-icon'}`}
        >
          <span aria-hidden className={`absolute top-1/2 size-4 -translate-y-1/2 rounded-full transition-all ${applied ? 'left-0.5 bg-ink/50' : 'left-[22px] bg-white'}`} />
        </button>
        <label htmlFor={`${id}-all`} className="cursor-pointer text-sm whitespace-nowrap text-ink">
          {t('schedules.tagFilter.showAll')}
        </label>
      </div>

      <div className="w-full sm:w-60">
        <div
          className="relative"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) close()
          }}
        >
          <label htmlFor={`${id}-input`} className={`absolute -top-2 left-3 z-10 bg-white px-1 text-[11px] leading-4 ${applied || open ? 'text-icon' : 'text-ink/60'}`}>
            {t('schedules.tagFilter.label')}
          </label>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink/70" />
          <input
            ref={input}
            id={`${id}-input`}
            type="text"
            role="combobox"
            autoComplete="off"
            aria-expanded={open}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-activedescendant={activeTag ? `${id}-${activeTag.id}` : undefined}
            aria-describedby={`${id}-hint ${id}-selection`}
            title={selectedNames.join(', ') || undefined}
            // The chosen tags are shown in place of the search text while the box is not being typed in.
            placeholder={selectedNames.join(', ') || t('schedules.tagFilter.placeholder')}
            value={query}
            maxLength={50}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onKeyDown={onKeyDown}
            className={`h-10 w-full rounded-md border bg-white pr-10 pl-9 text-base text-ellipsis text-ink focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none sm:text-sm ${
              applied ? 'border-accent placeholder:text-ink' : 'border-ink/30 placeholder:text-ink/50'
            }`}
          />
          {(query || value.length > 0) && (
            <button
              type="button"
              aria-label={t('schedules.tagFilter.clear')}
              onClick={() => {
                setQuery('')
                setActive(0)
                if (value.length) onChange([])
                input.current?.focus()
              }}
              className="absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center rounded-full text-ink/70 hover:bg-black/5"
            >
              <CircleX aria-hidden className="size-4" />
            </button>
          )}
          <span id={`${id}-selection`} className="sr-only">
            {applied ? t('schedules.tagFilter.active', { count: value.length }) : t('schedules.tagFilter.allVisible')}
          </span>

          {open && (
            <div
              // Keep the focus (and the typed text) in the box while ticking several tags or scrolling the list.
              onMouseDown={(e) => e.preventDefault()}
              className="absolute inset-x-0 top-full z-40 mt-1 max-h-64 overflow-y-auto rounded-md bg-white shadow-xl ring-1 ring-black/10"
            >
              {matches.length === 0 && (
                <p role="status" className="px-3 py-2.5 text-sm text-ink/60">
                  {loading ? t('common.loading') : tags.length ? t('schedules.tagFilter.noMatch') : t('shifts.tags.none')}
                </p>
              )}
              <ul id={`${id}-list`} role="listbox" aria-multiselectable aria-label={t('schedules.tagFilter.label')} className={matches.length ? 'bg-accent/10 py-1' : ''}>
                {matches.map((tag, i) => {
                  const checked = value.includes(tag.id)
                  return (
                    <li
                      key={tag.id}
                      id={`${id}-${tag.id}`}
                      role="option"
                      aria-selected={checked}
                      onClick={() => toggle(tag)}
                      onMouseEnter={() => setActive(i)}
                      className={`flex min-h-10 cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm text-ink ${i === active ? 'bg-accent/15' : ''}`}
                    >
                      <input type="checkbox" checked={checked} readOnly tabIndex={-1} aria-hidden className="pointer-events-none size-4 shrink-0 accent-icon" />
                      <span className="min-w-0 break-words">{tag.name}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
        <p id={`${id}-hint`} className="mt-1 text-[11px] leading-4 text-ink/60">
          {t('schedules.tagFilter.hint')}
        </p>
      </div>
    </div>
  )
}
