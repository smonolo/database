import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { DataFilter, ExplorerSection } from './types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value)
}

export type ExplorerQueryParams = {
  section?: ExplorerSection
  sub?: string
  schema?: string
  table?: string
  tab?: 'data' | 'structure'
  page?: number
  pageSize?: number
  sort?: string
  dir?: 'asc' | 'desc'
  filterCol?: string
  filterOp?: string
  filterVal?: string
  filters?: DataFilter[]
  sys?: boolean
}

export function buildExplorerUrl(params: ExplorerQueryParams): string {
  const sp = new URLSearchParams()
  const basePath = params.section
    ? `/${params.section}`
    : params.schema || params.table
      ? '/data'
      : '/'

  if (params.sub) sp.set('sub', params.sub)
  if (params.schema) sp.set('schema', params.schema)
  if (params.table) sp.set('table', params.table)
  if (params.tab && params.tab !== 'data') sp.set('tab', params.tab)
  if (params.page && params.page > 1) sp.set('page', String(params.page))
  if (params.pageSize && params.pageSize !== 50) {
    sp.set('pageSize', String(params.pageSize))
  }
  if (params.sort) {
    sp.set('sort', params.sort)
    if (params.dir === 'desc') sp.set('dir', 'desc')
  }
  if (params.filters && params.filters.length > 0) {
    const cleaned = params.filters.map(f => ({
      column: f.column,
      operator: f.operator,
      ...(f.value !== undefined &&
      f.value !== '' &&
      f.operator !== 'is_null' &&
      f.operator !== 'is_not_null'
        ? { value: f.value }
        : {}),
    }))
    sp.set('filters', JSON.stringify(cleaned))
  } else if (params.filterCol && params.filterOp) {
    sp.set('filterCol', params.filterCol)
    sp.set('filterOp', params.filterOp)
    if (
      params.filterVal !== undefined &&
      params.filterVal !== '' &&
      params.filterOp !== 'is_null' &&
      params.filterOp !== 'is_not_null'
    ) {
      sp.set('filterVal', params.filterVal)
    }
  }
  if (params.sys) sp.set('sys', '1')

  const qs = sp.toString()
  return qs ? `${basePath}?${qs}` : basePath
}
