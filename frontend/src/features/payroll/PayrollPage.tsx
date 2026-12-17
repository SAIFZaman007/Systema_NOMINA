import { ArrowDown, ClipboardList, CreditCard, Download, FileText, Lock, Mail, Pencil, RefreshCw, Archive, Upload } from 'lucide-react'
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
import { payrollService, saveAdjustments, usePayroll, usePayrollAction, useUpdateEntry } from './api'
import { withEdit } from './calc'
import { EditableAmountCell } from './EditableAmountCell'
import { PayslipsDialog } from './PayslipsDialog'
import { parseTemplate, TEMPLATE_HEADER, templateRows } from './template'
import { DEDUCTION_INPUTS, isEditableInput, type EditableInput, type PayrollAdjustment, type PayrollRef, type PayrollRow, type TotalKey, TOTAL_KEYS } from './types'

const PAGE_SIZE = 10

type Kind = 'text' | 'date' | 'money' | 'number' | 'percent' | 'bool'
type Column = { key: keyof PayrollRow; kind: Kind }
type Group = { id: 'employee' | 'hours' | 'income' | 'deductions' | 'net'; columns: Column[] }
const money = (key: keyof PayrollRow): Column => ({ key, kind: 'money' })
/**
 * Columns in the order of the client's template (ROL DE PAGOS X SITIOS). The first nine are the ones
 * drawn in the Figma frame; the rest follow its horizontal scroll, grouped like the template.
 */
const GROUPS: Group[] = [
  {
    id: 'employee',
    columns: [
      { key: 'full_name', kind: 'text' },
      { key: 'cedula', kind: 'text' },
      { key: 'hire_date', kind: 'date' },
      { key: 'cost_center', kind: 'text' },
      { key: 'iess_cost_center', kind: 'text' },
      { key: 'department', kind: 'text' },
      money('salary'),
      { key: 'days_worked', kind: 'number' },
      { key: 'total_hours', kind: 'number' },
    ],
  },
  {
    id: 'hours',
    columns: [
      { key: 'overtime_50_hours', kind: 'number' },
      { key: 'overtime_100_hours', kind: 'number' },
      { key: 'night_hours', kind: 'number' },
      { key: 'late_minutes', kind: 'number' },
    ],
  },
  {
    id: 'income',
    columns: [
      ...(['earned_salary', 'overtime_50_amount', 'overtime_100_amount', 'commissions', 'food_bonus', 'efficiency_bonus', 'other_income', 'iess_taxable_income'] as const).map(money),
      { key: 'pays_reserve_fund', kind: 'bool' },
      money('reserve_fund'),
      money('total_income'),
    ],
  },
  {
    id: 'deductions',
    columns: [{ key: 'iess_personal_rate', kind: 'percent' }, money('iess_personal'), ...DEDUCTION_INPUTS.map(money), money('total_deductions')],
  },
  { id: 'net', columns: [money('net_pay')] },
]
const COLUMNS = GROUPS.flatMap((g) => g.columns)
const TOTALS = new Set<keyof PayrollRow>(TOTAL_KEYS)
/** Subtotal columns, highlighted like the template's totals. */
const STRONG = new Set<keyof PayrollRow>(['iess_taxable_income', 'total_income', 'total_deductions'])

