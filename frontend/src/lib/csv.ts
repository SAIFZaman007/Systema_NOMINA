/**
 * CSV helpers used by every "Descargar" / "Cargar" action.
 * - Output is UTF-8 with BOM so Excel opens accents correctly.
 * - Cells that start with = + - @ (or tab / CR) are prefixed with ' to block formula injection.
 */
const DANGEROUS = /^[=+\-@\t\r]/

function escapeCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (DANGEROUS.test(text)) text = `'${text}`
  return /[",\n\r;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n')
}

export function downloadText(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  const blob = new Blob(['\uFEFF', content], { type })
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function downloadCsv(filename: string, header: string[], rows: unknown[][]) {
  downloadText(filename, toCsv(header, rows))
}

/** RFC 4180 parser (quotes, escaped quotes, CRLF). Accepts "," or ";" as separator. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '')
  const firstLine = source.split(/\r?\n/, 1)[0] ?? ''
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  // Strip the anti-injection quote we add on export and drop blank lines.
  return rows
    .map((r) => r.map((c) => c.trim().replace(/^'(?=[=+\-@])/, '')))
    .filter((r) => r.some((c) => c !== ''))
}

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024

/** Reads a user-selected CSV, rejecting files that are too large or not text. */
export async function readCsvFile(file: File): Promise<string[][]> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('too-large')
  if (!/\.csv$/i.test(file.name) && file.type && !file.type.includes('csv') && file.type !== 'text/plain')
    throw new Error('not-csv')
  return parseCsv(await file.text())
}
