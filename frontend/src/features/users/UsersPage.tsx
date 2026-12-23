import { ChevronRight, Download, RefreshCw, Trash2, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { Pagination } from '../../components/Pagination'
import { useToast } from '../../components/Toast'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Checkbox, SearchInput, Select } from '../../components/ui/Field'
import { Badge, EmptyState, ErrorState, PageShell, SkeletonRows } from '../../components/ui/States'
import { ToolbarButton } from '../../components/ui/Toolbar'
import { errorMessage } from '../../lib/api'
import { downloadCsv } from '../../lib/csv'
import { formatDmy } from '../../lib/dates'
import { useAuth } from '../auth/AuthContext'
import { ROLES, type Person, type Role } from '../catalog/types'
import { fetchAllUsers, useDeleteUsers, useSyncUsers, useUsers } from './api'
import { UserFormDialog } from './UserFormDialog'

const PAGE_SIZE = 15
const GRID = 'grid grid-cols-[44px_minmax(120px,1.2fr)_minmax(140px,1.4fr)_120px_100px_120px_56px] items-center gap-x-3'

export function UsersPage() {
  const { t } = useTranslation()
  const toast = useToast()
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const roleParam = params.get('rol')
  const role = ROLES.includes(roleParam as Role) ? (roleParam as Role) : undefined
  const page = Math.max(1, Number(params.get('page')) || 1)
  const filters = useMemo(() => ({ search: search || undefined, role }), [search, role])
  const set = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v)
      else p.delete(k)
    }
    if (!('page' in patch)) p.delete('page')
    setParams(p, { replace: true })
  }

  const list = useUsers(page, PAGE_SIZE, filters)
  const remove = useDeleteUsers()
  const sync = useSyncUsers()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<Person | null | undefined>(undefined)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const items = list.data?.items ?? []
  const allSelected = items.length > 0 && items.every((p) => selected.has(p.id))
  const fail = (error: unknown) => toast('error', errorMessage(error))

  /** "Sincronizar Datos": pulls the company database, matched by external_id (see service.ts › SyncResult). */
  const runSync = () =>
    sync.mutate(undefined, {
      onSuccess: (r) => {
        const details = [
          ...(r.unlinked > 0 ? [t('users.sync.unlinked', { count: r.unlinked })] : []),
          ...(r.missing.length > 0 ? [t('users.sync.missing', { ids: r.missing.slice(0, 10).join(', ') })] : []),
        ]
        toast('success', t('users.sync.done', { matched: r.matched, updated: r.updated, created: r.created }), details)
      },
      onError: fail,
    })

  const download = async () => {
    setDownloading(true)
    try {
      const rows = await fetchAllUsers(filters)
      downloadCsv(
        'usuarios.csv',
        ['nombre', 'apellido', 'cedula', 'correo', 'tipo', 'fecha_ingreso', 'activo', 'id_externo'],
        rows.map((p) => [p.first_name, p.last_name, p.cedula, p.email ?? '', t(`users.roles.${p.role}`), p.hire_date, p.is_active ? 'si' : 'no', p.external_id ?? '']),
      )
    } catch (error) {
      fail(error)
    } finally {
      setDownloading(false)
    }
  }

  const head = 'text-[15px] font-semibold text-ink-soft'
  return (
    <PageShell>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-brand-navy sm:text-2xl">{t('nav.users.title')}</h1>
        <Badge tone="brand">{t('common.demoData')}</Badge>
      </div>
      <section className="rounded-2xl bg-panel p-3 sm:p-4">
        <div role="toolbar" aria-label={t('users.toolbar.label')} className="bg-toolbar -mx-1 -mt-1 mb-4 flex flex-wrap items-end gap-2 rounded-xl px-3 py-2.5 shadow-[0_4px_10px_rgba(0,0,0,.15)] sm:-mx-2 sm:-mt-2">
          <SearchInput label={t('users.search')} value={search} onChange={(v) => set({ q: v || undefined })} className="w-full sm:w-72" />
          <Select
            label={t('users.filters.role')}
            labelMode="plain"
            value={role ?? ''}
            placeholder={t('common.all')}
            options={ROLES.map((r) => ({ value: r, label: t(`users.roles.${r}`) }))}
            onChange={(v) => set({ rol: v || undefined })}
            className="w-32"
            labelClassName="text-[13px]"
          />
          <span className="flex-1" />
          {isAdmin && (
            <ToolbarButton icon={RefreshCw} label={t('users.toolbar.sync')} busy={sync.isPending} onClick={runSync} />
          )}
          {isAdmin && <ToolbarButton icon={UserPlus} label={t('users.toolbar.add')} onClick={() => setEditing(null)} />}
          {isAdmin && <ToolbarButton icon={Trash2} label={t('users.toolbar.delete')} disabled={selected.size === 0} badge={selected.size} onClick={() => setConfirmDelete(true)} />}
          <ToolbarButton icon={Download} label={t('users.toolbar.download')} busy={downloading} onClick={() => void download()} />
        </div>

        <div className="relative overflow-x-auto">
          <div role="table" aria-label={t('nav.users.title')} aria-rowcount={list.data?.total} className="min-w-[760px]">
            <div role="rowgroup">
              <div role="row" className={`${GRID} rounded-lg bg-white px-2 py-2.5`}>
                <div role="columnheader" className={head}>
                  <span className="sr-only">{t('users.columns.select')}</span>
                  {isAdmin && <Checkbox label={t('shifts.selectAll')} hideLabel checked={allSelected} onChange={(e) => setSelected(e.target.checked ? new Set(items.map((p) => p.id)) : new Set())} />}
                </div>
                <div role="columnheader" className={head}>{t('users.columns.firstName')}</div>
                <div role="columnheader" className={head}>{t('users.columns.lastName')}</div>
                <div role="columnheader" className={head}>{t('users.columns.cedula')}</div>
                <div role="columnheader" className={head}>{t('users.columns.role')}</div>
                <div role="columnheader" className={head}>{t('users.columns.hireDate')}</div>
                <div role="columnheader" className={`${head} text-center`}>{t('users.columns.edit')}</div>
              </div>
            </div>
            <div role="rowgroup" className="mt-3 rounded-lg bg-panel-row px-2 py-1.5">
              {list.isError ? (
                <ErrorState message={t('users.loadError')} onRetry={() => void list.refetch()} />
              ) : list.isPending ? (
                <SkeletonRows rows={10} className="h-7" />
              ) : items.length === 0 ? (
                <EmptyState message={t('users.empty')} />
              ) : (
                items.map((p) => {
                  const name = `${p.first_name} ${p.last_name}`
                  return (
                    <div key={p.id} role="row" aria-selected={selected.has(p.id)} className={`${GRID} py-1.5 text-sm ${p.is_active ? '' : 'text-muted'}`}>
                      <div role="cell" className="flex justify-center">
                        {isAdmin && (
                          <Checkbox
                            label={t('users.selectRow', { name })}
                            hideLabel
                            checked={selected.has(p.id)}
                            onChange={(e) =>
                              setSelected((prev) => {
                                const next = new Set(prev)
                                if (e.target.checked) next.add(p.id)
                                else next.delete(p.id)
                                return next
                              })
                            }
                          />
                        )}
                      </div>
                      <div role="cell" className="truncate">{p.first_name}</div>
                      <div role="cell" className="truncate">
                        {p.last_name}
                        {!p.is_active && <span className="ml-2 text-[11px]">({t('shifts.inactive')})</span>}
                      </div>
                      <div role="cell" className="tabular-nums">{p.cedula}</div>
                      <div role="cell">{t(`users.roles.${p.role}`)}</div>
                      <div role="cell" className="tabular-nums">{formatDmy(p.hire_date)}</div>
                      <div role="cell" className="flex justify-center">
                        <button
                          type="button"
                          onClick={() => setEditing(p)}
                          disabled={!isAdmin}
                          aria-label={t('users.editRow', { name })}
                          className="grid size-5 place-items-center rounded-[4px] bg-plum text-white transition hover:bg-icon disabled:opacity-40"
                        >
                          <ChevronRight aria-hidden className="size-4" strokeWidth={3} />
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
        {list.data && list.data.pages > 1 && (
          <div className="mt-4">
            <Pagination page={list.data.page} pages={list.data.pages} onChange={(n) => set({ page: String(n) })} />
          </div>
        )}
      </section>

      <UserFormDialog open={editing !== undefined} person={editing ?? null} onClose={() => setEditing(undefined)} />
      <ConfirmDialog
        open={confirmDelete}
        title={t('users.toolbar.delete')}
        confirmLabel={t('common.delete')}
        tone="danger"
        busy={remove.isPending}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() =>
          remove.mutate([...selected], {
            onSuccess: ({ deleted }) => {
              toast('success', t('users.deleted', { count: deleted }))
              setSelected(new Set())
              setConfirmDelete(false)
            },
            onError: (e) => (setConfirmDelete(false), fail(e)),
          })
        }
      >
        <p>{t('users.confirmDelete', { count: selected.size })}</p>
      </ConfirmDialog>
    </PageShell>
  )
}
