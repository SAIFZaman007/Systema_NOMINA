import { ArrowDown, ClipboardList, CreditCard, Download, FileText, Mail, RefreshCw, Archive, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { Pagination } from '../../components/Pagination'
import { useToast } from '../../components/Toast'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Select } from '../../components/ui/Field'
import { Badge, EmptyState, ErrorState, PageShell, SkeletonRows } from '../../components/ui/States'
import { Toolbar, ToolbarButton, ToolbarUpload } from '../../components/ui/Toolbar'
import { errorMessage } from '../../lib/api'
import { downloadCsv, readCsvFile } from '../../lib/csv'
import { formatDmy, monthLabel, MONTHS, todayIso } from '../../lib/dates'
import { csvAmount, formatMoney, formatNumber } from '../../lib/format'
import { normalize } from '../../lib/mock'
import { useAuth } from '../auth/AuthContext'
import { useLocations } from '../catalog/api'
import { payrollService, saveAdjustments, usePayroll, usePayrollAction } from './api'
import { PayslipsDialog } from './PayslipsDialog'
import type { PayrollAdjustment, PayrollRef, PayrollRow } from './types'

const PAGE_SIZE = 10

type Column = { key: keyof PayrollRow; kind: 'text' | 'date' | 'money' | 'number' }
/** The first nine columns are the ones drawn in the Figma frame; the rest follow its horizontal scroll. */
const COLUMNS: Column[] = [
  { key: 'full_name', kind: 'text' },
  { key: 'cedula', kind: 'text' },
  { key: 'hire_date', kind: 'date' },
  { key: 'cost_center', kind: 'text' },
  { key: 'iess_cost_center', kind: 'text' },
  { key: 'department', kind: 'text' },
  { key: 'salary', kind: 'money' },
  { key: 'days_worked', kind: 'number' },
  { key: 'total_hours', kind: 'number' },
  { key: 'overtime_50_hours', kind: 'number' },
  { key: 'overtime_100_hours', kind: 'number' },
  { key: 'earned_salary', kind: 'money' },
  { key: 'overtime_50_amount', kind: 'money' },
  { key: 'overtime_100_amount', kind: 'money' },
  { key: 'other_income', kind: 'money' },
  { key: 'gross_income', kind: 'money' },
  { key: 'iess_personal', kind: 'money' },
  { key: 'other_deductions', kind: 'money' },
  { key: 'net_pay', kind: 'money' },
]
const TOTAL_KEYS = new Set<keyof PayrollRow>(['earned_salary', 'overtime_50_amount', 'overtime_100_amount', 'other_income', 'gross_income', 'iess_personal', 'other_deductions', 'net_pay'])

type Confirm = 'approve' | 'send' | null

