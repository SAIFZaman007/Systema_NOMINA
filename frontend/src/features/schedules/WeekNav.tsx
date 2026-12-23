import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { shiftWeek } from '../../lib/dates'

interface WeekNavProps {
  /** Monday (ISO) of the week on screen. */
  week: string
  /** Weeks of the month on screen, as in the Semana select: value = Monday, label = "Semana 3 · 14/12 – 20/12". */
  weeks: { value: string; label: string }[]
  onChange: (monday: string) => void
}

/**
 * Bottom navigation of the schedule grid: the Figma pager ("← Anterior 1 2 3 4 5 Siguiente →"), where each
 * number is a week of the month. Anterior and Siguiente move one week and continue into the previous or next
 * month; Mes and Semana in the toolbar follow automatically.
 */
export function WeekNav({ week, weeks, onChange }: WeekNavProps) {
  const { t } = useTranslation()
  const nav = 'inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-ink transition-colors hover:bg-black/5 sm:h-8'

  return (
    <nav aria-label={t('schedules.weekNav.label')} className="flex items-center justify-center gap-1">
      <button type="button" className={nav} aria-label={t('schedules.weekNav.previous')} onClick={() => onChange(shiftWeek(week, -1))}>
        <ArrowLeft aria-hidden className="size-4" />
        <span className="hidden sm:inline">{t('shifts.pagination.previous')}</span>
      </button>
      {weeks.map(({ value, label }, i) => (
        <button
          key={value}
          type="button"
          onClick={() => onChange(value)}
          aria-current={value === week ? 'page' : undefined}
          aria-label={label}
          title={label}
          className={`grid h-9 min-w-9 place-items-center rounded-lg px-2 text-sm tabular-nums transition-colors sm:h-8 sm:min-w-8 ${value === week ? 'bg-pager text-white' : 'text-ink hover:bg-black/5'}`}
        >
          {i + 1}
        </button>
      ))}
      <button type="button" className={nav} aria-label={t('schedules.weekNav.next')} onClick={() => onChange(shiftWeek(week, 1))}>
        <span className="hidden sm:inline">{t('shifts.pagination.next')}</span>
        <ArrowRight aria-hidden className="size-4" />
      </button>
      <span aria-live="polite" className="sr-only">
        {weeks.find((w) => w.value === week)?.label}
      </span>
    </nav>
  )
}
