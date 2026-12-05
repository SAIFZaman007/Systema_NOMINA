/**
 * Ecuadorian cédula check (10 digits, province 01–24 or 30, third digit < 6, modulo-10 check digit).
 * Used for client-side validation; the backend must validate again.
 */
export function isValidCedula(value: string): boolean {
  if (!/^\d{10}$/.test(value)) return false
  const province = Number(value.slice(0, 2))
  if (!((province >= 1 && province <= 24) || province === 30)) return false
  if (Number(value[2]) >= 6) return false
  let sum = 0
  for (let i = 0; i < 9; i++) {
    let n = Number(value[i]) * (i % 2 === 0 ? 2 : 1)
    if (n > 9) n -= 9
    sum += n
  }
  return (10 - (sum % 10)) % 10 === Number(value[9])
}

/** Builds a valid cédula from 9 digits (used only to seed demo data). */
export function withCheckDigit(nine: string): string {
  for (let d = 0; d <= 9; d++) if (isValidCedula(nine + d)) return nine + d
  return nine + '0'
}
