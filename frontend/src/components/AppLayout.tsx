import { Menu } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'

import logo from '../assets/logo-systema-nomina.webp'
import { Sidebar } from './Sidebar'

export function AppLayout() {
  const { t } = useTranslation()
  const [drawerOpen, setDrawerOpen] = useState(false)

  // The drawer closes on navigation (Sidebar onClose) and with Escape.
  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawerOpen])

  return (
    <div className="min-h-dvh bg-white lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        {t('app.skip')}
      </a>

      <aside className="sticky top-0 hidden h-dvh shrink-0 lg:block">
        <Sidebar />
      </aside>

      {/* Mobile / tablet header + drawer */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-black/5 bg-white/95 px-4 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label={t('nav.openMenu')}
          aria-expanded={drawerOpen}
          className="grid size-9 place-items-center rounded-lg text-icon hover:bg-black/5"
        >
          <Menu className="size-5" />
        </button>
        <img src={logo} alt={t('app.name')} className="h-7 w-auto" />
      </header>
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label={t('nav.menu')}>
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            className="absolute inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 animate-[slide-in_.2s_ease-out]">
            <Sidebar onClose={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      <main id="main" className="min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  )
}
