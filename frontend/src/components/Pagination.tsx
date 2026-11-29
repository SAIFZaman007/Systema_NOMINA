import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

function pageWindow(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages = new Set([1, total, current - 1, current, current + 1].filter((p) => p >= 1 && p <= total))
  const sorted = [...pages].sort((a, b) => a - b)
  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1]! > 1 ? (['…', p] as const) : [p]))
}

interface PaginationProps {
  page: number
  pages: number
  onChange: (page: number) => void
}

/** Matches the Figma pager: "← Previous  1 2 3 4 5  Next →" with a dark active page. */
export function Pagination({ page, pages, onChange }: PaginationProps) {
  const { t } = useTranslation()
  const nav = 'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm text-ink transition-colors hover:bg-black/5 disabled:pointer-events-none disabled:text-ink/35'

  return (
    <nav aria-label={t('shifts.pagination.label')} className="flex items-center justify-center gap-1">
      <button type="button" className={nav} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ArrowLeft aria-hidden className="size-4" />
        <span className="hidden sm:inline">{t('shifts.pagination.previous')}</span>
      </button>
      {pageWindow(page, pages).map((p, i) =>
        p === '…' ? (
          <span key={`gap-${i}`} className="px-1 text-ink/40">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onChange(p)}
            aria-current={p === page ? 'page' : undefined}
            aria-label={t('shifts.pagination.page', { page: p })}
            className={`grid h-8 min-w-8 place-items-center rounded-lg px-2 text-sm transition-colors ${p === page ? 'bg-pager text-white' : 'text-ink hover:bg-black/5'}`}
          >
            {p}
          </button>
        ),
      )}
      <button type="button" className={nav} disabled={page >= pages} onClick={() => onChange(page + 1)}>
        <span className="hidden sm:inline">{t('shifts.pagination.next')}</span>
        <ArrowRight aria-hidden className="size-4" />
      </button>
    </nav>
  )
}
