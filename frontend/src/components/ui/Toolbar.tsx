import { useRef, type ComponentType, type ReactNode } from 'react'

import { Spinner } from '../Spinner'

type Icon = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>

/** Gray gradient action bar shared by every module (same look as the M1 Turnos toolbar). */
export function Toolbar({ label, children, className = '', wrap = false }: { label: string; children: ReactNode; className?: string; wrap?: boolean }) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      className={`bg-toolbar flex items-center gap-1 rounded-2xl px-2 py-1.5 shadow-[0_4px_10px_rgba(0,0,0,.18)] ${wrap ? 'flex-wrap' : 'relative overflow-x-auto [scrollbar-width:thin]'} ${className}`}
    >
      {children}
    </div>
  )
}

interface ToolbarButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: Icon
  label: string
  busy?: boolean
  /** "stacked" = icon above a two-line label (Asignar Horarios, Novedades); "inline" = icon left of label. */
  layout?: 'inline' | 'stacked'
  badge?: number
}

export function ToolbarButton({ icon: IconCmp, label, busy, layout = 'inline', badge, className = '', ...rest }: ToolbarButtonProps) {
  const stacked = layout === 'stacked'
  return (
    <button
      type="button"
      {...rest}
      aria-busy={busy || undefined}
      className={`relative inline-flex shrink-0 rounded-xl text-ink-soft transition-colors hover:bg-white/30 focus-visible:bg-white/30 disabled:pointer-events-none disabled:opacity-45 ${
        stacked
          ? 'w-[70px] flex-col items-center gap-0.5 px-1 py-1.5 text-center text-[11px] leading-[13px] font-semibold'
          : 'items-center gap-2 px-2.5 py-2 text-left text-[13px] leading-4 font-semibold'
      } ${className}`}
    >
      {busy ? <Spinner className="size-5 shrink-0 text-icon" /> : <IconCmp aria-hidden className="size-5 shrink-0 text-icon" />}
      <span className={stacked ? 'line-clamp-2' : 'max-w-[5.75rem]'}>{label}</span>
      {!!badge && (
        <span className="absolute -top-0.5 right-0 grid size-[18px] place-items-center rounded-full bg-icon text-[10px] font-bold text-white">
          {badge}
        </span>
      )}
    </button>
  )
}

/** Toolbar button that opens a file picker (CSV uploads). */
export function ToolbarUpload({ onFile, accept = '.csv,text/csv', ...props }: Omit<ToolbarButtonProps, 'onClick'> & { onFile: (file: File) => void; accept?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <ToolbarButton {...props} onClick={() => ref.current?.click()} />
      <input
        ref={ref}
        type="file"
        accept={accept}
        hidden
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onFile(file)
          e.target.value = ''
        }}
      />
    </>
  )
}

export const ToolbarDivider = () => <span aria-hidden className="mx-1 h-8 w-px shrink-0 bg-black/10" />
