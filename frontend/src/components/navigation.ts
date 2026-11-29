import {
  BatteryCharging,
  Bell,
  CircleCheck,
  DollarSign,
  FileText,
  PanelsTopLeft,
  User,
  Watch,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  key: 'schedules' | 'shifts' | 'payroll' | 'changes' | 'settings' | 'users' | 'bonuses' | 'reports' | 'contracts' | 'vacations'
  icon: LucideIcon
}

/** Order and icons follow the Figma sidebar. Only "Turnos" is delivered in Milestone 1. */
export const PRIMARY_NAV: NavItem[] = [
  { to: '/asignar-horarios', key: 'schedules', icon: CircleCheck },
  { to: '/turnos', key: 'shifts', icon: Watch },
  { to: '/rol', key: 'payroll', icon: PanelsTopLeft },
  { to: '/novedades', key: 'changes', icon: Bell },
]

export const SECONDARY_NAV: NavItem[] = [
  { to: '/configuracion', key: 'settings', icon: Wrench },
  { to: '/usuarios', key: 'users', icon: User },
  { to: '/bonificaciones', key: 'bonuses', icon: DollarSign },
  { to: '/reportes', key: 'reports', icon: Zap },
  { to: '/contratos', key: 'contracts', icon: FileText },
  { to: '/vacaciones', key: 'vacations', icon: BatteryCharging },
]
