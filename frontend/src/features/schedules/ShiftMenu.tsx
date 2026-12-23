import { Check } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { Shift } from '../shifts/api'
import { shiftLabel } from './logic'
import type { Assignment } from './types'

interface ShiftMenuProps {
  /** Shifts to offer: the active Turnos shifts after the tag filter, plus the cell's own shift. */
  shifts: Shift[]
  value: Assignment | undefined
  /** A shift tag filter is active on the page. */
  filtered: boolean
  canPaste: boolean
  onPick: (value: Assignment | null) => void
  onPasteRow: () => void
  onPasteColumn: () => void
  /** Closes the popover and gives focus back to the arrow button. */
  close: () => void
}

const ITEMS = '[role="menuitemradio"]:not(:disabled), [role="menuitem"]:not(:disabled)'
const item =
  'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left outline-none hover:bg-black/5 focus-visible:bg-black/[.06] focus-visible:ring-2 focus-visible:ring-accent/60 disabled:pointer-events-none disabled:text-ink/35'

/**
 * Content of the arrow-down popover of a schedule cell: LIBRE, the shifts created in Turnos, then the
 * existing paste / clear actions. Arrow keys, Home and End move between entries.
 */
export function ShiftMenu({ shifts, value, filtered, canPaste, onPick, onPasteRow, onPasteColumn, close }: ShiftMenuProps) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  const dayOff = !!value?.day_off
  const currentId = dayOff ? null : (value?.shift_id ?? null)

  // Start on the current choice so Enter keeps it and arrows move from it.
  // The popover is hidden until it has been positioned, so focus on the next frame.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const box = root.current
      const target = box?.querySelector<HTMLElement>('[aria-checked="true"]') ?? box?.querySelector<HTMLElement>(ITEMS)
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(root.current?.querySelectorAll<HTMLElement>(ITEMS) ?? [])]
    if (!items.length) return
    const index = items.indexOf(document.activeElement as HTMLElement)
    const go = (i: number) => {
      e.preventDefault()
      items[(i + items.length) % items.length]?.focus()
    }
    if (e.key === 'ArrowDown') go(index + 1)
    else if (e.key === 'ArrowUp') go(index < 0 ? items.length - 1 : index - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(items.length - 1)
    else if (e.key === 'Tab' || e.key === 'Escape') close()
  }

  const pick = (next: Assignment | null) => {
    onPick(next)
    close()
  }

  return (
    <div ref={root} onKeyDown={onKeyDown} className="-m-1 flex flex-col text-sm">
      <p aria-hidden className="px-2.5 pt-1 pb-1 text-[11px] font-medium tracking-wide text-ink/60 uppercase">
        {t('schedules.picker.title')}
        {filtered && <span className="font-normal tracking-normal normal-case"> · {t('schedules.picker.filtered')}</span>}
      </p>
      <ul
        role="menu"
        aria-label={filtered ? `${t('schedules.picker.title')} · ${t('schedules.picker.filtered')}` : t('schedules.picker.title')}
        className="max-h-72 overflow-y-auto"
      >
        <li role="none">
          <button type="button" role="menuitemradio" aria-checked={dayOff} onClick={() => pick({ shift_id: null, day_off: true })} className={item}>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold tracking-wide">{t('schedules.dayOff')}</span>
              <span className="text-[11px] text-ink/60">{t('schedules.picker.dayOffHint')}</span>
            </span>
            {dayOff && <Check aria-hidden className="size-4 shrink-0 text-icon" />}
          </button>
        </li>
        {shifts.map((s) => (
          <li key={s.id} role="none">
            <button
              type="button"
              role="menuitemradio"
              aria-checked={s.id === currentId}
              onClick={() => pick({ shift_id: s.id, day_off: false })}
              className={item}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">
                  {s.name}
                  {!s.is_approved && <span className="ml-1 text-[11px] font-normal text-amber-700">({t('schedules.unapprovedShift')})</span>}
                </span>
                <span className="text-[11px] text-ink/60 tabular-nums">{shiftLabel(s)}</span>
              </span>
              {s.id === currentId && <Check aria-hidden className="size-4 shrink-0 text-icon" />}
            </button>
          </li>
        ))}
        {shifts.length === 0 && (
          <li role="none" className="px-2.5 py-2 text-[13px] text-ink/60">
            {filtered ? t('schedules.picker.noneFiltered') : t('schedules.picker.none')}
          </li>
        )}
      </ul>
      <hr className="my-1 border-black/[.06]" />
      <ul role="menu" aria-label={t('schedules.moreActions')}>
        {[
          { label: t('schedules.pasteRow'), run: onPasteRow, disabled: !canPaste },
          { label: t('schedules.pasteColumn'), run: onPasteColumn, disabled: !canPaste },
          { label: t('schedules.clearCell'), run: () => onPick(null), disabled: !value },
        ].map((action) => (
          <li key={action.label} role="none">
            <button
              type="button"
              role="menuitem"
              disabled={action.disabled}
              onClick={() => {
                action.run()
                close()
              }}
              className={item}
            >
              {action.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
