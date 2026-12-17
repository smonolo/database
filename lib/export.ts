function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  const raw = typeof value === 'object' ? JSON.stringify(value) : String(value)
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`
  }
  return raw
}

export function toCsv(
  columns: string[],
  rows: Record<string, unknown>[]
): string {
  const header = columns.map(escapeCsvCell).join(',')
  const body = rows.map(row =>
    columns.map(col => escapeCsvCell(row[col])).join(',')
  )
  return [header, ...body].join('\n')
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
