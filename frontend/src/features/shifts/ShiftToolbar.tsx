import { CircleCheck, Download, Funnel, Plus, Share, Tag } from 'lucide-react'
import { useRef, type ComponentType, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Spinner } from '../../components/Spinner'

interface ToolbarProps {
  canManage: boolean
  activeFilters: number
  tagIds: string[]
  busy: { upload: boolean; download: boolean; approve: boolean }
  onFilter: () => void
  onUpload: (file: File) => void
  onDownload: () => void
  onApprove: () => void
  onFilterTags: () => void
  onAdd: () => void
}

const item =
  'relative inline-flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-2 text-[13px] lg:px-3 lg:text-sm font-semibold whitespace-nowrap text-ink-soft transition-colors hover:bg-white/30 disabled:pointer-events-none disabled:opacity-50'

function Badge({ count }: { count: number }) {
  if (!count) return null
  return (
    <span className="absolute -top-1 -right-1 grid size-[18px] place-items-center rounded-full bg-icon text-[10px] font-bold text-white">
      {count}
    </span>
  )
}

function Action({ icon: Icon, label, busy, children, ...rest }: { icon: ComponentType<{ className?: string }>; label: string; busy?: boolean; children?: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={item} {...rest}>
      {busy ? <Spinner className="size-5 text-icon lg:size-6" /> : <Icon className="size-5 text-icon lg:size-6" />}
      {label}
      {children}
    </button>
  )
}

/** Gray gradient action bar from the Figma "Turnos" frame. */
export function ShiftToolbar(props: ToolbarProps) {
  const { t } = useTranslation()
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <div
      role="toolbar"
      aria-label={t('shifts.toolbar.label')}
      className="bg-toolbar flex items-center gap-1 overflow-x-auto rounded-2xl px-2 py-1.5 shadow-[0_4px_10px_rgba(0,0,0,.18)] [scrollbar-width:none] lg:justify-between lg:px-4"
    >
      <Action icon={Funnel} label={t('shifts.toolbar.filter')} onClick={props.onFilter}>
        <Badge count={props.activeFilters} />
      </Action>

      {props.canManage && (
        <>
          <Action icon={Share} label={t('shifts.toolbar.upload')} busy={props.busy.upload} onClick={() => fileRef.current?.click()} />
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) props.onUpload(file)
              e.target.value = ''
            }}
          />
        </>
      )}

      <Action icon={Download} label={t('shifts.toolbar.download')} busy={props.busy.download} onClick={props.onDownload} />

      {props.canManage && (
        <Action icon={CircleCheck} label={t('shifts.toolbar.approve')} busy={props.busy.approve} onClick={props.onApprove} />
      )}

      {/* Tag filtering lives in the main filter dialog (client request); this button opens it at the tags. */}
      <Action icon={Tag} label={t('shifts.toolbar.filterTags')} onClick={props.onFilterTags}>
        <Badge count={props.tagIds.length} />
      </Action>

      {props.canManage && <Action icon={Plus} label={t('shifts.toolbar.add')} onClick={props.onAdd} />}
    </div>
  )
}
