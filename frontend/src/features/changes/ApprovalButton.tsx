import { Check, ChevronDown, Square, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Popover } from '../../components/Popover'
import { approvalOf, CHANGE_STATUSES, type ApprovalAnswer, type ChangeStatus } from './types'

/** Colour classes per status. Yellow uses dark text; the others white (see the tokens in index.css). */
export const STATUS_STYLE: Record<ChangeStatus, { main: string; side: string }> = {
  green: { main: 'bg-status-green text-white', side: 'bg-status-green/85 text-white' },
  purple: { main: 'bg-status-purple text-white', side: 'bg-status-purple/85 text-white' },
  grey: { main: 'bg-status-grey text-white', side: 'bg-status-grey/85 text-white' },
  yellow: { main: 'bg-status-yellow text-status-yellow-ink', side: 'bg-status-yellow/85 text-status-yellow-ink' },
  blue: { main: 'bg-status-blue text-white', side: 'bg-status-blue/85 text-white' },
  red: { main: 'bg-status-red text-white', side: 'bg-status-red/85 text-white' },
}

const ANSWER_ICON: Record<ApprovalAnswer, typeof Check> = { yes: Check, no: X, pending: Square }

/** "✓ SI · Verde": the answer plus the colour's name, so the status never depends on colour alone. */
export function useStatusLabel() {
  const { t } = useTranslation()
  return (status: ChangeStatus) => {
    const answer = approvalOf(status)
    const colour = t(`changes.status.${status}`)
    return answer === 'pending' ? `${t('changes.answer.pending')} · ${colour}` : `${t(`changes.answer.${answer}`)} · ${colour}`
  }
}

/**
 * Split pill from the redesigned "¿Aprobado?" column: "✓ SI" on green, purple, yellow and blue, "✕ NO"
 * on red and an empty box on grey (not reviewed). Either part opens the menu with every status.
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
  const statusLabel = useStatusLabel()
  const answer = approvalOf(status)
  const Icon = ANSWER_ICON[answer]
  return (
    <Popover
      label={t('changes.statusMenu')}
      trigger={({ id, open, toggle }) => (
        <span className="inline-flex gap-0.5" title={statusLabel(status)}>
          <button
            type="button"
            disabled={disabled}
            onClick={toggle}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={id}
            aria-label={`${label}: ${t('changes.statusMenu')} ${statusLabel(status)}`}
            className={`inline-flex h-7 min-w-[54px] items-center justify-center gap-1 rounded-l-full px-2.5 text-[11px] font-semibold uppercase transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 ${STATUS_STYLE[status].main}`}
          >
            <Icon aria-hidden className="size-3.5" strokeWidth={answer === 'pending' ? 2 : 3} />
            {answer !== 'pending' && t(`changes.answer.${answer}`)}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={toggle}
            tabIndex={-1}
            aria-hidden
            className={`grid h-7 w-8 place-items-center rounded-r-full disabled:cursor-not-allowed disabled:opacity-60 ${STATUS_STYLE[status].side}`}
          >
            <ChevronDown aria-hidden className="size-3.5" />
          </button>
        </span>
      )}
    >
      {(close) => (
        <ul role="menu" aria-label={t('changes.statusMenu')} className="-m-1.5">
          {CHANGE_STATUSES.map((s) => {
            const ItemIcon = ANSWER_ICON[approvalOf(s)]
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
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left whitespace-nowrap hover:bg-black/5 aria-checked:font-semibold"
                >
                  <span aria-hidden className={`grid size-5 place-items-center rounded-full ${STATUS_STYLE[s].main}`}>
                    <ItemIcon className="size-3" strokeWidth={3} />
                  </span>
                  {statusLabel(s)}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Popover>
  )
}
