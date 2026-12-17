import { Bell, CircleCheck, FileText, PanelsTopLeft, User, Watch, Wrench, Zap, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  key: 'schedules' | 'shifts' | 'payroll' | 'changes' | 'settings' | 'users' | 'reports' | 'contracts'
  icon: LucideIcon
}

/** Order and icons follow the Figma sidebar. Reportes and Contratos are placeholders until their designs arrive. */
export const PRIMARY_NAV: NavItem[] = [
  { to: '/asignar-horarios', key: 'schedules', icon: CircleCheck },
  { to: '/turnos', key: 'shifts', icon: Watch },
  { to: '/rol', key: 'payroll', icon: PanelsTopLeft },
  { to: '/novedades', key: 'changes', icon: Bell },
]

export const SECONDARY_NAV: NavItem[] = [
  { to: '/configuracion', key: 'settings', icon: Wrench },
  { to: '/usuarios', key: 'users', icon: User },
  { to: '/reportes', key: 'reports', icon: Zap },
  { to: '/contratos', key: 'contracts', icon: FileText },
]
