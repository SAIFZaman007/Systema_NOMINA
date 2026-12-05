import { BadgeCheck, CircleAlert, EllipsisVertical, Pencil, Power, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Popover } from '../../components/Popover'
import { useToast } from '../../components/Toast'
import { errorMessage } from '../../lib/api'
import { hhmmToMinutes, minutesToHHMM, normalizeTime, toHHMM } from '../../lib/time'
import { useUpdateShift, type Shift, type ShiftPatch } from './api'
import { TagsCell } from './TagsPopover'

/** Desktop column template shared by the header and every row. */
export const GRID_COLS =
  'md:grid-cols-[24px_minmax(96px,1.3fr)_repeat(5,minmax(62px,1fr))_minmax(72px,.9fr)_52px_32px] md:gap-x-2 lg:gap-x-3'

type TimeKey = 'entry_time' | 'exit_time' | 'entry_time_2' | 'exit_time_2'

interface InlineInputProps {
  label: string
  value: string
  disabled: boolean
  readOnly: boolean
  placeholder?: string
  align?: 'left' | 'center'
  /** Return the normalised value to save, `undefined` to reject, or the same value to ignore. */
  parse: (raw: string) => string | undefined
  onCommit: (value: string) => void
  invalidMessage: string
}

/** Uncontrolled input that commits on blur / Enter and resets whenever the server value changes. */
function InlineInput({ label, value, disabled, readOnly, placeholder, align = 'center', parse, onCommit, invalidMessage }: InlineInputProps) {
  const toast = useToast()
  return (
    <input
      key={value}
      defaultValue={value}
      aria-label={label}
      disabled={disabled}
      readOnly={readOnly}
      placeholder={placeholder}
      inputMode={align === 'center' ? 'numeric' : 'text'}
      maxLength={align === 'center' ? 5 : 80}
      className={`field ${align === 'left' ? 'text-left' : ''}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          e.currentTarget.value = value
          e.currentTarget.blur()
        }
      }}
      onBlur={(e) => {
        const parsed = parse(e.currentTarget.value)
        if (parsed === undefined) {
          toast('error', invalidMessage)
          e.currentTarget.value = value
          return
        }
        e.currentTarget.value = parsed
        if (parsed !== value) onCommit(parsed)
      }}
    />
  )
}

interface ShiftRowProps {
  shift: Shift
  selected: boolean
  onSelect: (checked: boolean) => void
  canEdit: boolean
  onEdit: () => void
  onDelete: () => void
}

export function ShiftRow({ shift, selected, onSelect, canEdit, onEdit, onDelete }: ShiftRowProps) {
  const { t } = useTranslation()
  const toast = useToast()
  const update = useUpdateShift()
  const inactive = !shift.is_active
  const readOnly = !canEdit

  const save = (patch: ShiftPatch) =>
    update.mutate({ id: shift.id, patch }, { onError: (error) => toast('error', errorMessage(error)) })

  const timeCell = (key: TimeKey, label: string, optional: boolean) => (
    <Cell label={label} className="col-span-3 md:col-span-1">
      <InlineInput
        label={`${label} · ${shift.name}`}
        value={toHHMM(shift[key])}
        placeholder={optional ? t('shifts.na') : undefined}
        disabled={inactive}
        readOnly={readOnly}
        invalidMessage={t('shifts.invalidTime')}
        parse={(raw) => {
          const v = normalizeTime(raw)
          return v === null || (v === '' && !optional) ? undefined : v
        }}
        onCommit={(v) => {
          // The second segment is saved as a pair: clearing one side clears both.
          if (optional && v === '') save({ entry_time_2: null, exit_time_2: null })
          else save({ [key]: v } as ShiftPatch)
        }}
      />
    </Cell>
  )

  const nameInput = (
    <InlineInput
      label={`${t('shifts.columns.name')} · ${shift.name}`}
      value={shift.name}
      align="left"
      disabled={inactive}
      readOnly={readOnly}
      invalidMessage={t('shifts.form.nameRequired')}
      parse={(raw) => raw.trim() || undefined}
      onCommit={(name) => save({ name })}
    />
  )
  const menu = canEdit && (
    <RowMenu shift={shift} onEdit={onEdit} onDelete={onDelete} onToggle={() => save({ is_active: !shift.is_active })} />
  )

  return (
    <div
      role="row"
      aria-selected={selected}
      className={`grid grid-cols-6 gap-x-2.5 gap-y-2 rounded-xl border p-3 transition-colors md:items-center md:gap-y-0 md:rounded-none md:border-0 md:px-0 md:py-3 ${GRID_COLS} ${
        selected ? 'border-accent/40 bg-accent/[.03]' : 'border-line'
      } ${inactive ? 'text-muted' : ''}`}
    >
      <div role="cell" className="col-span-full flex items-center gap-2.5 md:col-span-1">
        <input
          type="checkbox"
          checked={selected}
          onChange={(e) => onSelect(e.target.checked)}
          aria-label={t('shifts.selectRow', { name: shift.name })}
          className="size-[18px] shrink-0 cursor-pointer rounded-sm accent-ink"
        />
        {/* Compact card header on phones: name, status and actions on one line. */}
        <div className="min-w-0 flex-1 md:hidden">{nameInput}</div>
        <span className="md:hidden">
          <StatusBadge shift={shift} />
        </span>
        <span className="md:hidden">{menu}</span>
      </div>

      <div role="cell" className="relative hidden min-w-0 md:block">
        {nameInput}
        <span className="absolute top-1/2 right-1.5 -translate-y-1/2">
          <StatusBadge shift={shift} />
        </span>
      </div>

      {timeCell('entry_time', t('shifts.columns.entry'), false)}
      {timeCell('exit_time', t('shifts.columns.exit'), false)}
      {timeCell('entry_time_2', t('shifts.columns.entry2'), true)}
      {timeCell('exit_time_2', t('shifts.columns.exit2'), true)}

      <Cell label={t('shifts.columns.break')} className="col-span-2 md:col-span-1">
        <InlineInput
          label={`${t('shifts.columns.break')} · ${shift.name}`}
          value={minutesToHHMM(shift.break_minutes)}
          disabled={inactive}
          readOnly={readOnly}
          invalidMessage={t('shifts.invalidTime')}
          parse={(raw) => {
            const v = normalizeTime(raw)
            return v === null ? undefined : v || '00:00'
          }}
          onCommit={(v) => save({ break_minutes: hhmmToMinutes(v) })}
        />
      </Cell>

      <Cell label={t('shifts.columns.transport')} className="col-span-2 md:col-span-1 md:justify-self-center">
        <button
          type="button"
          role="switch"
          aria-checked={shift.has_transport}
          aria-label={`${t('shifts.columns.transport')} · ${shift.name}`}
          title={shift.has_transport ? t('shifts.transportYes') : t('shifts.transportNo')}
          disabled={readOnly || inactive}
          onClick={() => save({ has_transport: !shift.has_transport })}
          className="inline-flex h-9 items-center gap-2 rounded-md px-1.5 text-sm whitespace-nowrap transition-colors enabled:hover:bg-black/5 disabled:cursor-default"
        >
          <span
            aria-hidden
            className={`grid size-[15px] shrink-0 place-items-center rounded-full border ${inactive ? 'border-muted' : 'border-ink'}`}
          >
            {shift.has_transport && <span className={`size-[9px] rounded-full ${inactive ? 'bg-muted' : 'bg-ink'}`} />}
          </span>
          {t('shifts.transportValue')}
        </button>
      </Cell>

      <Cell label={t('shifts.columns.tags')} className="col-span-2 md:col-span-1 md:justify-self-center">
        <TagsCell
          shiftName={shift.name}
          selected={shift.tags.map((tag) => tag.id)}
          canEdit={canEdit}
          onChange={(tag_ids) => save({ tag_ids })}
        />
      </Cell>

      <div role="cell" className="hidden justify-center md:flex">
        {menu}
      </div>
    </div>
  )
}

function Cell({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="cell" className={`min-w-0 ${className}`}>
      <span className="mb-1 block text-[11px] font-medium text-ink/55 md:hidden">{label}</span>
      {children}
    </div>
  )
}

function StatusBadge({ shift }: { shift: Shift }) {
  const { t } = useTranslation()
  if (!shift.is_active) return <span className="text-[11px] font-medium text-muted md:sr-only">{t('shifts.inactive')}</span>
  if (!shift.is_approved)
    return (
      <span title={t('shifts.pending')} className="inline-flex items-center text-ink/75">
        <CircleAlert aria-hidden className="size-4" />
        <span className="sr-only">{t('shifts.pending')}</span>
      </span>
    )
  return (
    <span title={t('shifts.approved')} className="inline-flex items-center text-accent">
      <BadgeCheck aria-hidden className="size-4" />
      <span className="sr-only">{t('shifts.approved')}</span>
    </span>
  )
}

function RowMenu({ shift, onEdit, onDelete, onToggle }: { shift: Shift; onEdit: () => void; onDelete: () => void; onToggle: () => void }) {
  const { t } = useTranslation()
  const item = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-black/[.04]'
  return (
    <Popover
      label={t('shifts.rowActions', { name: shift.name })}
      trigger={({ id, open, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={id}
          aria-label={t('shifts.rowActions', { name: shift.name })}
          className="grid size-8 place-items-center rounded-lg text-ink/60 hover:bg-black/5 hover:text-ink"
        >
          <EllipsisVertical className="size-4" />
        </button>
      )}
    >
      {(close) => (
        <div className="-m-1.5 w-auto text-ink">
          <button type="button" className={item} onClick={() => (close(), onEdit())}>
            <Pencil aria-hidden className="size-4 text-icon" /> {t('shifts.edit')}
          </button>
          <button type="button" className={item} onClick={() => (close(), onToggle())}>
            <Power aria-hidden className="size-4 text-icon" /> {shift.is_active ? t('shifts.deactivate') : t('shifts.activate')}
          </button>
          <button type="button" className={`${item} text-red-600`} onClick={() => (close(), onDelete())}>
            <Trash2 aria-hidden className="size-4" /> {t('shifts.delete')}
          </button>
        </div>
      )}
    </Popover>
  )
}
