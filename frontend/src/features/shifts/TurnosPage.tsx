import { CalendarX2, RotateCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import logoTurnos from '../../assets/logo-turnos.webp'
import { Button, Dialog } from '../../components/Dialog'
import { Pagination } from '../../components/Pagination'
import { useToast } from '../../components/Toast'
import { errorMessage } from '../../lib/api'
import { useAuth } from '../auth/AuthContext'
import { downloadShifts, useApproveShifts, useDeleteShift, useImportShifts, useShifts, type Shift, type ShiftFilters } from './api'
import { FiltersDialog } from './FiltersDialog'
import { ShiftFormDialog } from './ShiftFormDialog'
import { GRID_COLS, ShiftRow } from './ShiftRow'
import { ShiftToolbar } from './ShiftToolbar'

const PAGE_SIZE = 10

/** Filters and page live in the URL so views can be bookmarked and shared. */
function useFiltersFromUrl() {
  const [params, setParams] = useSearchParams()
  const bool = (key: string) => (params.has(key) ? params.get(key) === 'true' : undefined)
  const filters: ShiftFilters = useMemo(
    () => ({
      search: params.get('q') ?? undefined,
      has_transport: bool('transport'),
      is_active: bool('active'),
      is_approved: bool('approved'),
      tag_ids: params.get('tags')?.split(',').filter(Boolean) ?? undefined,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params],
  )
  const page = Math.max(1, Number(params.get('page')) || 1)

  const update = (next: ShiftFilters, nextPage = 1) => {
    const p = new URLSearchParams()
    if (next.search) p.set('q', next.search)
    if (next.has_transport !== undefined) p.set('transport', String(next.has_transport))
    if (next.is_active !== undefined) p.set('active', String(next.is_active))
    if (next.is_approved !== undefined) p.set('approved', String(next.is_approved))
    if (next.tag_ids?.length) p.set('tags', next.tag_ids.join(','))
    if (nextPage > 1) p.set('page', String(nextPage))
    setParams(p, { replace: true })
  }
  return { filters, page, update }
}

export function TurnosPage() {
  const { t } = useTranslation()
  const toast = useToast()
  const { canManage } = useAuth()
  const { filters, page, update } = useFiltersFromUrl()
  const { data, isPending, isError, refetch, isFetching } = useShifts(page, PAGE_SIZE, filters)
  const approve = useApproveShifts()
  const importShifts = useImportShifts()
  const remove = useDeleteShift()

  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<Shift | null | undefined>(undefined) // undefined = closed, null = new
  const [deleting, setDeleting] = useState<Shift | null>(null)
  const [filtersOpen, setFiltersOpen] = useState<false | 'all' | 'tags'>(false)
  const [downloading, setDownloading] = useState(false)

  const items = useMemo(() => data?.items ?? [], [data])
  const visibleSelected = items.filter((s) => selected.has(s.id))
  const allSelected = items.length > 0 && visibleSelected.length === items.length
  const activeFilterCount = [filters.search, filters.has_transport, filters.is_active, filters.is_approved].filter(
    (v) => v !== undefined,
  ).length

  const toggle = (id: string, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })

  const handleApprove = () => {
    if (!visibleSelected.length) return toast('error', t('shifts.nothingToApprove'))
    approve.mutate(
      visibleSelected.map((s) => s.id),
      {
        onSuccess: ({ approved }) => {
          toast('success', t('shifts.approvedCount', { count: approved }))
          setSelected(new Set())
        },
        onError: (error) => toast('error', errorMessage(error)),
      },
    )
  }

  const handleUpload = (file: File) =>
    importShifts.mutate(file, {
      onSuccess: (result) =>
        toast(
          result.errors.length ? 'error' : 'success',
          `${t('shifts.imported', { created: result.created, updated: result.updated })}${result.errors.length ? ` · ${t('shifts.importErrors', { count: result.errors.length })}` : ''}`,
          result.errors,
        ),
      onError: (error) => toast('error', errorMessage(error)),
    })

  const handleDownload = async () => {
    setDownloading(true)
    try {
      await downloadShifts(filters)
    } catch {
      toast('error', t('shifts.exportError'))
    } finally {
      setDownloading(false)
    }
  }

  const confirmDelete = () => {
    if (!deleting) return
    remove.mutate(deleting.id, {
      onSuccess: () => toast('success', t('shifts.deleted')),
      onError: (error) => toast('error', errorMessage(error)),
      onSettled: () => setDeleting(null),
    })
  }

  const headers = [
    t('shifts.columns.entry'),
    t('shifts.columns.exit'),
    t('shifts.columns.entry2'),
    t('shifts.columns.exit2'),
    t('shifts.columns.break'),
  ]

  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img src={logoTurnos} alt="TurnOS" className="h-8 w-auto sm:h-9" />
          <h1 className="sr-only">{t('shifts.title')}</h1>
        </div>
        <p aria-live="polite" className="text-sm text-ink/60">
          {visibleSelected.length > 0 && t('shifts.selected', { count: visibleSelected.length })}
          {isFetching && !isPending && <RotateCw aria-hidden className="ml-2 inline size-3.5 animate-spin" />}
        </p>
      </header>

      <ShiftToolbar
        canManage={canManage}
        activeFilters={activeFilterCount}
        tagIds={filters.tag_ids ?? []}
        busy={{ upload: importShifts.isPending, download: downloading, approve: approve.isPending }}
        onFilter={() => setFiltersOpen('all')}
        onUpload={handleUpload}
        onDownload={() => void handleDownload()}
        onApprove={handleApprove}
        onFilterTags={() => setFiltersOpen('tags')}
        onAdd={() => setEditing(null)}
      />

      <section role="table" aria-label={t('shifts.title')} aria-rowcount={data?.total} className="md:overflow-x-auto">
        <div className="md:min-w-[704px]">
          <div role="rowgroup" className="hidden md:block">
            <div role="row" className={`grid items-end pb-1 text-center text-[13px] font-semibold text-ink-soft ${GRID_COLS}`}>
              <div role="columnheader" className="flex justify-start">
                <input
                  type="checkbox"
                  checked={allSelected}
                  disabled={!items.length}
                  onChange={(e) => setSelected(e.target.checked ? new Set(items.map((s) => s.id)) : new Set())}
                  aria-label={t('shifts.selectAll')}
                  className="size-[18px] cursor-pointer accent-ink"
                />
              </div>
              <div role="columnheader">{t('shifts.columns.name')}</div>
              {headers.map((h) => (
                <div key={h} role="columnheader">
                  {h}
                </div>
              ))}
              <div role="columnheader">{t('shifts.columns.transport')}</div>
              <div role="columnheader">{t('shifts.columns.tags')}</div>
              <div role="columnheader">
                <span className="sr-only">{t('shifts.columns.actions')}</span>
              </div>
            </div>
          </div>

          <div role="rowgroup" className="flex flex-col gap-3 md:gap-0">
            {isPending ? (
              Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="h-[62px] animate-pulse rounded-xl bg-black/[.04] md:my-1.5 md:h-9 md:rounded-md" />
              ))
            ) : isError ? (
              <div className="flex flex-col items-center gap-3 py-16 text-center">
                <p className="text-sm text-ink/70">{t('shifts.loadError')}</p>
                <Button variant="ghost" onClick={() => void refetch()}>
                  <RotateCw className="size-4" /> {t('common.retry')}
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-16 text-center">
                <CalendarX2 aria-hidden className="size-10 text-side-sub" />
                <p className="text-sm text-ink/70">{t('shifts.empty')}</p>
                {canManage && <Button onClick={() => setEditing(null)}>{t('shifts.emptyAction')}</Button>}
              </div>
            ) : (
              items.map((shift) => (
                <ShiftRow
                  key={shift.id}
                  shift={shift}
                  selected={selected.has(shift.id)}
                  onSelect={(checked) => toggle(shift.id, checked)}
                  canEdit={canManage}
                  onEdit={() => setEditing(shift)}
                  onDelete={() => setDeleting(shift)}
                />
              ))
            )}
          </div>
        </div>
      </section>

      {data && data.total > 0 && (
        <footer className="flex flex-col items-center gap-2 pt-2">
          <Pagination page={data.page} pages={data.pages} onChange={(p) => update(filters, p)} />
          <p className="text-xs text-ink/50">
            {t('shifts.pagination.summary', {
              from: (data.page - 1) * data.page_size + 1,
              to: Math.min(data.page * data.page_size, data.total),
              total: data.total,
            })}
          </p>
        </footer>
      )}

      <FiltersDialog open={!!filtersOpen} focusTags={filtersOpen === 'tags'} value={filters} onApply={(v) => update(v)} onClose={() => setFiltersOpen(false)} />
      <ShiftFormDialog open={editing !== undefined} shift={editing ?? null} onClose={() => setEditing(undefined)} />
      <Dialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={t('shifts.delete')}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" disabled={remove.isPending} onClick={confirmDelete}>
              {t('shifts.delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm">{t('shifts.confirmDelete', { name: deleting?.name ?? '' })}</p>
      </Dialog>
    </div>
  )
}
