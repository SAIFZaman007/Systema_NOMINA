/** "Descargar / Cargar Plantilla": CSV with the per-employee inputs of the rol (template columns P–S, U, Z–AM). */
import { csvAmount } from '../../lib/format'
import { AMOUNT_INPUTS, CALCULATED_INPUTS, type AmountInput, type PayrollAdjustment, type PayrollRow } from './types'

/** CSV header for each amount, named after the client's Miro columns. */
export const CSV_AMOUNT_COLUMNS: Record<AmountInput, string> = {
  commissions: 'comisiones',
  food_bonus: 'bono_alimentacion',
  efficiency_bonus: 'bono_eficiencia',
  other_income: 'otros_ingresos',
  iess_unsecured_loan: 'ptmo_quirografario',
  iess_mortgage_loan: 'ptmo_hipotecario',
  sickness_subsidy: 'subsidio_enfermedad',
  company_loan: 'ptmo_empresa',
  income_tax: 'imp_renta',
  salary_advance: 'anticipo_sueldo',
  inventory_deduction: 'desc_inventario',
  cash_deduction: 'desc_caja',
  platform_deduction: 'desc_plataformas',
  fines: 'multas',
  meals_deduction: 'almuerzos',
  late_deduction: 'atrasos',
  employee_purchases: 'consumos_empleados',
  other_deductions: 'otros_egresos',
}
const RESERVE_COLUMN = 'fondos_reserva'
/** Headers of the previous two-column template, still accepted on upload. */
const LEGACY: Record<string, AmountInput> = { otros_descuentos: 'other_deductions' }

export const TEMPLATE_HEADER = ['cedula', 'nombre', RESERVE_COLUMN, ...AMOUNT_INPUTS.map((k) => CSV_AMOUNT_COLUMNS[k])]

export const templateRows = (rows: PayrollRow[]) =>
  rows.map((r) => [r.cedula, r.full_name, r.pays_reserve_fund ? 'si' : 'no', ...AMOUNT_INPUTS.map((k) => csvAmount(r[k]))])

const MAX_AMOUNT = 100_000
const YES = new Set(['si', 'sí', 'yes', '1', 'true', 'x'])
const NO = new Set(['no', '0', 'false', ''])

export interface ParsedTemplate {
  adjustments: Map<string, PayrollAdjustment>
  /** 1-based CSV line numbers that were rejected, with their first cells. */
  errors: string[]
}

/**
 * Parses an uploaded template. Columns are matched by header, so files with fewer columns (or the old
 * template) only change what they contain. Empty cells count as 0 / "no".
 * Returns null when the header has no "cedula" column or no known value column.
 */
export function parseTemplate(table: string[][]): ParsedTemplate | null {
  const [header, ...lines] = table
  const names = (header ?? []).map((h) => h.trim().toLowerCase())
  const cedulaAt = names.indexOf('cedula')
  const byHeader = new Map<string, AmountInput>([...AMOUNT_INPUTS.map((k) => [CSV_AMOUNT_COLUMNS[k], k] as const), ...Object.entries(LEGACY)])
  // Calculated amounts (atrasos) stay in the downloaded file for reference but are never read back.
  const calculated = new Set<AmountInput>(CALCULATED_INPUTS)
  const amountCols = names.flatMap((n, i) => (byHeader.has(n) && !calculated.has(byHeader.get(n)!) ? [[i, byHeader.get(n)!] as const] : []))
  const reserveAt = names.indexOf(RESERVE_COLUMN)
  if (cedulaAt < 0 || (amountCols.length === 0 && reserveAt < 0)) return null

  const adjustments = new Map<string, PayrollAdjustment>()
  const errors: string[] = []
  lines.forEach((cells, i) => {
    const cedula = (cells[cedulaAt] ?? '').trim()
    if (!cedula && cells.every((c) => !c.trim())) return
    const adj: PayrollAdjustment = {}
    let ok = !!cedula
    for (const [col, key] of amountCols) {
      const value = Number((cells[col] ?? '').trim().replace(',', '.') || '0')
      if (!Number.isFinite(value) || value < 0 || value > MAX_AMOUNT) ok = false
      else adj[key] = value
    }
    if (reserveAt >= 0) {
      const flag = (cells[reserveAt] ?? '').trim().toLowerCase()
      if (YES.has(flag)) adj.pays_reserve_fund = true
      else if (NO.has(flag)) adj.pays_reserve_fund = false
      else ok = false
    }
    if (ok) adjustments.set(cedula, adj)
    else errors.push(`${i + 2}: ${cells.slice(0, 3).join(' · ')}`)
  })
  return { adjustments, errors }
}
