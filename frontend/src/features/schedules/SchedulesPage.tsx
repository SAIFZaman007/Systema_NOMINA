import {
  CalendarCheck2,
  ChevronsRight,
  CircleCheck,
  CircleX,
  ClipboardCopy,
  Download,
  Disc3,
  MonitorUp,
  Save,
  Upload,
  UserMinus,
  UserPlus,
} from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { useToast } from '../../components/Toast'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Select } from '../../components/ui/Field'
import { Badge, EmptyState, ErrorState, PageHeader, PageShell, SkeletonRows } from '../../components/ui/States'
import { Toolbar, ToolbarButton, ToolbarUpload } from '../../components/ui/Toolbar'
import { errorMessage } from '../../lib/api'
import { downloadCsv, readCsvFile } from '../../lib/csv'
import { formatDmy, fromIso, mondayOf, todayIso, weekDays, weeksOfMonth } from '../../lib/dates'
import { useAuth } from '../auth/AuthContext'
import { useLocations, usePeople, useWorkers } from '../catalog/api'
import { fullName, type Person } from '../catalog/types'
import { useHourRules } from '../settings/api'
import { useTags } from '../shifts/api'
import { schedulesService, useScheduleWeek, useSetCells, useShiftCatalog, useWeekAction } from './api'
import { CopyFromDialog, PeoplePickerDialog } from './dialogs'
import { analyzeRow, formatHours } from './logic'
import { ScheduleCell } from './ScheduleCell'
import { filterShiftsByTags, parseTagParam } from './shiftPicker'
import { ShiftTagFilter } from './ShiftTagFilter'
import { WeekNav } from './WeekNav'
import { csvToChanges, scheduleToCsvRows } from './scheduleCsv'
import type { Assignment, CellChange, WeekRef, WeekStatus } from './types'

const STATUS_TONE: Record<WeekStatus, 'neutral' | 'info' | 'success'> = { draft: 'neutral', published: 'info', approved: 'success' }

type DialogKind = 'add' | 'remove' | 'copyFrom' | 'clear' | 'applyFixed' | 'saveFixed' | 'copyWeek' | 'approve' | null

function useWeekParams(defaultLocation: string | undefined) {
  const [params, setParams] = useSearchParams()
  const location = params.get('local') ?? defaultLocation ?? ''
  const rawWeek = params.get('semana')
  const week = rawWeek && /^\d{4}-\d{2}-\d{2}$/.test(rawWeek) ? mondayOf(rawWeek) : mondayOf(todayIso())
  const rawTags = params.get('etiquetas')
  const showAll = params.get('todos') === '1'
  const set = (next: { local?: string; semana?: string; etiquetas?: string[]; todos?: boolean }) => {
    const p = new URLSearchParams(params)
    if (next.local !== undefined) p.set('local', next.local)
    if (next.semana !== undefined) p.set('semana', next.semana)
    if (next.etiquetas !== undefined) {
      if (next.etiquetas.length) p.set('etiquetas', next.etiquetas.join(','))
      else p.delete('etiquetas')
    }
    if (next.todos !== undefined) {
      if (next.todos) p.set('todos', '1')
      else p.delete('todos')
    }
    // Rows are no longer paginated (they scroll): drop the old param from bookmarked URLs.
    p.delete('page')
    setParams(p, { replace: true })
  }
  return { location, week, rawTags, showAll, set }
}

