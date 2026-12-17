import { ChevronsRight, Disc3, Download, Paperclip, PencilLine, Upload } from 'lucide-react'
import { Fragment, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { Pagination } from '../../components/Pagination'
import { Spinner } from '../../components/Spinner'
import { useToast } from '../../components/Toast'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Checkbox, Select } from '../../components/ui/Field'
import { Badge, EmptyState, ErrorState, PageHeader, PageShell, SkeletonRows } from '../../components/ui/States'
import { Toolbar, ToolbarButton, ToolbarUpload } from '../../components/ui/Toolbar'
import { errorMessage } from '../../lib/api'
import { downloadCsv, readCsvFile } from '../../lib/csv'
import { daysInMonth, formatDmy, monthOptions, pad, todayIso, weekDays, weeksOfMonth } from '../../lib/dates'
import { normalize } from '../../lib/mock'
import { normalizeTime } from '../../lib/time'
import { useAuth } from '../auth/AuthContext'
import { useLocations, usePeople, useWorkers } from '../catalog/api'
import { fullName } from '../catalog/types'
import { AdjustHoursPanel } from './AdjustHoursPanel'
import { changesService, useAdjustHours, useAttach, useChanges, useClosePeriod, useImportChanges, usePeriod, useSetStatus } from './api'
import { ApprovalButton, useStatusLabel } from './ApprovalButton'
import type { ChangeImportRow } from './service'
import { CHANGE_STATUSES, CHANGE_TYPES, isChangeStatus, type ChangeFilters, type ChangeStatus, type ChangeType } from './types'

const PAGE_SIZE = 12
const CSV_HEADER = ['fecha', 'cedula', 'trabajador', 'tipo', 'motivo', 'entrada_bio', 'fecha_salida_bio', 'salida_bio', 'horario_asignado', 'estado']

function useChangeParams(defaultLocation?: string) {
  const [params, setParams] = useSearchParams()
  const get = (k: string) => params.get(k) ?? undefined
  const month = /^\d{4}-\d{2}$/.test(get('mes') ?? '') ? get('mes')! : todayIso().slice(0, 7)
  const type = get('tipo')
  const status = get('estado')
  const filters: ChangeFilters = {
    location_id: get('local') ?? defaultLocation ?? '',
    month,
    week: get('semana'),
    day: get('dia'),
    employee_id: get('trabajador'),
    type: CHANGE_TYPES.includes(type as ChangeType) ? (type as ChangeType) : undefined,
    status: isChangeStatus(status) ? status : undefined,
  }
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
  return { filters, page, set }
}

/** Reads the optional `estado` CSV column: the status code or its Spanish/English name (case and accents ignored). */
function parseStatus(value: string, names: (s: ChangeStatus, lng: string) => string): ChangeStatus | null | undefined {
  const v = normalize(value)
  if (!v) return undefined
  return CHANGE_STATUSES.find((s) => s === v || normalize(names(s, 'es')) === v || normalize(names(s, 'en')) === v) ?? null
}