export function PayrollPage() {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const { canManage, user } = useAuth()
  const locations = useLocations()
  const [params, setParams] = useSearchParams()
  const today = todayIso()
  const year = Number(params.get('anio')) || Number(today.slice(0, 4))
  const month = Math.min(12, Math.max(1, Number(params.get('mes')) || Number(today.slice(5, 7))))
  const location = params.get('local') ?? locations.data?.[0]?.id ?? ''
  const search = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const set = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v)
      else p.delete(k)
    }
    if (!('page' in patch)) p.delete('page')
    setParams(p, { replace: true })
  }

  const ref: PayrollRef = { year, month, location_id: location }
  const query = usePayroll(location ? ref : null)
  const sync = usePayrollAction(ref, (r) => payrollService.sync(r))
  const approve = usePayrollAction(ref, (r, by: string) => payrollService.approve(r, by))
  const upload = usePayrollAction(ref, (r, adj: Record<string, PayrollAdjustment>) => saveAdjustments(r, adj))
  const payments = usePayrollAction(ref, (r) => payrollService.markPayments(r))
  const entries = usePayrollAction(ref, (r) => payrollService.markEntries(r))
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [sending, setSending] = useState(false)
  const [payslips, setPayslips] = useState(false)

  const data = query.data
  const approved = !!data?.period.approved_at
  const rows = useMemo(() => {
    const q = normalize(search)
    return (data?.rows ?? []).filter((r) => !q || normalize(`${r.full_name} ${r.cedula}`).includes(q))
  }, [data, search])
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const current = Math.min(page, pages)
  const pageRows = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const locationName = locations.data?.find((l) => l.id === location)?.name ?? ''
  const periodLabel = monthLabel(year, month, i18n.language)
  const fileBase = `${locationName.replace(/\W+/g, '-').toLowerCase()}_${year}-${String(month).padStart(2, '0')}`
  const fail = (error: unknown) => toast('error', errorMessage(error))
  const money = (n: number) => formatMoney(n, i18n.language)

  const render = (row: PayrollRow, col: Column) => {
    const value = row[col.key]
    if (col.kind === 'money') return money(value as number)
    if (col.kind === 'number') return formatNumber(value as number, i18n.language)
    if (col.kind === 'date') return formatDmy(value as string)
    return value as string
  }

  const exportRows = () => data?.rows ?? []
  const downloadTemplate = () =>
    downloadCsv(`rol_plantilla_${fileBase}.csv`, ['cedula', 'nombre', 'otros_ingresos', 'otros_descuentos'], exportRows().map((r) => [r.cedula, r.full_name, csvAmount(r.other_income), csvAmount(r.other_deductions)]))

  const handleUpload = async (file: File) => {
    if (!data) return
    try {
      const [header, ...lines] = await readCsvFile(file)
      if (header?.[0]?.toLowerCase() !== 'cedula' || header.length < 4) return toast('error', t('schedules.import.badHeader'))
      const byCedula = new Map(data.rows.map((r) => [r.cedula, r.employee_id]))
      const adjustments: Record<string, PayrollAdjustment> = {}
      const errors: string[] = []
      lines.forEach((l, i) => {
        const id = byCedula.get(l[0] ?? '')
        const income = Number((l[2] ?? '0').replace(',', '.'))
        const deductions = Number((l[3] ?? '0').replace(',', '.'))
        const valid = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100_000
        if (!id || !valid(income) || !valid(deductions)) return errors.push(`${i + 2}: ${l.slice(0, 4).join(' · ')}`)
        adjustments[id] = { other_income: income, other_deductions: deductions }
      })
      if (Object.keys(adjustments).length) await upload.mutateAsync(adjustments)
      toast(errors.length ? 'error' : 'success', t('payroll.uploaded', { count: Object.keys(adjustments).length }) + (errors.length ? ` · ${t('shifts.importErrors', { count: errors.length })}` : ''), errors)
    } catch (error) {
      toast('error', error instanceof Error && error.message === 'too-large' ? t('common.fileTooLarge') : errorMessage(error))
    }
  }

  const generateEntries = () => {
    if (!data) return
    // Summary journal entry per cost centre. Account codes come from the accounting plan in Milestone 3.
    const byCenter = new Map<string, { gross: number; iess: number; other: number; net: number }>()
    for (const r of data.rows) {
      const acc = byCenter.get(r.cost_center) ?? { gross: 0, iess: 0, other: 0, net: 0 }
      acc.gross += r.gross_income
      acc.iess += r.iess_personal
      acc.other += r.other_deductions
      acc.net += r.net_pay
      byCenter.set(r.cost_center, acc)
    }
    const lines: unknown[][] = []
    for (const [center, a] of byCenter) {
      lines.push([center, t('payroll.entries.expense'), csvAmount(a.gross), ''])
      lines.push([center, t('payroll.entries.iess'), '', csvAmount(a.iess)])
      if (a.other) lines.push([center, t('payroll.entries.other'), '', csvAmount(a.other)])
      lines.push([center, t('payroll.entries.payable'), '', csvAmount(a.net)])
    }
    downloadCsv(`asientos_${fileBase}.csv`, ['centro_costo', 'cuenta', 'debe', 'haber'], lines)
    entries.mutate(undefined, { onSuccess: () => toast('success', t('payroll.entriesDone')), onError: fail })
  }

  const generatePayments = () => {
    downloadCsv(`pagos_${fileBase}.csv`, ['cedula', 'nombre', 'valor'], exportRows().map((r) => [r.cedula, r.full_name, csvAmount(r.net_pay)]))
    payments.mutate(undefined, { onSuccess: () => toast('success', t('payroll.paymentsDone')), onError: fail })
  }

  const iessFile = () =>
    downloadCsv(
      `planilla_iess_${fileBase}.csv`,
      ['cedula', 'nombre', 'centro_costo_iess', 'dias', 'ingreso_gravado', 'aporte_personal'],
      exportRows().map((r) => [r.cedula, r.full_name, r.iess_cost_center, r.days_worked, csvAmount(r.gross_income), csvAmount(r.iess_personal)]),
    )

  const needsApproval = approved ? undefined : t('payroll.needsApproval')

  return (
    <PageShell wide>
      <h1 className="sr-only">{t('nav.payroll.title')}</h1>
      <Toolbar label={t('payroll.toolbar.label')} className="gap-1 lg:justify-between">
        <ToolbarButton icon={RefreshCw} label={t('payroll.toolbar.sync')} disabled={!canManage || approved || !data} busy={sync.isPending} onClick={() => sync.mutate(undefined, { onSuccess: () => toast('success', t('payroll.synced')), onError: fail })} />
        <ToolbarButton icon={Download} label={t('payroll.toolbar.download')} disabled={!data} onClick={downloadTemplate} />
        <ToolbarUpload icon={Upload} label={t('payroll.toolbar.upload')} disabled={!canManage || approved || !data} busy={upload.isPending} onFile={(f) => void handleUpload(f)} />
        <ToolbarButton icon={FileText} label={t('payroll.toolbar.pdfs')} disabled={!data?.rows.length} onClick={() => setPayslips(true)} />
        <ToolbarButton icon={Mail} label={t('payroll.toolbar.send')} disabled={!canManage || !approved} title={needsApproval} onClick={() => setConfirm('send')} />
        <ToolbarButton icon={Archive} label={t('payroll.toolbar.entries')} disabled={!canManage || !approved} title={needsApproval} busy={entries.isPending} onClick={generateEntries} />
        <ToolbarButton icon={CreditCard} label={t('payroll.toolbar.payments')} disabled={!canManage || !approved} title={needsApproval} busy={payments.isPending} onClick={generatePayments} />
        <ToolbarButton icon={ClipboardList} label={t('payroll.toolbar.iess')} disabled={!data?.rows.length} onClick={iessFile} />
      </Toolbar>

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <Select label={t('payroll.filters.year')} value={String(year)} options={[year - 2, year - 1, year, year + 1].map((y) => ({ value: String(y), label: String(y) }))} onChange={(v) => set({ anio: v })} className="w-24" labelMode="plain" />
        <Select label={t('schedules.filters.month')} value={String(month)} options={MONTHS.map((m) => ({ value: String(m), label: monthLabel(year, m, i18n.language).split(' ')[0]! }))} onChange={(v) => set({ mes: v })} className="w-32" labelMode="plain" />
        <Select label={t('schedules.filters.location')} value={location} options={(locations.data ?? []).map((l) => ({ value: l.id, label: l.name }))} onChange={(v) => set({ local: v })} className="w-32" labelMode="plain" />
        <div className="flex flex-col">
          <label htmlFor="payroll-worker" className="mb-1 text-sm text-ink-soft">
            {t('changes.filters.worker')}
          </label>
          <input id="payroll-worker" type="search" value={search} maxLength={80} placeholder={t('payroll.searchPlaceholder')} onChange={(e) => set({ q: e.target.value || undefined })} className="field h-9 w-44 text-left shadow-xs" />
        </div>
        <div className="flex max-w-[230px] items-start gap-2.5">
          <input
            id="payroll-approve"
            type="checkbox"
            checked={approved}
            disabled={approved || !canManage || !data?.rows.length}
            onChange={() => setConfirm('approve')}
            className="mt-0.5 size-[18px] cursor-pointer accent-ink disabled:cursor-default"
          />
          <label htmlFor="payroll-approve" className="text-sm leading-5">
            <span className="block text-ink">{t('payroll.approval')}</span>
            <span className="block text-xs text-ink/60">
              {approved ? t('payroll.approvedBy', { by: data?.period.approved_by ?? '', date: formatDmy(data?.period.approved_at?.slice(0, 10) ?? '') }) : t('payroll.approvalHint')}
            </span>
          </label>
        </div>
        <div className="ml-auto flex flex-wrap gap-1.5">
          <Badge tone="brand">{t('common.demoData')}</Badge>
          {data?.period.sent_at && <Badge tone="success">{t('payroll.badges.sent')}</Badge>}
          {data?.period.payments_at && <Badge tone="success">{t('payroll.badges.payments')}</Badge>}
          {data?.period.entries_at && <Badge tone="success">{t('payroll.badges.entries')}</Badge>}
        </div>
      </div>

      {query.isError ? (
        <ErrorState message={t('payroll.loadError')} onRetry={() => void query.refetch()} />
      ) : !data ? (
        <SkeletonRows rows={7} className="h-14" />
      ) : rows.length === 0 ? (
        <EmptyState message={t('payroll.empty')} />
      ) : (
        <div className="relative">
          <div className="relative overflow-x-auto rounded-3xl bg-[#ececec] ring-1 ring-cell-line" tabIndex={0} aria-label={t('payroll.tableScroll')}>
            <table className="w-full min-w-[1800px] border-collapse text-sm">
              <caption className="sr-only">{t('payroll.caption', { period: periodLabel, location: locationName })}</caption>
              <thead className="bg-plum text-white">
                <tr>
                  {COLUMNS.map((c, i) => (
                    <th
                      key={c.key}
                      scope="col"
                      className={`border-r border-white/25 px-3 py-4 text-center text-[13px] leading-4 font-semibold uppercase ${i === 0 ? 'sticky left-0 z-10 bg-plum' : ''}`}
                    >
                      {t(`payroll.columns.${c.key}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => (
                  <tr key={r.employee_id} className="bg-white even:bg-[#f7f7f8]">
                    {COLUMNS.map((c, i) =>
                      i === 0 ? (
                        <th key={c.key} scope="row" className="sticky left-0 z-10 border-t border-r border-cell-line bg-inherit px-3 py-3 text-left font-medium whitespace-nowrap">
                          {render(r, c)}
                        </th>
                      ) : (
                        <td key={c.key} className={`border-t border-r border-cell-line px-3 py-3 whitespace-nowrap ${c.kind === 'money' || c.kind === 'number' ? 'text-right tabular-nums' : 'text-center'} ${c.key === 'net_pay' ? 'font-semibold text-brand-navy' : ''}`}>
                          {render(r, c)}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-plum/10 font-semibold">
                  {COLUMNS.map((c, i) => (
                    <td key={c.key} className={`border-t border-r border-cell-line px-3 py-3 whitespace-nowrap ${i === 0 ? 'sticky left-0 z-10 bg-[#efedf6] text-left' : 'text-right tabular-nums'}`}>
                      {i === 0 ? t('payroll.totals', { count: data.rows.length }) : TOTAL_KEYS.has(c.key) ? money(data.totals[c.key as keyof typeof data.totals]) : ''}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <ArrowDown aria-hidden className="absolute -right-1 bottom-2 hidden size-6 translate-x-full text-ink 2xl:block" />
        </div>
      )}

      {pages > 1 && <Pagination page={current} pages={pages} onChange={(p) => set({ page: String(p) })} />}

      <ConfirmDialog
        open={confirm === 'approve'}
        title={t('payroll.approval')}
        confirmLabel={t('payroll.approveConfirm')}
        busy={approve.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => approve.mutate(user?.full_name ?? '', { onSuccess: () => (setConfirm(null), toast('success', t('payroll.approved'))), onError: fail })}
      >
        <p>{t('payroll.approveText', { period: periodLabel, location: locationName })}</p>
        <p className="font-medium text-red-700">{t('payroll.approvalHint')}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === 'send'}
        title={t('payroll.toolbar.send')}
        confirmLabel={t('payroll.sendConfirm')}
        busy={sending}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          setSending(true)
          try {
            const res = await payrollService.send(ref)
            await query.refetch()
            toast(res.without_email.length ? 'error' : 'success', t('payroll.sent', { count: res.sent }) + (res.without_email.length ? ` · ${t('payroll.withoutEmail', { count: res.without_email.length })}` : ''), res.without_email)
            setConfirm(null)
          } catch (error) {
            fail(error)
          } finally {
            setSending(false)
          }
        }}
      >
        <p>{t('payroll.sendText', { count: data?.rows.length ?? 0 })}</p>
      </ConfirmDialog>
      <PayslipsDialog open={payslips} rows={rows} periodLabel={periodLabel} locationName={locationName} draft={!approved} onClose={() => setPayslips(false)} />
    </PageShell>
  )
}
