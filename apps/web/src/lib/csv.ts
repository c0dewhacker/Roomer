// Cell values (display names, emails, department/building/floor/zone names) can
// contain arbitrary user-controlled text. If a cell starts with =, +, -, @, tab,
// or CR, Excel/Sheets/LibreOffice may interpret it as a formula when the file is
// opened — a stored CSV/formula-injection vector (CWE-1236). Prefixing with a
// leading apostrophe forces spreadsheet apps to treat the cell as literal text.
export function sanitizeCsvCell(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
}

export function toCsv(rows: string[][]): string {
  return rows.map((r) => r.map((v) => `"${sanitizeCsvCell(String(v)).replace(/"/g, '""')}"`).join(',')).join('\n')
}

export function downloadCsv(filename: string, rows: string[][]) {
  // Prefixed with a UTF-8 BOM so Excel (which otherwise assumes the system
  // codepage) renders non-ASCII cell values correctly instead of as mojibake.
  const csv = '\uFEFF' + toCsv(rows)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Splits CSV text into rows of cells. Quoted cells may hold commas, doubled
 * quotes and line breaks. Blank lines are dropped.
 */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const endRow = () => {
    row.push(cell)
    if (row.some((c) => c.trim())) rows.push(row)
    row = []
    cell = ''
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (text[i + 1] === '"') { cell += '"'; i++ }
      else quoted = false
    } else if (ch === '"' && !cell.trim()) {
      cell = ''
      quoted = true
    } else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      endRow()
    } else cell += ch
  }
  endRow()
  return rows
}

/** Parses CSV text into one record per data row, keyed by lowercased header. Cells are trimmed. */
export function parseCsv(text: string): Record<string, string>[] {
  // The byte order mark Excel writes would otherwise hide a quote in the first header.
  const [head, ...body] = parseCsvRows(text.replace(/^\uFEFF/, ''))
  if (!head) return []
  const headers = head.map((h) => h.trim().toLowerCase())
  return body.map((cells) => Object.fromEntries(headers.map((h, i) => [h, (cells[i] ?? '').trim()])))
}
