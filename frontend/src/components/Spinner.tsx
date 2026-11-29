import { LoaderCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function Spinner({ className = 'size-5' }: { className?: string }) {
  return <LoaderCircle aria-hidden className={`animate-spin ${className}`} />
}

export function FullPageSpinner() {
  const { t } = useTranslation()
  return (
    <div role="status" className="grid min-h-dvh place-items-center text-icon">
      <Spinner className="size-8" />
      <span className="sr-only">{t('common.loading')}</span>
    </div>
  )
}
