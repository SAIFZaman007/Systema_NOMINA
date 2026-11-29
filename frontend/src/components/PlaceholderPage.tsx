import { Construction } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { NavItem } from './navigation'

export function PlaceholderPage({ navKey }: { navKey: NavItem['key'] }) {
  const { t } = useTranslation()
  return (
    <div className="grid min-h-[70dvh] place-items-center px-4">
      <div className="max-w-sm text-center">
        <Construction aria-hidden className="mx-auto size-12 text-side-sub" />
        <h1 className="mt-4 text-xl font-semibold text-brand-navy">{t(`nav.${navKey}.title`)}</h1>
        <p className="mt-2 text-sm text-ink/60">
          {t('placeholder.title')}. {t('placeholder.text')}
        </p>
        <Link to="/turnos" className="mt-6 inline-flex h-9 items-center rounded-lg bg-icon px-4 text-sm font-medium text-white hover:bg-brand-violet">
          {t('placeholder.back')}
        </Link>
      </div>
    </div>
  )
}
