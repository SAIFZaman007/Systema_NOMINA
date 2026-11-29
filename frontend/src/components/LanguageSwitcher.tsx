import { Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { LANGUAGES } from '../i18n'

const NAMES = { es: 'Español', en: 'English' } as const

export function LanguageSwitcher({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const { t, i18n } = useTranslation()
  const current = i18n.resolvedLanguage ?? 'es'
  const base = tone === 'light' ? 'text-white/70 hover:text-white' : 'text-ink/60 hover:text-ink'
  const active = tone === 'light' ? 'bg-white/20 text-white' : 'bg-icon text-white'

  return (
    <div role="group" aria-label={t('common.language')} className="inline-flex items-center gap-1">
      <Languages aria-hidden className={`size-4 ${tone === 'light' ? 'text-white/70' : 'text-icon'}`} />
      {LANGUAGES.map((lng) => (
        <button
          key={lng}
          type="button"
          onClick={() => void i18n.changeLanguage(lng)}
          aria-pressed={current === lng}
          aria-label={NAMES[lng]}
          lang={lng}
          className={`rounded px-1.5 py-0.5 text-xs font-semibold uppercase transition-colors ${current === lng ? active : base}`}
        >
          {lng}
        </button>
      ))}
    </div>
  )
}
