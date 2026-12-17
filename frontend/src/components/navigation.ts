import { Bell, CircleCheck, PanelsTopLeft, User, Watch, Wrench, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  key: 'schedules' | 'shifts' | 'payroll' | 'changes' | 'settings' | 'users'
  icon: LucideIcon
}

/** Order and icons follow the Figma sidebar. Only the six modules in the client's scope are listed. */
export const PRIMARY_NAV: NavItem[] = [
  { to: '/asignar-horarios', key: 'schedules', icon: CircleCheck },
  { to: '/turnos', key: 'shifts', icon: Watch },
  { to: '/rol', key: 'payroll', icon: PanelsTopLeft },
  { to: '/novedades', key: 'changes', icon: Bell },
]

export const SECONDARY_NAV: NavItem[] = [
  { to: '/configuracion', key: 'settings', icon: Wrench },
  { to: '/usuarios', key: 'users', icon: User },
]
