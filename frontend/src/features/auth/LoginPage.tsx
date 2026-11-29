import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarClock, CircleCheck, Eye, EyeOff, LoaderCircle, Lock, Mail, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'

import logo from '../../assets/logo-systema-nomina.webp'
import { LanguageSwitcher } from '../../components/LanguageSwitcher'
import { ApiError, errorMessage } from '../../lib/api'
import { useAuth } from './AuthContext'

const schema = z.object({
  email: z.email({ error: 'auth.emailInvalid' }),
  password: z.string().min(1, { error: 'auth.passwordRequired' }).max(128),
  remember_me: z.boolean(),
})
type FormValues = z.infer<typeof schema>

export function LoginPage() {
  const { t } = useTranslation()
  const { status, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [showPassword, setShowPassword] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', remember_me: false },
  })

  const from = (location.state as { from?: string } | null)?.from ?? '/turnos'
  if (status === 'authenticated') return <Navigate to={from} replace />

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null)
    try {
      await login(values)
      await navigate(from, { replace: true })
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setServerError(t('auth.invalid'))
      else if (error instanceof ApiError && error.status === 429) setServerError(t('auth.tooMany'))
      else setServerError(errorMessage(error))
    }
  })

  const features = [
    { icon: CalendarClock, text: t('auth.feature1') },
    { icon: CircleCheck, text: t('auth.feature2') },
    { icon: Wallet, text: t('auth.feature3') },
  ]

  return (
    <div className="flex min-h-dvh bg-white">
      {/* Brand panel: same gradient as the application sidebar. */}
      <aside className="bg-sidebar relative hidden w-[44%] max-w-[640px] flex-col justify-between overflow-hidden rounded-r-[40px] p-10 lg:flex xl:p-14">
        <img src={logo} alt={t('app.name')} className="h-auto w-56 xl:w-64" />
        <div className="relative z-10 max-w-md text-white">
          <h2 className="text-3xl leading-tight font-semibold xl:text-4xl">{t('auth.heroTitle')}</h2>
          <p className="mt-4 text-base text-white/75">{t('auth.heroText')}</p>
          <ul className="mt-8 space-y-4">
            {features.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Icon aria-hidden className="size-5 text-gold" />
                </span>
                <span className="text-sm font-medium text-white/90">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative z-10 text-xs text-white/50">© {new Date().getFullYear()} Systema Nomina</p>
        <div aria-hidden className="absolute -right-24 -bottom-24 size-80 rounded-full bg-brand-violet/30 blur-3xl" />
      </aside>

      <main className="flex flex-1 flex-col px-4 py-6 sm:px-8">
        <div className="flex justify-end">
          <LanguageSwitcher />
        </div>
        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-[400px]">
            <img src={logo} alt={t('app.name')} className="mx-auto mb-10 h-auto w-52 lg:hidden" />
            <h1 className="text-2xl font-semibold text-brand-navy sm:text-3xl">{t('auth.title')}</h1>
            <p className="mt-2 text-sm text-ink/60">{t('auth.subtitle')}</p>

            <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
              {serverError && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                  {serverError}
                </p>
              )}

              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-ink">
                  {t('auth.email')}
                </label>
                <div className="relative">
                  <Mail aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink/40" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="username"
                    inputMode="email"
                    autoFocus
                    placeholder={t('auth.emailPlaceholder')}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? 'email-error' : undefined}
                    className="h-11 w-full rounded-lg border border-line bg-white pr-3 pl-10 text-sm transition-colors placeholder:text-ink/35 hover:border-[#bdbdbd] focus:border-accent focus:ring-3 focus:ring-accent/15 focus:outline-none aria-invalid:border-red-400"
                    {...register('email')}
                  />
                </div>
                {errors.email?.message && (
                  <p id="email-error" className="mt-1.5 text-xs text-red-600">
                    {t(errors.email.message as 'auth.emailInvalid')}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-ink">
                  {t('auth.password')}
                </label>
                <div className="relative">
                  <Lock aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink/40" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    aria-invalid={!!errors.password}
                    aria-describedby={errors.password ? 'password-error' : undefined}
                    className="h-11 w-full rounded-lg border border-line bg-white pr-11 pl-10 text-sm transition-colors hover:border-[#bdbdbd] focus:border-accent focus:ring-3 focus:ring-accent/15 focus:outline-none aria-invalid:border-red-400"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-md text-ink/50 hover:bg-black/5 hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                {errors.password?.message && (
                  <p id="password-error" className="mt-1.5 text-xs text-red-600">
                    {t(errors.password.message as 'auth.passwordRequired')}
                  </p>
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-sm text-ink/80 select-none">
                <input type="checkbox" className="size-4 rounded accent-icon" {...register('remember_me')} />
                {t('auth.remember')}
              </label>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-icon text-sm font-semibold text-white shadow-sm transition hover:bg-brand-violet focus-visible:outline-accent disabled:cursor-wait disabled:opacity-80"
              >
                {isSubmitting && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
                {isSubmitting ? t('auth.submitting') : t('auth.submit')}
              </button>
              <p className="text-center text-xs text-ink/50">{t('auth.forgot')}</p>
            </form>
          </div>
        </div>
      </main>
    </div>
  )
}
