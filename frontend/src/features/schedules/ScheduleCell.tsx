import { ChevronDown, ClipboardPaste, Copy, TriangleAlert } from 'lucide-react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'

import { Popover } from '../../components/Popover'
import type { Shift } from '../shifts/api'
import { shiftLabel, type CellIssue } from './logic'
import type { Assignment } from './types'

interface ScheduleCellProps {
  employeeName: string
  dayLabel: string
  value: Assignment | undefined
  shifts: Shift[]
  shiftById: Map<string, Shift>
  issues: CellIssue[] | undefined
  active: boolean
  readOnly: boolean
  canPaste: boolean
  onFocus: () => void
  onChange: (value: Assignment | null) => void
  onCopy: () => void
  onPaste: () => void
  onPasteRow: () => void
  onPasteColumn: () => void
}

const iconBtn =
  'grid size-6 place-items-center rounded text-ink/80 transition-colors hover:bg-black/5 hover:text-icon disabled:pointer-events-none disabled:opacity-35'

/** One day of one worker, drawn like the Figma card: shift picker, times, and the 4 small actions. */
export const ScheduleCell = memo(function ScheduleCell(props: ScheduleCellProps) {
  const { t } = useTranslation()
  const { value, shiftById, readOnly } = props
  const shift = value?.shift_id ? shiftById.get(value.shift_id) : undefined
  const dayOff = !!value?.day_off
  const issueText = props.issues?.map((i) => t(`schedules.issues.${i}`)).join(' · ')
  const summary = dayOff ? t('schedules.dayOff') : shift ? `${shift.name}, ${shiftLabel(shift)}` : t('schedules.unassigned')

  return (
    <div
      role="gridcell"
      aria-label={`${props.dayLabel} · ${props.employeeName}: ${summary}`}
      tabIndex={-1}
      onFocus={props.onFocus}
      onKeyDown={(e) => {
        const mod = e.ctrlKey || e.metaKey
        if (e.target instanceof HTMLSelectElement && !mod) return
        if (mod && e.key.toLowerCase() === 'c') {
          e.preventDefault()
          props.onCopy()
        } else if (mod && e.key.toLowerCase() === 'v' && !readOnly) {
          e.preventDefault()
          props.onPaste()
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && !readOnly && !(e.target instanceof HTMLSelectElement)) {
          e.preventDefault()
          props.onChange(null)
        }
      }}
      className={`group flex min-w-0 flex-col items-stretch gap-1 rounded-md p-0.5 outline-none ${props.active ? 'ring-2 ring-accent ring-offset-1' : ''}`}
    >
      <select
        aria-label={`${t('schedules.shift')} · ${props.dayLabel} · ${props.employeeName}`}
        value={dayOff ? '' : (value?.shift_id ?? '')}
        disabled={readOnly || dayOff}
        onChange={(e) => props.onChange(e.target.value ? { shift_id: e.target.value, day_off: false } : null)}
        className={`mx-auto h-6 w-full max-w-full cursor-pointer appearance-none truncate rounded border-b border-dashed bg-transparent px-1 text-center text-[11px] font-medium tracking-wide uppercase transition-colors hover:bg-black/[.03] focus:outline-none disabled:cursor-default ${
          props.active ? 'border-accent' : 'border-transparent'
        } ${shift ? 'text-ink' : 'text-ink/60'}`}
      >
        <option value="">{t('schedules.shift')}</option>
        {props.shifts.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
            {s.is_approved ? '' : ` (${t('schedules.unapprovedShift')})`}
          </option>
        ))}
        {/* Keep a deleted / deactivated shift visible instead of silently blanking the cell. */}
        {value?.shift_id && !shift && <option value={value.shift_id}>{t('schedules.missingShift')}</option>}
      </select>

      <div
        className={`relative flex min-h-[58px] flex-col justify-between rounded-lg border bg-white px-1.5 pt-1.5 pb-1 shadow-[0_1px_2px_rgba(0,0,0,.06)] transition-colors ${
          props.issues ? 'border-amber-400 bg-amber-50/60' : dayOff ? 'border-line bg-black/[.03]' : 'border-line'
        }`}
      >
        <p className={`text-center text-[11px] leading-[14px] whitespace-pre-line ${dayOff || !shift ? 'text-ink/45' : 'text-ink'}`}>
          {dayOff ? t('schedules.dayOff') : shift ? shiftLabel(shift).replace(' / ', ' /\n') : '—'}
        </p>
        {props.issues && (
          <span title={issueText} className="absolute top-1 right-1 text-amber-600">
            <TriangleAlert aria-hidden className="size-3.5" />
            <span className="sr-only">{issueText}</span>
          </span>
        )}
        <div className="mt-1 flex items-center justify-between">
          <button
            type="button"
            role="switch"
            aria-checked={dayOff}
            aria-label={`${t('schedules.dayOffToggle')} · ${props.dayLabel}`}
            title={t('schedules.dayOffToggle')}
            disabled={readOnly}
            onClick={() => props.onChange(dayOff ? null : { shift_id: null, day_off: true })}
            className="inline-flex h-6 items-center rounded px-0.5 hover:bg-black/5 disabled:pointer-events-none disabled:opacity-35"
          >
            <span aria-hidden className={`flex h-3.5 w-6 items-center rounded-full border px-px transition-colors ${dayOff ? 'border-icon bg-icon' : 'border-ink/70'}`}>
              <span className={`size-2.5 rounded-full transition-transform ${dayOff ? 'translate-x-2.5 bg-white' : 'bg-ink/70'}`} />
            </span>
          </button>
          <button type="button" className={iconBtn} onClick={props.onCopy} aria-label={`${t('schedules.copy')} · ${props.dayLabel}`} title={t('schedules.copy')}>
            <Copy aria-hidden className="size-3.5" />
          </button>
          <button
            type="button"
            className={iconBtn}
            onClick={props.onPaste}
            disabled={readOnly || !props.canPaste}
            aria-label={`${t('schedules.paste')} · ${props.dayLabel}`}
            title={t('schedules.paste')}
          >
            <ClipboardPaste aria-hidden className="size-3.5" />
          </button>
          <Popover
            label={t('schedules.moreActions')}
            trigger={({ id, open, toggle }) => (
              <button
                type="button"
                className={iconBtn}
                onClick={toggle}
                aria-expanded={open}
                aria-controls={id}
                disabled={readOnly}
                aria-label={`${t('schedules.moreActions')} · ${props.dayLabel}`}
              >
                <ChevronDown aria-hidden className="size-3.5" />
              </button>
            )}
          >
            {(close) => (
              <ul className="-m-1 flex flex-col text-sm">
                {[
                  { label: t('schedules.pasteRow'), run: props.onPasteRow, disabled: !props.canPaste },
                  { label: t('schedules.pasteColumn'), run: props.onPasteColumn, disabled: !props.canPaste },
                  { label: t('schedules.clearCell'), run: () => props.onChange(null), disabled: !value },
                ].map((item) => (
                  <li key={item.label}>
                    <button
                      type="button"
                      disabled={item.disabled}
                      onClick={() => {
                        item.run()
                        close()
                      }}
                      className="w-full rounded-lg px-2.5 py-2 text-left hover:bg-black/5 disabled:pointer-events-none disabled:text-ink/35"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Popover>
        </div>
      </div>
    </div>
  )
})
