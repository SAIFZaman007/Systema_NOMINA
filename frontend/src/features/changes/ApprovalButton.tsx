import { Check, ChevronDown, Square, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Popover } from '../../components/Popover'
import { CHANGE_STATUSES, type ChangeStatus } from './types'

const STYLE: Record<ChangeStatus, { main: string; side: string }> = {
  approved: { main: 'bg-status-approved text-white', side: 'bg-status-approved/80 text-white' },
  rejected: { main: 'bg-status-rejected text-white', side: 'bg-status-rejected/80 text-white' },
  pending: { main: 'bg-status-pending text-white', side: 'bg-status-pending/80 text-white' },
}

const ICON = { approved: Check, rejected: X, pending: Square }

/**
 * Split pill from the Figma "Aprobado?" column. The main part toggles Sí/No; the chevron opens all
 * three states (including back to pending).
 */
export function ApprovalButton({
  status,
  label,
  disabled,
  onChange,
}: {
  status: ChangeStatus
  label: string
  disabled: boolean
  onChange: (status: ChangeStatus) => void
}) {
  const { t } = useTranslation()
  const Icon = ICON[status]
  const next: ChangeStatus = status === 'approved' ? 'rejected' : 'approved'
  return (
    <div className="inline-flex overflow-hidden rounded-full shadow-xs">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange(next)}
        aria-label={`${label}: ${t(`changes.status.${status}`)}. ${t('changes.setTo', { status: t(`changes.status.${next}`) })}`}
        className={`inline-flex h-7 min-w-[52px] items-center justify-center gap-1 px-2.5 text-[11px] font-semibold uppercase transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 ${STYLE[status].main}`}
      >
        <Icon aria-hidden className="size-3.5" strokeWidth={2.5} />
        {status === 'pending' ? <span className="sr-only">{t('changes.status.pending')}</span> : t(`changes.short.${status}`)}
      </button>
      <Popover
        label={t('changes.statusMenu')}
        trigger={({ id, open, toggle }) => (
          <button
            type="button"
            disabled={disabled}
            onClick={toggle}
            aria-expanded={open}
            aria-controls={id}
            aria-label={`${t('changes.statusMenu')} · ${label}`}
            className={`grid h-7 w-7 place-items-center border-l border-white/30 disabled:cursor-not-allowed disabled:opacity-60 ${STYLE[status].side}`}
          >
            <ChevronDown aria-hidden className="size-3.5" />
          </button>
        )}
      >
        {(close) => (
          <ul role="menu" className="-m-1.5">
            {CHANGE_STATUSES.map((s) => {
              const ItemIcon = ICON[s]
              return (
                <li key={s} role="none">
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={s === status}
                    onClick={() => {
                      close()
                      if (s !== status) onChange(s)
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-black/5 aria-checked:font-semibold"
                  >
                    <span className={`grid size-5 place-items-center rounded-full ${STYLE[s].main}`}>
                      <ItemIcon aria-hidden className="size-3" strokeWidth={3} />
                    </span>
                    {t(`changes.status.${s}`)}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Popover>
    </div>
  )
}