type Confirm = 'approve' | 'send' | null
/** The value being typed in an editable cell, previewed with the recalculated totals before it is saved. */
type Preview = { employeeId: string; key: EditableInput; value: number }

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
  const updateEntry = useUpdateEntry(ref)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [announce, setAnnounce] = useState('')

  const saved = query.data
  // While a cell is being typed in, show its row and the totals recalculated with the typed value.
  const data = useMemo(() => (saved && preview ? withEdit(saved, preview.employeeId, { [preview.key]: preview.value }) : saved), [saved, preview])
  const savedById = useMemo(() => new Map((saved?.rows ?? []).map((r) => [r.employee_id, r])), [saved])
  const approved = !!data?.period.approved_at
  const canEdit = canManage && !approved
  const busy = sync.isPending || upload.isPending || approve.isPending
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
  const fmtMoney = (n: number) => formatMoney(n, i18n.language)

  const render = (row: PayrollRow, col: Column) => {
    const value = row[col.key]
    if (col.kind === 'money') return fmtMoney(value as number)
    if (col.kind === 'number') return formatNumber(value as number, i18n.language)
    if (col.kind === 'percent') return `${formatNumber(value as number, i18n.language)} %`
    if (col.kind === 'bool') return value ? t('common.yes') : t('common.no')
    if (col.kind === 'date') return formatDmy(value as string)
    return value as string
  }

  const saveCell = (row: PayrollRow, key: EditableInput, value: number) => {
    const column = t(`payroll.columns.${key}`)
    updateEntry.mutate(
      { employeeId: row.employee_id, edit: { [key]: value } },
      {
        onSuccess: () => setAnnounce(`${t('payroll.edit.saved')} ${column}, ${row.full_name}: ${fmtMoney(value)}`),
        onError: (error) => toast('error', t('payroll.edit.notSaved', { column, reason: errorMessage(error) })),
      },
    )
  }

  const exportRows = () => saved?.rows ?? []
  const downloadTemplate = () => downloadCsv(`rol_plantilla_${fileBase}.csv`, TEMPLATE_HEADER, templateRows(exportRows()))

  const handleUpload = async (file: File) => {
    if (!data) return
    try {
      const parsed = parseTemplate(await readCsvFile(file))
      if (!parsed) return toast('error', t('schedules.import.badHeader'))
      const byCedula = new Map(data.rows.map((r) => [r.cedula, r.employee_id]))
      const adjustments: Record<string, PayrollAdjustment> = {}
      const errors = [...parsed.errors]
      for (const [cedula, adj] of parsed.adjustments) {
        const id = byCedula.get(cedula)
        if (id) adjustments[id] = { ...data.period.adjustments[id], ...adj }
        else errors.push(cedula)
      }
      if (Object.keys(adjustments).length) await upload.mutateAsync(adjustments)
      toast(errors.length ? 'error' : 'success', t('payroll.uploaded', { count: Object.keys(adjustments).length }) + (errors.length ? ` · ${t('shifts.importErrors', { count: errors.length })}` : ''), errors)
    } catch (error) {
      toast('error', error instanceof Error && error.message === 'too-large' ? t('common.fileTooLarge') : errorMessage(error))
    }
  }

  const generateEntries = () => {
    if (!data) return
    // Summary journal entry per cost centre. Account codes come from the accounting plan in Milestone 3.
    // Debe = total ingresos [W]; Haber = IESS personal [Y] + other deductions [AN − Y] + líquido [AO].
    const byCenter = new Map<string, { gross: number; iess: number; other: number; net: number }>()
    for (const r of data.rows) {
      const acc = byCenter.get(r.cost_center) ?? { gross: 0, iess: 0, other: 0, net: 0 }
      acc.gross += r.total_income
      acc.iess += r.iess_personal
      acc.other += r.total_deductions - r.iess_personal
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
      exportRows().map((r) => [r.cedula, r.full_name, r.iess_cost_center, r.days_worked, csvAmount(r.iess_taxable_income), csvAmount(r.iess_personal)]),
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
          <p className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/70">
            {canEdit ? (
              <>
                <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                  <span aria-hidden className="inline-block size-3.5 rounded-sm bg-editable ring-1 ring-editable-line" />
                  {t('payroll.edit.legend')}
                </span>
                <span>{t('payroll.edit.hint')}</span>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <Lock aria-hidden className="size-3.5" />
                {approved ? t('payroll.edit.locked') : t('payroll.edit.readOnly')}
              </span>
            )}
          </p>
          <p className="sr-only" aria-live="polite">
            {announce}
          </p>
          <div className="relative overflow-x-auto rounded-3xl bg-[#ececec] ring-1 ring-cell-line" tabIndex={0} aria-label={t('payroll.tableScroll')}>
            <table className="w-max min-w-full border-collapse text-sm">
              <caption className="sr-only">{t('payroll.caption', { period: periodLabel, location: locationName })}</caption>
              <thead className="bg-plum text-white">
                <tr>
                  {/* The sticky name column gets its own cell so group labels are not hidden under it while scrolling. */}
                  <th scope="col" className="sticky left-0 z-10 border-b border-white/25 bg-plum">
                    <span className="sr-only">{t('payroll.groups.employee')}</span>
                  </th>
                  {GROUPS.map((g, gi) => (
                    <th
                      key={g.id}
                      scope="colgroup"
                      colSpan={gi === 0 ? g.columns.length - 1 : g.columns.length}
                      className="border-r border-b border-white/25 px-3 py-2 text-left text-[12px] leading-4 font-semibold tracking-wide uppercase"
                    >
                      {gi > 0 && <span className="sticky left-64 inline-block">{t(`payroll.groups.${g.id}`)}</span>}
                    </th>
                  ))}
                </tr>
                <tr>
                  {COLUMNS.map((c, i) => (
                    <th
                      key={c.key}
                      scope="col"
                      className={`max-w-[150px] min-w-[96px] border-r border-white/25 px-3 py-4 text-center text-[13px] leading-4 font-semibold uppercase ${i === 0 ? 'sticky left-0 z-10 bg-plum' : ''}`}
                    >
                      {t(`payroll.columns.${c.key}`)}
                      {canEdit && isEditableInput(c.key) && (
                        <span className="mt-1 block" title={t('payroll.edit.columnHint')}>
                          <Pencil aria-hidden className="mx-auto size-3.5 text-editable-line" />
                          <span className="sr-only">{t('payroll.edit.columnHint')}</span>
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r, ri) => (
                  <tr key={r.employee_id} className="bg-white even:bg-[#f7f7f8]">
                    {COLUMNS.map((c, i) =>
                      canEdit && isEditableInput(c.key) ? (
                        <td key={c.key} className="relative border-t border-r border-cell-line bg-editable px-1 py-1.5 hover:bg-editable-hover">
                          <EditableAmountCell
                            value={(savedById.get(r.employee_id) ?? r)[c.key]}
                            label={t('payroll.edit.cellLabel', { column: t(`payroll.columns.${c.key}`), name: r.full_name })}
                            row={ri}
                            column={c.key}
                            disabled={busy}
                            onPreview={(value) => {
                              const key = c.key as EditableInput
                              setPreview(value === null ? null : { employeeId: r.employee_id, key, value })
                            }}
                            onCommit={(value) => saveCell(r, c.key as EditableInput, value)}
                            onDiscard={(message) => toast('error', t('payroll.edit.notSaved', { column: t(`payroll.columns.${c.key}`), reason: message }))}
                          />
                        </td>
                      ) : i === 0 ? (
                        <th key={c.key} scope="row" className="sticky left-0 z-10 border-t border-r border-cell-line bg-inherit px-3 py-3 text-left font-medium whitespace-nowrap">
                          {render(r, c)}
                        </th>
                      ) : (
                        <td key={c.key} className={`border-t border-r border-cell-line px-3 py-3 whitespace-nowrap ${c.kind === 'money' || c.kind === 'number' ? 'text-right tabular-nums' : 'text-center'} ${c.key === 'net_pay' ? 'font-semibold text-brand-navy' : STRONG.has(c.key) ? 'font-semibold' : ''}`}>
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
                      {i === 0 ? t('payroll.totals', { count: data.rows.length }) : TOTALS.has(c.key) ? fmtMoney(data.totals[c.key as TotalKey]) : ''}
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
