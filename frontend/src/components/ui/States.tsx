import { Inbox, RotateCw, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '../Dialog'

export function EmptyState({ icon: Icon = Inbox, message, action }: { icon?: LucideIcon; message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
      <Icon aria-hidden className="size-10 text-side-sub" />
      <p className="max-w-sm text-sm text-ink/70">{message}</p>
      {action}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-14 text-center">
      <p className="text-sm text-ink/70">{message}</p>
      <Button variant="ghost" onClick={onRetry}>
        <RotateCw aria-hidden className="size-4" /> {t('common.retry')}
      </Button>
    </div>
  )
}

export function SkeletonRows({ rows = 6, className = 'h-9' }: { rows?: number; className?: string }) {
  const { t } = useTranslation()
  return (
    <div role="status" className="flex flex-col gap-2 py-2">
      <span className="sr-only">{t('common.loading')}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`animate-pulse rounded-md bg-black/[.05] ${className}`} />
      ))}
    </div>
  )
}

/** Page title row: visible heading + optional right side (status, counters). */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-brand-navy sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-ink/60">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 text-sm text-ink/70">{children}</div>}
    </header>
  )
}

const TONES = {
  neutral: 'bg-black/[.06] text-ink/75',
  info: 'bg-blue-50 text-blue-700 ring-blue-600/15',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  warning: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  danger: 'bg-red-50 text-red-700 ring-red-600/15',
  brand: 'bg-accent/10 text-icon ring-accent/20',
} as const

export type Tone = keyof typeof TONES

export function Badge({ tone = 'neutral', children, className = '' }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-transparent ring-inset ${TONES[tone]} ${className}`}>
      {children}
    </span>
  )
}

/** Module container: same width/padding rules as the M1 Turnos page. */
export function PageShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className={`mx-auto flex flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8 lg:py-7 ${wide ? 'max-w-[1440px]' : 'max-w-[1280px]'}`}>
      {children}
    </div>
  )
}
