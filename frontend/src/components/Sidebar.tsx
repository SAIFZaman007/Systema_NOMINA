import { ChevronsDown, LogOut, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'

import logo from '../assets/logo-systema-nomina.webp'
import { useAuth } from '../features/auth/AuthContext'
import { LanguageSwitcher } from './LanguageSwitcher'
import { PRIMARY_NAV, SECONDARY_NAV, type NavItem } from './navigation'

function NavEntry({ item, secondary, onNavigate }: { item: NavItem; secondary?: boolean; onNavigate?: () => void }) {
  const { t } = useTranslation()
  const Icon = item.icon
  return (
    <li>
      <NavLink
        to={item.to}
        onClick={onNavigate}
        className={({ isActive }) =>
          `group flex gap-2.5 rounded-xl px-2.5 py-2 transition-colors ${
            isActive ? (secondary ? 'bg-white/15' : 'bg-white/55 shadow-sm') : secondary ? 'hover:bg-white/10' : 'hover:bg-white/30'
          }`
        }
      >
        <Icon
          aria-hidden
          className={`mt-0.5 size-[18px] shrink-0 ${secondary ? 'fill-gold/0 text-gold' : 'text-side-text'}`}
          strokeWidth={2}
        />
        <span className="min-w-0">
          <span className={`block text-[15px] leading-5 ${secondary ? 'text-gold' : 'text-side-text'}`}>
            {t(`nav.${item.key}.title`)}
          </span>
          <span className={`block text-xs leading-4 ${secondary ? 'text-white/85' : 'text-side-text/60'}`}>
            {t(`nav.${item.key}.sub`)}
          </span>
        </span>
      </NavLink>
    </li>
  )
}

export function Sidebar({ onClose }: { onClose?: () => void }) {
  const { t } = useTranslation()
  const { user, logout } = useAuth()
  const [moreOpen, setMoreOpen] = useState(true)

  return (
    <div className="bg-sidebar flex h-full w-64 flex-col rounded-tr-[28px] rounded-br-lg lg:w-60">
      <div className="flex items-start justify-between gap-2 px-4 pt-5 pb-3">
        <div>
          <p className="text-[11px] text-side-text/70">{t('nav.portal')}</p>
          <img src={logo} alt={t('app.name')} className="mt-1 h-auto w-36" />
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('nav.closeMenu')}
            className="grid size-8 place-items-center rounded-lg text-side-text hover:bg-white/40"
          >
            <X className="size-5" />
          </button>
        )}
      </div>
      <div className="mx-4 border-t border-white/50" />

      <nav aria-label={t('nav.menu')} className="flex-1 overflow-y-auto px-2 py-3 [scrollbar-width:thin]">
        <ul className="space-y-1">
          {PRIMARY_NAV.map((item) => (
            <NavEntry key={item.key} item={item} onNavigate={onClose} />
          ))}
        </ul>
        <div className="mx-2 mt-3 border-t border-white/50" />
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          aria-controls="secondary-nav"
          aria-label={t('nav.more')}
          className="mt-2 ml-1.5 grid size-8 place-items-center rounded-lg text-side-text hover:bg-white/20"
        >
          <ChevronsDown aria-hidden className={`size-5 transition-transform ${moreOpen ? '' : '-rotate-90'}`} />
        </button>
        {moreOpen && (
          <ul id="secondary-nav" className="mt-1 space-y-1">
            {SECONDARY_NAV.map((item) => (
              <NavEntry key={item.key} item={item} secondary onNavigate={onClose} />
            ))}
          </ul>
        )}
      </nav>

      <div className="space-y-3 border-t border-white/15 px-4 py-4 text-white">
        <div className="flex items-center gap-2.5">
          {user?.avatar_url ? (
            <img src={user.avatar_url} alt="" className="size-9 rounded-full object-cover" />
          ) : (
            <span aria-hidden className="grid size-9 place-items-center rounded-full bg-white/15 text-sm font-semibold">
              {user?.full_name.charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user?.full_name}</p>
            <p className="truncate text-xs text-white/60">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            aria-label={t('auth.logout')}
            title={t('auth.logout')}
            className="grid size-8 place-items-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="size-4" />
          </button>
        </div>
        <LanguageSwitcher tone="light" />
      </div>
    </div>
  )
}
