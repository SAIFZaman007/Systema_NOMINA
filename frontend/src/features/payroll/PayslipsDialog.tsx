import { Printer } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button, Dialog } from '../../components/Dialog'
import { formatDmy } from '../../lib/dates'
import { formatMoney } from '../../lib/format'
import { DEDUCTION_INPUTS, type PayrollRow } from './types'

/**
 * Income lines that make up [T] in the template; lines at 0 are hidden except the salary. Otros ingresos no
 * aportables [S] is listed after [T], with the reserve fund, because it only counts in [W].
 */
const INCOME_LINES = ['earned_salary', 'overtime_50_amount', 'overtime_100_amount', 'commissions', 'efficiency_bonus'] as const

interface Props {
  open: boolean
  rows: PayrollRow[]
  periodLabel: string
  locationName: string
  draft: boolean
  onClose: () => void
}

/** "Generar PDFs": printable payslips; the browser's print dialog saves them as PDF. */
export function PayslipsDialog({ open, rows, periodLabel, locationName, draft, onClose }: Props) {
  const { t, i18n } = useTranslation()
  const money = (n: number) => formatMoney(n, i18n.language)
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('payroll.payslips.title', { count: rows.length })}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button onClick={() => window.print()}>
            <Printer aria-hidden className="size-4" /> {t('payroll.payslips.print')}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-xs text-ink/60">{t('payroll.payslips.hint')}</p>
      <div className="print-area space-y-4">
        {rows.map((r) => (
          <article key={r.employee_id} className="print-break rounded-xl border border-line p-4 text-sm">
            <header className="flex items-start justify-between gap-3 border-b border-line pb-2">
              <div>
                <h3 className="font-semibold text-brand-navy">{t('payroll.payslips.heading', { period: periodLabel })}</h3>
                <p className="text-xs text-ink/60">{locationName}</p>
              </div>
              {draft && <span className="rounded border border-red-300 px-2 py-0.5 text-xs font-bold text-red-600 uppercase">{t('payroll.payslips.draft')}</span>}
            </header>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs">
              <dt className="text-ink/60">{t('payroll.columns.full_name')}</dt>
              <dd>{r.full_name}</dd>
              <dt className="text-ink/60">{t('payroll.columns.cedula')}</dt>
              <dd>{r.cedula}</dd>
              <dt className="text-ink/60">{t('payroll.columns.department')}</dt>
              <dd>{r.department}</dd>
              <dt className="text-ink/60">{t('payroll.columns.hire_date')}</dt>
              <dd>{formatDmy(r.hire_date)}</dd>
            </dl>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <table className="w-full text-xs">
                <caption className="pb-1 text-left font-semibold">{t('payroll.payslips.income')}</caption>
                <tbody>
                  {INCOME_LINES.filter((k) => k === 'earned_salary' || r[k] !== 0).map((k) => (
                    <Line key={k} label={t(`payroll.columns.${k}`)} value={money(r[k])} />
                  ))}
                  <Line label={t('payroll.columns.iess_taxable_income')} value={money(r.iess_taxable_income)} strong />
                  {r.reserve_fund !== 0 && <Line label={t('payroll.columns.reserve_fund')} value={money(r.reserve_fund)} />}
                  {r.other_income !== 0 && <Line label={t('payroll.columns.other_income')} value={money(r.other_income)} />}
                  <Line label={t('payroll.columns.total_income')} value={money(r.total_income)} strong />
                </tbody>
              </table>
              <table className="w-full text-xs">
                <caption className="pb-1 text-left font-semibold">{t('payroll.payslips.deductions')}</caption>
                <tbody>
                  <Line label={`${t('payroll.columns.iess_personal')} (${r.iess_personal_rate} %)`} value={money(r.iess_personal)} />
                  {DEDUCTION_INPUTS.filter((k) => r[k] !== 0).map((k) => (
                    <Line key={k} label={t(`payroll.columns.${k}`)} value={money(r[k])} />
                  ))}
                  <Line label={t('payroll.columns.total_deductions')} value={money(r.total_deductions)} strong />
                  <Line label={t('payroll.columns.net_pay')} value={money(r.net_pay)} strong />
                </tbody>
              </table>
            </div>
          </article>
        ))}
      </div>
    </Dialog>
  )
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <tr className={strong ? 'border-t border-line font-semibold' : ''}>
      <th scope="row" className="py-0.5 pr-2 text-left font-normal">
        {label}
      </th>
      <td className="py-0.5 text-right tabular-nums">{value}</td>
    </tr>
  )
}
