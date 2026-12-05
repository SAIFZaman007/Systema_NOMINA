import { Search } from 'lucide-react'
import { useId, useMemo, useState } from 'react'

import { normalize } from '../../lib/mock'
import { fullName, type Person } from '../catalog/types'

/** Accessible search-as-you-type user picker (WAI-ARIA combobox with listbox popup). */
export function UserCombobox({ people, label, onSelect }: { people: Person[]; label: string; onSelect: (p: Person) => void }) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const matches = useMemo(() => {
    const q = normalize(query)
    return people.filter((p) => normalize(`${fullName(p)} ${p.cedula} ${p.email ?? ''}`).includes(q)).slice(0, 8)
  }, [people, query])

  const choose = (p: Person | undefined) => {
    if (!p) return
    onSelect(p)
    setQuery('')
    setOpen(false)
  }

  return (
    <div className="relative">
      <input
        role="combobox"
        aria-label={label}
        aria-expanded={open && matches.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && matches[active] ? `${id}-${matches[active]!.id}` : undefined}
        aria-autocomplete="list"
        placeholder={label}
        value={query}
        maxLength={80}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setOpen(true)
            setActive((a) => Math.min(a + 1, matches.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            choose(matches[active])
          } else if (e.key === 'Escape') setOpen(false)
        }}
        className="h-10 w-full rounded-full border border-line bg-white pr-10 pl-4 text-sm text-ink-soft shadow-xs placeholder:text-ink/40 focus:border-accent focus:outline-none"
      />
      <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-ink/70" />
      {open && matches.length > 0 && (
        <ul id={`${id}-list`} role="listbox" aria-label={label} className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl bg-white p-1 shadow-xl ring-1 ring-black/10">
          {matches.map((p, i) => (
            <li
              key={p.id}
              id={`${id}-${p.id}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(p)}
              onMouseEnter={() => setActive(i)}
              className="cursor-pointer rounded-lg px-3 py-2 text-sm aria-selected:bg-accent/10"
            >
              <span className="block font-medium">{fullName(p)}</span>
              <span className="block text-xs text-ink/55">
                {p.cedula} · {p.email ?? '—'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