export function ChangesPage() {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const { canManage, user } = useAuth()
  const locations = useLocations()
  const { filters, page, set } = useChangeParams(locations.data?.[0]?.id)
  const ready = filters.location_id ? filters : null
  const list = useChanges(ready, page, PAGE_SIZE)
  const period = usePeriod(filters.location_id, filters.month)
  const workers = useWorkers(filters.location_id || undefined)
  const allWorkers = usePeople()
  const setStatus = useSetStatus()
  const adjust = useAdjustHours()
  const attach = useAttach()
  const closePeriod = useClosePeriod()
  const importChanges = useImportChanges()

  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulk, setBulk] = useState<ChangeStatus | null>(null)
  // Id of the row whose "Editar Horas" panel is open (one at a time).
  const [editing, setEditing] = useState<string | null>(null)
  const [closing, setClosing] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const attachFor = useRef<string | null>(null)
  const attachInput = useRef<HTMLInputElement>(null)

  const statusLabel = useStatusLabel()
  const people = useMemo(() => new Map((allWorkers.data ?? []).map((p) => [p.id, p])), [allWorkers.data])
  const items = list.data?.items ?? []
  const closed = !!period.data?.closed_at
  const readOnly = !canManage || closed
  const fail = (error: unknown) => toast('error', errorMessage(error))
  const nameOf = (id: string) => {
    const p = people.get(id)
    return p ? fullName(p) : t('schedules.unknownWorker')
  }

  const [year, month] = filters.month.split('-').map(Number) as [number, number]
  const weeks = weeksOfMonth(year, month)
  const days = (filters.week ? weekDays(filters.week).filter((d) => d.startsWith(filters.month)) : Array.from({ length: daysInMonth(year, month) }, (_, i) => `${filters.month}-${pad(i + 1)}`))
  const allSelected = items.length > 0 && items.every((c) => selected.has(c.id))

  const changeStatus = (ids: string[], status: ChangeStatus, onDone?: () => void) =>
    setStatus.mutate(
      { ids, status },
      {
        onSuccess: ({ updated }) => {
          toast('success', t('changes.statusUpdated', { count: updated }))
          onDone?.()
        },
        onError: fail,
      },
    )

  const handleDownload = async () => {
    if (!ready) return
    setDownloading(true)
    try {
      const rows = await changesService.all(ready)
      downloadCsv(
        `novedades_${filters.month}.csv`,
        CSV_HEADER,
        rows.map((c) => [
          c.date,
          people.get(c.employee_id)?.cedula ?? '',
          nameOf(c.employee_id),
          c.type,
          c.reason,
          c.bio_entry_time ?? '',
          c.bio_exit_date ?? '',
          c.bio_exit_time ?? '',
          c.assigned,
          c.status,
        ]),
      )
    } catch (error) {
      fail(error)
    } finally {
      setDownloading(false)
    }
  }

  const handleUpload = async (file: File) => {
    try {
      const [header, ...rows] = await readCsvFile(file)
      if (!header || header[0]?.toLowerCase() !== 'fecha' || header[1]?.toLowerCase() !== 'cedula')
        return toast('error', t('schedules.import.badHeader'))
      const parsed: ChangeImportRow[] = []
      const errors: string[] = []
      rows.forEach((r, i) => {
        const [date = '', cedula = '', , type = '', reason = '', entry = '', exitDate = '', exit = '', assigned = '', statusCell = ''] = r
        const entryOk = normalizeTime(entry)
        const exitOk = normalizeTime(exit)
        const status = parseStatus(statusCell, (s, lng) => t(`changes.status.${s}`, { lng }))
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !CHANGE_TYPES.includes(type as ChangeType) || entryOk === null || exitOk === null || status === null)
          return errors.push(`${i + 2}: ${r.join(' · ').slice(0, 60)}`)
        parsed.push({
          date,
          cedula,
          type: type as ChangeType,
          reason: reason.slice(0, 200),
          bio_entry_time: entryOk || null,
          bio_exit_date: exitOk ? exitDate || date : null,
          bio_exit_time: exitOk || null,
          assigned: assigned.slice(0, 40),
          status,
        })
      })
      const result = parsed.length ? await importChanges.mutateAsync({ location: filters.location_id, rows: parsed }) : { created: 0, updated: 0, errors: [] }
      const allErrors = [...errors, ...result.errors]
      toast(
        allErrors.length ? 'error' : 'success',
        t('shifts.imported', { created: result.created, updated: result.updated }) + (allErrors.length ? ` · ${t('shifts.importErrors', { count: allErrors.length })}` : ''),
        allErrors,
      )
    } catch (error) {
      toast('error', error instanceof Error && error.message === 'too-large' ? t('common.fileTooLarge') : errorMessage(error))
    }
  }

  const head = 'border border-black/60 bg-changes-head px-2 py-2 text-left text-[11px] font-semibold text-white'
  const cell = 'border border-black/60 px-2 py-1.5 text-[12px] text-ink-soft'

  return (
    <PageShell wide>
      <PageHeader title={t('nav.changes.title')} subtitle={t('changes.subtitle')}>
        {closed && <Badge tone="danger">{t('changes.periodClosed')}</Badge>}
        <Badge tone="brand">{t('common.demoData')}</Badge>
      </PageHeader>

      <Toolbar wrap label={t('changes.toolbar.label')} className="items-end gap-x-1.5 gap-y-2 px-3 py-2">
        <Select label={t('schedules.filters.location')} value={filters.location_id} options={(locations.data ?? []).map((l) => ({ value: l.id, label: l.name }))} onChange={(v) => set({ local: v, trabajador: undefined })} className="w-[104px]" />
        <Select label={t('schedules.filters.month')} value={filters.month} options={monthOptions(year, i18n.language)} onChange={(v) => set({ mes: v, semana: undefined, dia: undefined })} className="w-40" />
        <Select
          label={t('schedules.filters.week')}
          value={filters.week ?? ''}
          placeholder={t('common.all')}
          options={weeks.map((w, i) => ({ value: w, label: `${i + 1} · ${formatDmy(w).slice(0, 5).replace('-', '/')}` }))}
          onChange={(v) => set({ semana: v, dia: undefined })}
          className="w-24"
        />
        <Select label={t('changes.filters.day')} value={filters.day ?? ''} placeholder={t('common.all')} options={days.map((d) => ({ value: d, label: d.slice(8) }))} onChange={(v) => set({ dia: v })} className="w-[88px]" />
        <Select
          label={t('changes.filters.worker')}
          value={filters.employee_id ?? ''}
          placeholder={t('common.all')}
          options={(workers.data ?? []).filter((p) => p.role === 'operativo').map((p) => ({ value: p.id, label: fullName(p) }))}
          onChange={(v) => set({ trabajador: v })}
          className="w-[120px]"
        />
        <Select label={t('changes.filters.type')} value={filters.type ?? ''} placeholder={t('common.all')} options={CHANGE_TYPES.map((c) => ({ value: c, label: t(`changes.types.${c}`) }))} onChange={(v) => set({ tipo: v })} className="w-[120px]" />
        {canManage && (
          <Select
            label={t('changes.filters.bulk')}
            value=""
            placeholder={selected.size ? `${t('changes.bulk.choose')} (${selected.size})` : t('changes.bulk.placeholder')}
            disabled={readOnly || selected.size === 0}
            options={CHANGE_STATUSES.map((s) => ({ value: s, label: statusLabel(s) }))}
            onChange={(v) => setBulk(v)}
            className="w-40"
          />
        )}
        <div className="ml-auto flex shrink-0 gap-1">
        {canManage && <ToolbarButton layout="stacked" icon={Disc3} label={t('changes.toolbar.close')} disabled={readOnly} onClick={() => setClosing(true)} />}
        <ToolbarButton layout="stacked" icon={Download} label={t('schedules.toolbar.download')} busy={downloading} onClick={() => void handleDownload()} />
        {canManage && <ToolbarUpload layout="stacked" icon={Upload} label={t('schedules.toolbar.upload')} disabled={readOnly} busy={importChanges.isPending} onFile={(f) => void handleUpload(f)} />}
        </div>
      </Toolbar>

      {list.isError ? (
        <ErrorState message={t('changes.loadError')} onRetry={() => void list.refetch()} />
      ) : list.isPending || !list.data ? (
        <SkeletonRows rows={8} />
      ) : items.length === 0 ? (
        <EmptyState message={t('changes.empty')} />
      ) : (
        <div className="relative overflow-x-auto pb-1">
          <table className="w-full min-w-[1080px] border-collapse">
            <caption className="sr-only">{t('nav.changes.title')}</caption>
            <thead>
              <tr>
                <th scope="col" className="w-8 px-1">
                  <Checkbox label={t('shifts.selectAll')} hideLabel checked={allSelected} onChange={(e) => setSelected(e.target.checked ? new Set(items.map((c) => c.id)) : new Set())} />
                </th>
                {(['date', 'workday', 'worker', 'bioEntry', 'bioExitDate', 'bioExit', 'assigned', 'reason', 'attachment'] as const).map((k) => (
                  <th key={k} scope="col" className={head}>
                    {t(`changes.columns.${k}`)}
                  </th>
                ))}
                <th scope="col" className={`${head} text-center`}>
                  {t('changes.columns.approved')}
                </th>
                <th scope="col" className="w-14 border border-black/60 bg-white px-1 py-2 text-center text-[11px] leading-3 font-semibold text-ink-soft">
                  {t('changes.columns.edit')}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((c, index) => {
                const name = nameOf(c.employee_id)
                const adj = c.adjustment
                const open = editing === c.id
                return (
                  <Fragment key={c.id}>
                    <tr aria-selected={selected.has(c.id)} className={index % 2 ? '[&>td:not(:first-child)]:bg-changes-row-alt' : '[&>td:not(:first-child)]:bg-white'}>
                      <td className="px-1 text-center">
                        <Checkbox
                          label={t('changes.selectRow', { name, date: formatDmy(c.date) })}
                          hideLabel
                          checked={selected.has(c.id)}
                          onChange={(e) =>
                            setSelected((prev) => {
                              const next = new Set(prev)
                              if (e.target.checked) next.add(c.id)
                              else next.delete(c.id)
                              return next
                            })
                          }
                        />
                      </td>
                      <td className={`${cell} whitespace-nowrap tabular-nums`}>{formatDmy(c.date)}</td>
                      <td className={cell}>{t(`changes.workdays.${c.workday}`)}</td>
                      <td className={`${cell} font-medium`}>{name}</td>
                      <td className={`${cell} tabular-nums`}>
                        {adj ? <Adjusted original={c.bio_entry_time} value={adj.entry_time} day={adj.entry_date && adj.entry_date !== c.date ? formatDmy(adj.entry_date).slice(0, 5) : null} /> : (c.bio_entry_time ?? '—')}
                      </td>
                      <td className={`${cell} whitespace-nowrap tabular-nums`}>{formatDmy((adj ? adj.exit_date : c.bio_exit_date) ?? '') || '—'}</td>
                      <td className={`${cell} tabular-nums`}>
                        {adj ? <Adjusted original={c.bio_exit_time} value={adj.exit_time} /> : (c.bio_exit_time ?? '—')}
                      </td>
                      <td className={`${cell} whitespace-nowrap tabular-nums`}>{c.assigned}</td>
                      <td className={cell}>
                        <span className="block font-medium">{t(`changes.types.${c.type}`)}</span>
                        <span className="block text-[11px] text-ink/60">{c.reason}</span>
                      </td>
                      <td className={cell}>
                        {c.attachment ? (
                          <span className="inline-flex max-w-[130px] items-center gap-1 truncate text-[11px] text-icon" title={c.attachment.name}>
                            <Paperclip aria-hidden className="size-3.5 shrink-0" />
                            <span className="truncate">{c.attachment.name}</span>
                          </span>
                        ) : canManage && !closed ? (
                          <button
                            type="button"
                            onClick={() => {
                              attachFor.current = c.id
                              attachInput.current?.click()
                            }}
                            disabled={attach.isPending && attach.variables?.id === c.id}
                            className="inline-flex items-center gap-1 rounded px-1 text-[11px] text-ink/70 underline decoration-dotted hover:text-icon"
                          >
                            {attach.isPending && attach.variables?.id === c.id ? <Spinner className="size-3" /> : <Paperclip aria-hidden className="size-3.5" />}
                            {t('changes.attach')}
                          </button>
                        ) : (
                          <span className="text-ink/40">—</span>
                        )}
                      </td>
                      <td className={`${cell} text-center`}>
                        <ApprovalButton status={c.status} label={`${name} ${formatDmy(c.date)}`} disabled={readOnly || setStatus.isPending} onChange={(s) => changeStatus([c.id], s)} />
                      </td>
                      <td className={`${cell} text-center`}>
                        <button
                          type="button"
                          onClick={() => setEditing(open ? null : c.id)}
                          disabled={readOnly}
                          aria-expanded={open}
                          aria-controls={`adjust-${c.id}`}
                          aria-label={t('changes.adjust.open', { name, date: formatDmy(c.date) })}
                          title={adj ? t('changes.adjust.edited') : t('changes.columns.edit')}
                          className={`relative mx-auto grid size-7 place-items-center rounded-full bg-status-yellow text-status-yellow-ink shadow-xs transition hover:brightness-95 disabled:opacity-35 ${open ? 'ring-2 ring-icon ring-offset-1' : ''}`}
                        >
                          <ChevronsRight aria-hidden className={`size-5 transition-transform ${open ? 'rotate-90' : ''}`} strokeWidth={2.75} />
                          {adj && <PencilLine aria-hidden className="absolute -top-1 -right-1 size-3.5 rounded-full bg-white p-px text-accent" />}
                        </button>
                      </td>
                    </tr>
                    {open && (
                      <tr id={`adjust-${c.id}`}>
                        <td />
                        <td colSpan={11} className="bg-black/[.03] px-2 py-2">
                          <div className="ml-auto max-w-[760px]">
                            <AdjustHoursPanel
                              change={c}
                              workerName={name}
                              busy={adjust.isPending}
                              onClose={() => setEditing(null)}
                              onSave={(input) =>
                                adjust.mutate(
                                  { id: c.id, input, by: user?.full_name ?? '' },
                                  {
                                    onSuccess: () => {
                                      setEditing(null)
                                      toast('success', t('changes.adjust.saved'))
                                    },
                                    onError: fail,
                                  },
                                )
                              }
                            />
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {list.data && list.data.pages > 1 && <Pagination page={list.data.page} pages={list.data.pages} onChange={(p) => set({ page: String(p) })} />}

      <input
        ref={attachInput}
        type="file"
        hidden
        accept="application/pdf,image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0]
          const id = attachFor.current
          e.target.value = ''
          if (file && id) attach.mutate({ id, file }, { onSuccess: () => toast('success', t('changes.attached')), onError: fail })
        }}
      />
      <ConfirmDialog
        open={!!bulk}
        title={t('changes.filters.bulk')}
        confirmLabel={bulk ? t('changes.bulk.mark', { status: statusLabel(bulk) }) : ''}
        tone="primary"
        busy={setStatus.isPending}
        onClose={() => setBulk(null)}
        onConfirm={() =>
          bulk &&
          changeStatus([...selected], bulk, () => {
            setBulk(null)
            setSelected(new Set())
          })
        }
      >
        <p>{bulk && t('changes.bulk.confirm', { count: selected.size, status: statusLabel(bulk) })}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={closing}
        title={t('changes.toolbar.close')}
        confirmLabel={t('changes.closeConfirm')}
        tone="danger"
        busy={closePeriod.isPending}
        onClose={() => setClosing(false)}
        onConfirm={() =>
          closePeriod.mutate(
            { location: filters.location_id, month: filters.month },
            { onSuccess: () => (setClosing(false), toast('success', t('changes.closed'))), onError: (e) => (setClosing(false), fail(e)) },
          )
        }
      >
        <p>{t('changes.closeText', { month: monthOptions(year, i18n.language).find((m) => m.value === filters.month)?.label ?? filters.month })}</p>
      </ConfirmDialog>
    </PageShell>
  )
}

function Adjusted({ original, value, day = null }: { original: string | null; value: string | null; day?: string | null }) {
  const { t } = useTranslation()
  if (original === value && !day) return <>{value ?? '—'}</>
  return (
    <span title={t('changes.adjust.edited')}>
      {day && <span className="mr-1 text-[11px] text-icon">{day}</span>}
      <span className="font-semibold text-icon">{value ?? '—'}</span>
      <s className="ml-1 text-[11px] text-ink/45">{original ?? '—'}</s>
    </span>
  )
}
