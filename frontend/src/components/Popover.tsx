import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

interface PopoverProps {
  trigger: (props: { id: string; open: boolean; toggle: () => void }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'left' | 'right'
  label: string
}

const GAP = 8
const MARGIN = 8

/**
 * Lightweight anchored popover: closes on outside click and Escape.
 * The panel is positioned with `position: fixed` from the trigger's box, so it is never clipped by a
 * scrolling ancestor (tables and toolbars use overflow-x-auto). It flips above the trigger when there
 * is not enough room below, and follows the trigger on scroll / resize.
 */
export function Popover({ trigger, children, align = 'right', label }: PopoverProps) {
  const [open, setOpen] = useState(false)
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' })
  const ref = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()

  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const anchor = ref.current?.getBoundingClientRect()
      const box = panel.current
      if (!anchor || !box) return
      const width = box.offsetWidth
      const height = box.offsetHeight
      const below = window.innerHeight - anchor.bottom - GAP - MARGIN
      const top = below >= height || anchor.top < height + GAP ? anchor.bottom + GAP : anchor.top - GAP - height
      const preferred = align === 'right' ? anchor.right - width : anchor.left
      const left = Math.min(Math.max(MARGIN, preferred), window.innerWidth - width - MARGIN)
      setStyle({ position: 'fixed', top: Math.max(MARGIN, top), left, maxHeight: window.innerHeight - 2 * MARGIN })
    }
    place()
    const observer = new ResizeObserver(place)
    if (panel.current) observer.observe(panel.current)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, align])

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Keep Escape from also closing a surrounding <dialog>.
      e.preventDefault()
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative inline-flex">
      {trigger({
        id,
        open,
        toggle: () => {
          setStyle({ visibility: 'hidden' })
          setOpen((v) => !v)
        },
      })}
      {open && (
        <div
          ref={panel}
          id={id}
          role="dialog"
          aria-label={label}
          style={style}
          className="z-50 w-64 overflow-y-auto rounded-xl bg-white p-3 text-left text-sm shadow-xl ring-1 ring-black/10"
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}