export function SchedulesPage() {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const { canManage } = useAuth()
  const locations = useLocations()
  const { location, week, rawTags, showAll, set } = useWeekParams(locations.data?.[0]?.id)
  const ref: WeekRef | null = location ? { location_id: location, week_start: week } : null

  const weekQuery = useScheduleWeek(ref)
  const shiftsQuery = useShiftCatalog()
  const rulesQuery = useHourRules()
  const tagsQuery = useTags()
  const allWorkers = usePeople()
  const locationWorkers = useWorkers(location || undefined)

  const safeRef = ref ?? { location_id: '', week_start: week }
  const setCells = useSetCells(safeRef)
  const addRows = useWeekAction(safeRef, schedulesService.addRows)
  const removeRows = useWeekAction(safeRef, schedulesService.removeRows)
  const replaceRow = useWeekAction(safeRef, (r, a: { from: string; to: string }) => schedulesService.replaceRow(r, a.from, a.to))
  const applyFixed = useWeekAction(safeRef, (r) => schedulesService.applyFixed(r))
  const copyFrom = useWeekAction(safeRef, (r, a: { source: string; targets: string[] }) => schedulesService.copyFromEmployee(r, a.source, a.targets))
  const copyWeek = useWeekAction(safeRef, (r) => schedulesService.copyPreviousWeek(r))
  const clear = useWeekAction(safeRef, (r) => schedulesService.clear(r))
  const publish = useWeekAction(safeRef, (r) => schedulesService.publish(r))
  const approve = useWeekAction(safeRef, (r) => schedulesService.approve(r))
  const [savingFixed, setSavingFixed] = useState(false)

  const [dialog, setDialog] = useState<DialogKind>(null)
  const [active, setActive] = useState<{ employee: string; date: string } | null>(null)
  const [clipboard, setClipboard] = useState<Assignment | null>(null)

  const data = weekQuery.data
  const shifts = useMemo(() => shiftsQuery.data ?? [], [shiftsQuery.data])
  // Shift tag filter (header): narrows the shifts offered in the cells, never the rows or the assignments.
  const tagIds = useMemo(() => parseTagParam(rawTags, tagsQuery.data), [rawTags, tagsQuery.data])
  // "Ver todos los Turnos" pauses the filter without losing the chosen tags.
  const filtered = tagIds.length > 0 && !showAll
  const pickerShifts = useMemo(() => (filtered ? filterShiftsByTags(shifts, tagIds) : shifts), [shifts, tagIds, filtered])
  const shiftById = useMemo(() => new Map(shifts.map((s) => [s.id, s])), [shifts])
  const peopleById = useMemo(() => new Map((allWorkers.data ?? []).map((p) => [p.id, p])), [allWorkers.data])
  const days = weekDays(week)
  const dayNames = t('schedules.days', { returnObjects: true }) as string[]
  const readOnly = !canManage || data?.status === 'approved'

  const rows = data?.employee_ids ?? []
  const available = (locationWorkers.data ?? []).filter((p) => !rows.includes(p.id))
  const rowPeople = rows.map((id) => peopleById.get(id)).filter((p): p is Person => !!p)

  const analysis = useMemo(() => {
    const map = new Map<string, ReturnType<typeof analyzeRow>>()
    if (!data || !rulesQuery.data) return map
    for (const id of data.employee_ids) map.set(id, analyzeRow(days, data.cells[id], shiftById, rulesQuery.data.schedule_limits))
    return map
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, rulesQuery.data, shiftById, week])
  const issueCount = [...analysis.values()].reduce((n, a) => n + Object.keys(a.issues).length + (a.overWeekly ? 1 : 0), 0)

  const fail = useCallback((error: unknown) => toast('error', errorMessage(error)), [toast])
  const change = useCallback((changes: CellChange[]) => setCells.mutate(changes, { onError: fail }), [setCells, fail])

  const monthOptions = useMemo(() => {
    const year = fromIso(week).getFullYear()
    const fmt = new Intl.DateTimeFormat(i18n.language, { month: 'long' })
    return [year - 1, year, year + 1].flatMap((y) =>
      Array.from({ length: 12 }, (_, m) => {
        const label = fmt.format(new Date(y, m, 1))
        return { value: `${y}-${String(m + 1).padStart(2, '0')}`, label: `${label.charAt(0).toUpperCase()}${label.slice(1)} ${y}` }
      }),
    )
  }, [week, i18n.language])
  // The month of a week is the month of its Thursday (ISO rule), so a week never shows under two months.
  const thursday = days[3]!
  const monthValue = thursday.slice(0, 7)
  const [selYear, selMonth] = monthValue.split('-').map(Number) as [number, number]
  const weekOptions = weeksOfMonth(selYear, selMonth)
    .filter((monday) => weekDays(monday)[3]!.slice(0, 7) === monthValue)
    .map((monday, i) => ({
      value: monday,
      label: t('schedules.weekOption', { n: i + 1, from: formatDmy(monday).slice(0, 5).replace('-', '/'), to: formatDmy(weekDays(monday)[6]!).slice(0, 5).replace('-', '/') }),
    }))

  const handleUpload = async (file: File) => {
    if (!data) return
    try {
      const table = await readCsvFile(file)
      const result = csvToChanges(table, data, rowPeople, shifts)
      if (result.headerError) return toast('error', t('schedules.import.badHeader'))
      if (result.changes.length) await setCells.mutateAsync(result.changes)
      toast(
        result.errors.length ? 'error' : 'success',
        t('schedules.import.done', { count: result.changes.length }) +
          (result.errors.length ? ` · ${t('schedules.import.errors', { count: result.errors.length })}` : ''),
        result.errors,
      )
    } catch (error) {
      toast('error', error instanceof Error && error.message === 'too-large' ? t('common.fileTooLarge') : errorMessage(error))
    }
  }

  const handleDownload = () => {
    if (!data) return
    const { header, rows: csvRows } = scheduleToCsvRows(data, peopleById, shiftById, dayNames)
    const locName = locations.data?.find((l) => l.id === location)?.name ?? 'local'
    downloadCsv(`horarios_${locName.replace(/\W+/g, '-').toLowerCase()}_${week}.csv`, header, csvRows)
  }

  const paste = (employee: string, date: string) => clipboard && change([{ employee_id: employee, date, value: clipboard }])

  const statusLabel = data ? t(`schedules.status.${data.status}`) : ''

  return (
    <PageShell wide>
      <PageHeader title={t('nav.schedules.title')} subtitle={t('schedules.subtitle')}>
        {canManage && (
          <ShiftTagFilter
            tags={tagsQuery.data ?? []}
            loading={tagsQuery.isPending}
            value={tagIds}
            showAll={showAll}
            // Choosing tags means "filter by them", so it also turns "Ver todos los Turnos" off.
            onChange={(ids) => set({ etiquetas: ids, todos: false })}
            onShowAllChange={(todos) => set({ todos })}
          />
        )}
        {data && <Badge tone={STATUS_TONE[data.status]}>{statusLabel}</Badge>}
        {issueCount > 0 && <Badge tone="warning">{t('schedules.issueCount', { count: issueCount })}</Badge>}
        <Badge tone="brand">{t('common.demoData')}</Badge>
      </PageHeader>

      <Toolbar wrap label={t('schedules.toolbar.label')} className="items-end gap-x-1 gap-y-2 px-3 py-2">
        <div className="flex max-w-full flex-wrap items-end gap-2 pr-1 sm:flex-nowrap">
          <Select
            label={t('schedules.filters.location')}
            value={location}
            options={(locations.data ?? []).map((l) => ({ value: l.id, label: l.name }))}
            onChange={(v) => set({ local: v })}
            className="w-28"
          />
          <Select
            label={t('schedules.filters.month')}
            value={monthValue}
            options={monthOptions}
            onChange={(v) => {
              const [y, m] = v.split('-').map(Number) as [number, number]
              const first = weeksOfMonth(y, m).find((monday) => weekDays(monday)[3]!.slice(0, 7) === v)
              set({ semana: first ?? mondayOf(`${v}-01`) })
            }}
            className="w-44"
          />
          <Select
            label={t('schedules.filters.week')}
            value={week}
            options={weekOptions}
            onChange={(v) => set({ semana: v })}
            className="w-48"
          />
        </div>
        <span aria-hidden className="mx-1 hidden h-10 w-px shrink-0 self-center bg-black/10 2xl:block" />
        {canManage && (
          <>
            <ToolbarButton layout="stacked" icon={Disc3} label={t('schedules.toolbar.applyFixed')} disabled={readOnly || !data} onClick={() => setDialog('applyFixed')} />
            <ToolbarButton layout="stacked" icon={Save} label={t('schedules.toolbar.saveFixed')} disabled={!data} busy={savingFixed} onClick={() => setDialog('saveFixed')} />
            <ToolbarButton
              layout="stacked"
              icon={MonitorUp}
              label={t('schedules.toolbar.publish')}
              disabled={readOnly || data?.status !== 'draft'}
              busy={publish.isPending}
              onClick={() => publish.mutate(undefined, { onSuccess: () => toast('success', t('schedules.published')), onError: fail })}
            />
            <ToolbarButton layout="stacked" icon={ClipboardCopy} label={t('schedules.toolbar.copyFrom')} disabled={readOnly || rows.length < 2} onClick={() => setDialog('copyFrom')} />
            <ToolbarButton layout="stacked" icon={CircleX} label={t('schedules.toolbar.clear')} disabled={readOnly || !data} onClick={() => setDialog('clear')} />
          </>
        )}
        <ToolbarButton layout="stacked" icon={Download} label={t('schedules.toolbar.download')} disabled={!data} onClick={handleDownload} />
        {canManage && (
          <>
            <ToolbarUpload layout="stacked" icon={Upload} label={t('schedules.toolbar.upload')} disabled={readOnly || !data} busy={setCells.isPending} onFile={(f) => void handleUpload(f)} />
            <ToolbarButton layout="stacked" icon={CircleCheck} label={t('schedules.toolbar.approve')} disabled={readOnly || data?.status !== 'published'} onClick={() => setDialog('approve')} />
            <ToolbarButton layout="stacked" icon={ChevronsRight} label={t('schedules.toolbar.copyWeek')} disabled={readOnly || !data} onClick={() => setDialog('copyWeek')} />
          </>
        )}
      </Toolbar>

      {weekQuery.isError || shiftsQuery.isError ? (
        <ErrorState
          message={t('schedules.loadError')}
          onRetry={() => {
            void weekQuery.refetch()
            void shiftsQuery.refetch()
          }}
        />
      ) : !data || shiftsQuery.isPending || allWorkers.isPending ? (
        <SkeletonRows rows={6} className="h-20" />
      ) : (
        // Every row of the week is rendered; the grid scrolls inside its own box (both axes) so the day
        // header and the worker column stay pinned while the user moves through long lists.
        <section
          aria-label={t('schedules.gridLabel', { week: formatDmy(week) })}
          data-testid="schedule-scroll"
          className="relative max-h-[max(22rem,calc(100dvh-21rem))] overflow-auto overscroll-contain pb-2"
        >
          <div role="grid" aria-rowcount={rows.length + 1} aria-colcount={8} aria-readonly={readOnly} className="min-w-[880px]">
            <div role="row" className="sticky top-0 z-20 grid grid-cols-[156px_repeat(7,minmax(92px,1fr))] items-end gap-x-1.5 bg-white">
              <div role="columnheader" className="sticky left-0 z-10 flex items-end justify-around bg-white pb-1">
                {canManage && (
                  <>
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => setDialog('add')}
                      className="flex flex-col items-center gap-0.5 rounded-lg px-1.5 py-1 text-[11px] text-ink-soft hover:bg-black/5 disabled:opacity-40"
                    >
                      <UserPlus aria-hidden className="size-5 text-ink/80" />
                      {t('schedules.addRow')}
                    </button>
                    <button
                      type="button"
                      disabled={readOnly || rows.length === 0}
                      onClick={() => setDialog('remove')}
                      className="flex flex-col items-center gap-0.5 rounded-lg px-1.5 py-1 text-[11px] text-ink-soft hover:bg-black/5 disabled:opacity-40"
                    >
                      <UserMinus aria-hidden className="size-5 text-ink/80" />
                      {t('schedules.removeRow')}
                    </button>
                  </>
                )}
              </div>
              {days.map((d, i) => (
                <div
                  key={d}
                  role="columnheader"
                  className={`bg-line py-2 text-center text-[12px] leading-4 text-ink-soft uppercase ${i === 0 ? 'rounded-tl-md' : ''} ${i === 6 ? 'rounded-tr-md' : ''} ${d === todayIso() ? 'font-semibold text-icon' : ''}`}
                >
                  {dayNames[i]}
                  <span className="block text-[11px] normal-case">{formatDmy(d)}</span>
                </div>
              ))}
            </div>

            {rows.length === 0 ? (
              <EmptyState
                icon={CalendarCheck2}
                message={t('schedules.emptyWeek')}
                action={canManage && !readOnly ? <button type="button" onClick={() => setDialog('add')} className="text-sm font-medium text-icon underline">{t('schedules.addRow')}</button> : undefined}
              />
            ) : (
              rows.map((employeeId) => {
                const person = peopleById.get(employeeId)
                const name = person ? fullName(person) : t('schedules.unknownWorker')
                const info = analysis.get(employeeId)
                return (
                  <div key={employeeId} role="row" className="grid grid-cols-[156px_repeat(7,minmax(92px,1fr))] items-start gap-x-1.5 border-b border-black/[.04] py-2">
                    <div role="rowheader" className="sticky left-0 z-10 flex flex-col gap-1 bg-white pt-6 pr-1">
                      <span className="text-[11px] text-ink/60">
                        {t('schedules.cedula')} <span className="tabular-nums">{person?.cedula ?? '—'}</span>
                      </span>
                      <Select
                        label={t('schedules.worker')}
                        labelMode="hidden"
                        size="sm"
                        value={employeeId}
                        disabled={readOnly}
                        options={[
                          { value: employeeId, label: name },
                          ...available.map((p) => ({ value: p.id, label: fullName(p) })),
                        ]}
                        onChange={(to) => to !== employeeId && replaceRow.mutate({ from: employeeId, to }, { onError: fail })}
                      />
                      {info && (
                        <span className={`text-[11px] tabular-nums ${info.overWeekly ? 'font-medium text-amber-700' : 'text-ink/55'}`} title={info.overWeekly ? t('schedules.issues.weekly') : undefined}>
                          {formatHours(info.minutes)}
                          {info.overWeekly && ` · ${t('schedules.issues.weeklyShort')}`}
                        </span>
                      )}
                    </div>
                    {days.map((date, i) => (
                      <ScheduleCell
                        key={date}
                        employeeName={name}
                        dayLabel={`${dayNames[i]} ${formatDmy(date)}`}
                        value={data.cells[employeeId]?.[date]}
                        shifts={pickerShifts}
                        filtered={filtered}
                        shiftById={shiftById}
                        issues={info?.issues[date]}
                        active={active?.employee === employeeId && active.date === date}
                        readOnly={readOnly}
                        canPaste={!!clipboard}
                        onFocus={() => setActive({ employee: employeeId, date })}
                        onChange={(value) => change([{ employee_id: employeeId, date, value }])}
                        onCopy={() => {
                          setClipboard(data.cells[employeeId]?.[date] ?? null)
                          toast('success', t('schedules.copied'))
                        }}
                        onPaste={() => paste(employeeId, date)}
                        onPasteRow={() => clipboard && change(days.map((d) => ({ employee_id: employeeId, date: d, value: clipboard })))}
                        onPasteColumn={() => clipboard && change(rows.map((id) => ({ employee_id: id, date, value: clipboard })))}
                      />
                    ))}
                  </div>
                )
              })
            )}
          </div>
        </section>
      )}

      <WeekNav week={week} weeks={weekOptions} onChange={(monday) => set({ semana: monday })} />

      <PeoplePickerDialog
        open={dialog === 'add'}
        title={t('schedules.addTitle')}
        confirmLabel={t('schedules.addRow')}
        people={available}
        busy={addRows.isPending}
        onClose={() => setDialog(null)}
        onConfirm={(ids) => addRows.mutate(ids, { onSuccess: () => setDialog(null), onError: fail })}
      />
      <PeoplePickerDialog
        open={dialog === 'remove'}
        title={t('schedules.removeTitle')}
        confirmLabel={t('schedules.removeRow')}
        tone="danger"
        people={rowPeople}
        busy={removeRows.isPending}
        onClose={() => setDialog(null)}
        onConfirm={(ids) => removeRows.mutate(ids, { onSuccess: () => setDialog(null), onError: fail })}
      />
      <CopyFromDialog
        open={dialog === 'copyFrom'}
        people={rowPeople}
        busy={copyFrom.isPending}
        onClose={() => setDialog(null)}
        onConfirm={(source, targets) =>
          copyFrom.mutate(
            { source, targets },
            { onSuccess: () => (setDialog(null), toast('success', t('schedules.copyFrom.done', { count: targets.length }))), onError: fail },
          )
        }
      />
      <ConfirmDialog
        open={dialog === 'clear'}
        title={t('schedules.toolbar.clear')}
        confirmLabel={t('schedules.clearConfirm')}
        tone="danger"
        busy={clear.isPending}
        onClose={() => setDialog(null)}
        onConfirm={() => clear.mutate(undefined, { onSuccess: () => (setDialog(null), toast('success', t('schedules.cleared'))), onError: fail })}
      >
        <p>{t('schedules.clearText', { week: formatDmy(week) })}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === 'applyFixed'}
        title={t('schedules.toolbar.applyFixed')}
        confirmLabel={t('common.apply')}
        busy={applyFixed.isPending}
        onClose={() => setDialog(null)}
        onConfirm={() =>
          applyFixed.mutate(undefined, {
            onSuccess: (res) => {
              setDialog(null)
              const applied = (res as { applied?: number }).applied ?? 0
              toast(applied ? 'success' : 'error', applied ? t('schedules.fixedApplied', { count: applied }) : t('schedules.noFixed'))
            },
            onError: fail,
          })
        }
      >
        <p>{t('schedules.applyFixedText')}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === 'saveFixed'}
        title={t('schedules.toolbar.saveFixed')}
        confirmLabel={t('common.save')}
        busy={savingFixed}
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          if (!ref) return
          setSavingFixed(true)
          try {
            const { saved } = await schedulesService.saveFixed(ref)
            toast('success', t('schedules.fixedSaved', { count: saved }))
            setDialog(null)
          } catch (error) {
            fail(error)
          } finally {
            setSavingFixed(false)
          }
        }}
      >
        <p>{t('schedules.saveFixedText')}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === 'copyWeek'}
        title={t('schedules.toolbar.copyWeek')}
        confirmLabel={t('schedules.copyWeekConfirm')}
        busy={copyWeek.isPending}
        onClose={() => setDialog(null)}
        onConfirm={() => copyWeek.mutate(undefined, { onSuccess: () => (setDialog(null), toast('success', t('schedules.weekCopied'))), onError: fail })}
      >
        <p>{t('schedules.copyWeekText')}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === 'approve'}
        title={t('schedules.toolbar.approve')}
        confirmLabel={t('schedules.toolbar.approve')}
        busy={approve.isPending}
        onClose={() => setDialog(null)}
        onConfirm={() => approve.mutate(undefined, { onSuccess: () => (setDialog(null), toast('success', t('schedules.approved'))), onError: fail })}
      >
        <p>{t('schedules.approveText')}</p>
        {issueCount > 0 && <p className="font-medium text-amber-700">{t('schedules.approveWithIssues', { count: issueCount })}</p>}
      </ConfirmDialog>
    </PageShell>
  )
}
