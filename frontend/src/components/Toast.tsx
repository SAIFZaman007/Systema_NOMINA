import { CircleAlert, CircleCheck, X } from 'lucide-react'
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react'

type Tone = 'success' | 'error'
interface ToastItem {
  id: number
  tone: Tone
  message: string
  details?: string[]
}

const ToastContext = createContext<((tone: Tone, message: string, details?: string[]) => void) | null>(null)
let nextId = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), [])
  const push = useCallback(
    (tone: Tone, message: string, details?: string[]) => {
      const id = ++nextId
      setToasts((all) => [...all.slice(-3), { id, tone, message, details }])
      window.setTimeout(() => dismiss(id), details?.length ? 9000 : 4500)
    },
    [dismiss],
  )
  const value = useMemo(() => push, [push])

  return (
    <ToastContext value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2 sm:left-auto">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl bg-white p-3.5 text-sm shadow-lg ring-1 ring-black/5"
          >
            {toast.tone === 'success' ? (
              <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-emerald-600" />
            ) : (
              <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-red-600" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-ink">{toast.message}</p>
              {toast.details && toast.details.length > 0 && (
                <ul className="mt-1 max-h-24 list-disc overflow-y-auto pl-4 text-xs text-ink/60">
                  {toast.details.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
            <button type="button" onClick={() => dismiss(toast.id)} aria-label="×" className="text-ink/40 hover:text-ink">
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  )
}

export function useToast() {
  const ctx = use(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}
