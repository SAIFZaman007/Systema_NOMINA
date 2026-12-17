import { FileText, Settings2, Share2, UserRound, type LucideIcon } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { Badge, PageShell } from '../../components/ui/States'
import { useAuth } from '../auth/AuthContext'
import { CostCentersTab } from './CostCentersTab'
import { PermissionsTab } from './PermissionsTab'
import { HourRulesTab } from './HourRulesTab'
import { PayrollTab } from './PayrollTab'

const TABS: { id: 'permisos' | 'roles-de-pago' | 'centros-de-costo' | 'reglas-de-horas'; key: 'permissions' | 'payroll' | 'centers' | 'hours'; icon: LucideIcon }[] = [
  { id: 'permisos', key: 'permissions', icon: UserRound },
  { id: 'roles-de-pago', key: 'payroll', icon: FileText },
  { id: 'centros-de-costo', key: 'centers', icon: Settings2 },
  { id: 'reglas-de-horas', key: 'hours', icon: Share2 },
]

export function SettingsPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const canEdit = user?.role === 'admin'
  const [params, setParams] = useSearchParams()
  const active = TABS.find((tab) => tab.id === params.get('tab')) ?? TABS[0]!
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const select = (index: number) => {
    const tab = TABS[(index + TABS.length) % TABS.length]!
    setParams({ tab: tab.id }, { replace: true })
    refs.current[TABS.indexOf(tab)]?.focus()
  }

  return (
    <PageShell>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-brand-navy sm:text-2xl">{t('nav.settings.title')}</h1>
        <div className="flex gap-1.5">
          {!canEdit && <Badge>{t('settings.readOnly')}</Badge>}
          <Badge tone="brand">{t('common.demoData')}</Badge>
        </div>
      </div>
      <section className="overflow-hidden rounded-xl bg-panel">
        <div role="tablist" aria-label={t('nav.settings.title')} className="grid grid-cols-2 gap-1 bg-tabs px-2 py-2 sm:flex sm:justify-center sm:gap-4 sm:px-3">
          {TABS.map((tab, i) => {
            const Icon = tab.icon
            const selected = tab.id === active.id
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  refs.current[i] = el
                }}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(i)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') select(i + 1)
                  if (e.key === 'ArrowLeft') select(i - 1)
                  if (e.key === 'Home') select(0)
                  if (e.key === 'End') select(TABS.length - 1)
                }}
                className={`inline-flex min-w-0 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 py-2 text-[12px] whitespace-nowrap text-ink sm:gap-2 sm:px-4 sm:text-[13px] transition-colors ${selected ? 'bg-tab-active font-medium' : 'hover:bg-white/60'}`}
              >
                <Icon aria-hidden className="size-4" />
                {t(`settings.tabs.${tab.key}`)}
              </button>
            )
          })}
        </div>
        <div role="tabpanel" id={`panel-${active.id}`} aria-labelledby={`tab-${active.id}`} tabIndex={0} className="min-h-[60dvh] px-3 py-6 focus-visible:outline-offset-[-4px] sm:px-6 sm:py-8">
          {active.key === 'permissions' && <PermissionsTab canEdit={canEdit} />}
          {active.key === 'payroll' && <PayrollTab canEdit={canEdit} />}
          {active.key === 'centers' && <CostCentersTab canEdit={canEdit} />}
          {active.key === 'hours' && <HourRulesTab canEdit={canEdit} />}
        </div>
      </section>
    </PageShell>
  )
}
