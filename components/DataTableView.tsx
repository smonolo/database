'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Filter,
  KeyRound,
  Link2,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { deleteRowsAction } from '@/app/actions'
import { RowFormDrawer } from '@/components/RowFormDrawer'
import { RowInspector } from '@/components/RowInspector'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { downloadTextFile, toCsv } from '@/lib/export'
import type {
  ColumnInfo,
  DataFilter,
  FilterOperator,
  RelationType,
  TableDataResult,
} from '@/lib/types'
import { buildExplorerUrl, cn, formatNumber } from '@/lib/utils'

const OPERATORS: { value: FilterOperator; label: string }[] = [
  { value: 'contains', label: 'contains' },
  { value: 'equals', label: 'equals' },
  { value: 'not_equals', label: 'not equals' },
  { value: 'starts_with', label: 'starts with' },
  { value: 'gt', label: '>' },
  { value: 'lt', label: '<' },
  { value: 'is_null', label: 'is null' },
  { value: 'is_not_null', label: 'is not null' },
]

const PAGE_SIZES = [25, 50, 100]
const MAX_FILTERS = 5

type DataTableViewProps = {
  schema: string
  table: string
  relationType: RelationType
  columns: ColumnInfo[]
  data: TableDataResult
  sortColumn?: string
  sortDir?: 'asc' | 'desc'
  filters?: DataFilter[]
  includeSystem: boolean
}

function renderCell(value: unknown) {
  if (value === null || value === undefined) {
    return (
      <span className="inline-flex rounded bg-surface-muted/80 px-1.5 py-0.5 font-mono text-[11px] text-muted italic">
        NULL
      </span>
    )
  }

  if (typeof value === 'boolean') {
    return (
      <Badge variant={value ? 'default' : 'muted'} className="font-mono">
        {String(value)}
      </Badge>
    )
  }

  if (typeof value === 'object') {
    const text = JSON.stringify(value)
    return (
      <span className="block max-w-[180px] truncate font-mono text-[12px] text-muted sm:max-w-[280px]">
        {text}
      </span>
    )
  }

  const str = String(value)
  return (
    <span className="block max-w-[180px] truncate font-mono text-[12.5px] text-fg sm:max-w-[280px]">
      {str}
    </span>
  )
}

export function DataTableView({
  schema,
  table,
  relationType,
  columns,
  data,
  sortColumn,
  sortDir,
  filters = [],
  includeSystem,
}: DataTableViewProps) {
  const router = useRouter()
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [mobileFilterOpen, setMobileFilterOpen] = useState(filters.length > 0)

  // Multi-column filter drafts
  const defaultCol = columns[0]?.name || ''
  const [draftFilters, setDraftFilters] = useState<DataFilter[]>(() =>
    filters.length > 0
      ? filters
      : [{ column: defaultCol, operator: 'contains', value: '' }]
  )

  // Column visibility
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(() => new Set())
  const [colsMenuOpen, setColsMenuOpen] = useState(false)
  const [exportMenuOpen, setExportMenuOpen] = useState(false)

  // Bulk delete selection
  const pkColumns = useMemo(
    () => columns.filter(c => c.isPrimaryKey),
    [columns]
  )
  const isTable = relationType === 'table'
  const canBulkDelete = isTable && pkColumns.length > 0
  const [checkedIndices, setCheckedIndices] = useState<Set<number>>(
    () => new Set()
  )
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const [bulkError, setBulkError] = useState<string | null>(null)

  const visibleColumns = useMemo(
    () => columns.filter(c => !hiddenCols.has(c.name)),
    [columns, hiddenCols]
  )

  const hasActiveFilters = filters.length > 0

  const navigate = (overrides: {
    page?: number
    pageSize?: number
    sort?: string | undefined
    dir?: 'asc' | 'desc' | undefined
    filters?: DataFilter[]
  }) => {
    setCheckedIndices(new Set())
    setConfirmBulkDelete(false)
    setBulkError(null)
    const nextUrl = buildExplorerUrl({
      section: 'data',
      schema,
      table,
      tab: 'data',
      page: overrides.page ?? data.page,
      pageSize: overrides.pageSize ?? data.pageSize,
      sort: 'sort' in overrides ? overrides.sort : sortColumn,
      dir: 'dir' in overrides ? overrides.dir : sortDir,
      filters: 'filters' in overrides ? overrides.filters : filters,
      sys: includeSystem,
    })
    router.push(nextUrl)
  }

  const handleSort = (columnName: string) => {
    if (sortColumn !== columnName) {
      navigate({ sort: columnName, dir: 'asc', page: 1 })
    } else if (sortDir !== 'desc') {
      navigate({ sort: columnName, dir: 'desc', page: 1 })
    } else {
      navigate({ sort: undefined, dir: undefined, page: 1 })
    }
  }

  const handleApplyFilters = (e: FormEvent) => {
    e.preventDefault()
    const active = draftFilters.filter(f => {
      if (!f.column) return false
      if (f.operator === 'is_null' || f.operator === 'is_not_null') return true
      return (f.value ?? '').trim() !== ''
    })
    navigate({
      filters: active.map(f => ({
        column: f.column,
        operator: f.operator,
        value:
          f.operator === 'is_null' || f.operator === 'is_not_null'
            ? undefined
            : (f.value ?? '').trim(),
      })),
      page: 1,
    })
  }

  const handleClearFilters = () => {
    setDraftFilters([{ column: defaultCol, operator: 'contains', value: '' }])
    navigate({ filters: [], page: 1 })
  }

  const updateDraftFilter = (idx: number, patch: Partial<DataFilter>) => {
    setDraftFilters(prev =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    )
  }

  const addDraftFilter = () => {
    if (draftFilters.length >= MAX_FILTERS) return
    setDraftFilters(prev => [
      ...prev,
      { column: defaultCol, operator: 'contains', value: '' },
    ])
  }

  const removeDraftFilter = (idx: number) => {
    if (draftFilters.length <= 1) {
      handleClearFilters()
      return
    }
    setDraftFilters(prev => prev.filter((_, i) => i !== idx))
  }

  const toggleColumn = (colName: string) => {
    setHiddenCols(prev => {
      const next = new Set(prev)
      if (next.has(colName)) {
        next.delete(colName)
      } else if (columns.length - next.size > 1) {
        next.add(colName)
      }
      return next
    })
  }

  const handleExport = (format: 'csv' | 'json') => {
    setExportMenuOpen(false)
    const colNames = visibleColumns.map(c => c.name)
    const exportRows = data.rows.map(row => {
      const out: Record<string, unknown> = {}
      for (const name of colNames) out[name] = row[name]
      return out
    })
    const baseName = `${schema}_${table}_page${data.page}`
    if (format === 'csv') {
      downloadTextFile(
        `${baseName}.csv`,
        toCsv(colNames, exportRows),
        'text/csv;charset=utf-8'
      )
    } else {
      downloadTextFile(
        `${baseName}.json`,
        JSON.stringify(exportRows, null, 2),
        'application/json;charset=utf-8'
      )
    }
  }

  const allChecked =
    data.rows.length > 0 && checkedIndices.size === data.rows.length

  const toggleAllRows = () => {
    if (allChecked) {
      setCheckedIndices(new Set())
      setConfirmBulkDelete(false)
    } else {
      setCheckedIndices(new Set(data.rows.map((_, i) => i)))
    }
  }

  const toggleRow = (idx: number) => {
    setCheckedIndices(prev => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else next.add(idx)
      if (next.size === 0) setConfirmBulkDelete(false)
      return next
    })
  }

  const handleBulkDelete = async () => {
    if (checkedIndices.size === 0) return
    setBulkDeleting(true)
    setBulkError(null)

    const primaryKeys: Record<string, unknown>[] = []
    for (const idx of checkedIndices) {
      const row = data.rows[idx]
      if (!row) continue
      const pk: Record<string, unknown> = {}
      for (const col of pkColumns) {
        pk[col.name] = row[col.name]
      }
      primaryKeys.push(pk)
    }

    const res = await deleteRowsAction({ schema, table, primaryKeys })
    setBulkDeleting(false)

    if (!res.ok) {
      setBulkError(res.error)
      return
    }

    setCheckedIndices(new Set())
    setConfirmBulkDelete(false)
    router.refresh()
  }

  const rangeStart =
    data.rows.length === 0 ? 0 : (data.page - 1) * data.pageSize + 1
  const rangeEnd =
    data.rows.length === 0 ? 0 : rangeStart + data.rows.length - 1

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Filter & toolbar card */}
      <div className="rounded-[1rem] border border-border bg-surface">
        {/* Mobile header bar */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 sm:hidden">
          <button
            type="button"
            onClick={() => setMobileFilterOpen(v => !v)}
            aria-expanded={mobileFilterOpen}
            className="flex min-h-8 min-w-0 flex-1 items-center gap-2 text-left text-[13px] font-medium text-fg"
          >
            <Filter
              className="size-3.5 shrink-0 text-muted"
              strokeWidth={1.75}
            />
            <span className="shrink-0">Filters</span>
            {hasActiveFilters ? (
              <Badge variant="default" className="tabular-nums">
                {filters.length}
              </Badge>
            ) : null}
            <ChevronDown
              className={cn(
                'ml-auto size-4 shrink-0 text-muted transition-transform',
                mobileFilterOpen && 'rotate-180'
              )}
              strokeWidth={1.75}
            />
          </button>
          {isTable ? (
            <Button type="button" size="xs" onClick={() => setCreateOpen(true)}>
              <Plus className="size-3.5" strokeWidth={2} />
              New
            </Button>
          ) : null}
        </div>

        <form
          onSubmit={handleApplyFilters}
          className={cn(
            'flex-col gap-2 p-2.5 sm:flex',
            mobileFilterOpen
              ? 'flex border-t border-border sm:border-t-0'
              : 'hidden sm:flex'
          )}
        >
          <div className="flex flex-col gap-2">
            {draftFilters.map((f, idx) => {
              const needsValue =
                f.operator !== 'is_null' && f.operator !== 'is_not_null'
              return (
                <div
                  key={idx}
                  className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"
                >
                  <div className="hidden w-14 shrink-0 items-center gap-1.5 px-1 text-[12px] font-medium text-muted sm:flex">
                    {idx === 0 ? (
                      <>
                        <Filter className="size-3.5" strokeWidth={1.75} />
                        <span>Where</span>
                      </>
                    ) : (
                      <span className="pl-5 text-[11px] uppercase">AND</span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:contents">
                    <select
                      aria-label={`Filter ${idx + 1} column`}
                      value={f.column}
                      onChange={e =>
                        updateDraftFilter(idx, { column: e.target.value })
                      }
                      className="h-9 w-full rounded-[0.625rem] border border-border bg-canvas px-2.5 font-mono text-[16px] text-fg outline-none focus-visible:border-border-strong sm:h-8 sm:w-auto sm:max-w-[180px] sm:text-[12.5px]"
                    >
                      {columns.map(col => (
                        <option key={col.name} value={col.name}>
                          {col.name}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={`Filter ${idx + 1} operator`}
                      value={f.operator}
                      onChange={e =>
                        updateDraftFilter(idx, {
                          operator: e.target.value as FilterOperator,
                        })
                      }
                      className="h-9 w-full rounded-[0.625rem] border border-border bg-canvas px-2.5 text-[16px] text-fg outline-none focus-visible:border-border-strong sm:h-8 sm:w-auto sm:text-[12.5px]"
                    >
                      {OPERATORS.map(op => (
                        <option key={op.value} value={op.value}>
                          {op.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {needsValue ? (
                    <Input
                      value={f.value ?? ''}
                      onChange={e =>
                        updateDraftFilter(idx, { value: e.target.value })
                      }
                      placeholder="Value…"
                      aria-label={`Filter ${idx + 1} value`}
                      className="h-9 w-full rounded-[0.625rem] bg-canvas font-mono text-[16px] sm:h-8 sm:max-w-xs sm:min-w-[140px] sm:flex-1 sm:text-[12.5px]"
                    />
                  ) : null}

                  {draftFilters.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 self-end sm:self-auto"
                      aria-label="Remove filter"
                      onClick={() => removeDraftFilter(idx)}
                    >
                      <X className="size-3.5" strokeWidth={1.75} />
                    </Button>
                  ) : null}
                </div>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button type="submit" size="sm" className="h-9 sm:h-8">
                Apply
              </Button>
              {draftFilters.length < MAX_FILTERS ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 sm:h-8"
                  onClick={addDraftFilter}
                >
                  <Plus className="size-3.5" strokeWidth={1.75} />
                  Add filter
                </Button>
              ) : null}
              {hasActiveFilters ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9 sm:h-8"
                  onClick={handleClearFilters}
                >
                  <X className="size-3.5" strokeWidth={1.75} />
                  Clear
                </Button>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5">
              {/* Column visibility dropdown */}
              <div className="relative">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 sm:h-8"
                  onClick={() => {
                    setColsMenuOpen(v => !v)
                    setExportMenuOpen(false)
                  }}
                >
                  <Columns3 className="size-3.5" strokeWidth={1.75} />
                  <span>Columns</span>
                  {hiddenCols.size > 0 ? (
                    <Badge variant="muted" className="tabular-nums">
                      {visibleColumns.length}/{columns.length}
                    </Badge>
                  ) : null}
                </Button>
                {colsMenuOpen ? (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setColsMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 z-30 mt-1.5 w-56 rounded-[0.75rem] border border-border bg-surface p-2 shadow-lg">
                      <div className="mb-1.5 flex items-center justify-between px-2 py-1 text-[11px] font-medium text-muted">
                        <span>Visible columns</span>
                        {hiddenCols.size > 0 ? (
                          <button
                            type="button"
                            onClick={() => setHiddenCols(new Set())}
                            className="text-fg underline underline-offset-2"
                          >
                            Show all
                          </button>
                        ) : null}
                      </div>
                      <div className="max-h-60 overflow-y-auto">
                        {columns.map(col => {
                          const visible = !hiddenCols.has(col.name)
                          return (
                            <label
                              key={col.name}
                              className="flex cursor-pointer items-center gap-2 rounded-[0.5rem] px-2 py-1.5 font-mono text-[12px] text-fg hover:bg-surface-hover"
                            >
                              <input
                                type="checkbox"
                                checked={visible}
                                onChange={() => toggleColumn(col.name)}
                                className="size-3.5 rounded accent-fg"
                              />
                              <span className="truncate">{col.name}</span>
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  </>
                ) : null}
              </div>

              {/* Export dropdown */}
              <div className="relative">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 sm:h-8"
                  disabled={data.rows.length === 0}
                  onClick={() => {
                    setExportMenuOpen(v => !v)
                    setColsMenuOpen(false)
                  }}
                >
                  <Download className="size-3.5" strokeWidth={1.75} />
                  <span>Export</span>
                </Button>
                {exportMenuOpen ? (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setExportMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 z-30 mt-1.5 w-36 rounded-[0.75rem] border border-border bg-surface p-1 shadow-lg">
                      <button
                        type="button"
                        onClick={() => handleExport('csv')}
                        className="flex w-full items-center gap-2 rounded-[0.5rem] px-2.5 py-2 text-left text-[12.5px] text-fg hover:bg-surface-hover"
                      >
                        Export CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExport('json')}
                        className="flex w-full items-center gap-2 rounded-[0.5rem] px-2.5 py-2 text-left text-[12.5px] text-fg hover:bg-surface-hover"
                      >
                        Export JSON
                      </button>
                    </div>
                  </>
                ) : null}
              </div>

              {isTable ? (
                <Button
                  type="button"
                  size="sm"
                  className="hidden sm:inline-flex"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-3.5" strokeWidth={2} />
                  New item
                </Button>
              ) : null}
            </div>
          </div>
        </form>
      </div>

      {/* Bulk delete bar */}
      {canBulkDelete && checkedIndices.size > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[0.875rem] border border-border bg-surface px-3.5 py-2.5 text-[12.5px]">
          <span className="font-medium text-fg tabular-nums">
            {checkedIndices.size} {checkedIndices.size === 1 ? 'row' : 'rows'}{' '}
            selected
          </span>
          <div className="flex items-center gap-1.5">
            {confirmBulkDelete ? (
              <>
                <span className="text-[12px] text-danger">
                  Delete permanently?
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="h-8 sm:h-7"
                  disabled={bulkDeleting}
                  onClick={() => setConfirmBulkDelete(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="xs"
                  className="h-8 sm:h-7"
                  disabled={bulkDeleting}
                  onClick={() => void handleBulkDelete()}
                >
                  {bulkDeleting ? 'Deleting…' : 'Confirm delete'}
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="h-8 sm:h-7"
                  onClick={() => setCheckedIndices(new Set())}
                >
                  Clear
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="xs"
                  className="h-8 sm:h-7"
                  onClick={() => setConfirmBulkDelete(true)}
                >
                  <Trash2 className="size-3.5" strokeWidth={1.75} />
                  Delete selected
                </Button>
              </>
            )}
          </div>
        </div>
      ) : null}

      {bulkError ? (
        <div className="flex items-start gap-2 rounded-[0.75rem] border border-danger/25 bg-danger-bg px-3.5 py-2.5 text-[12.5px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="font-mono break-words">{bulkError}</span>
        </div>
      ) : null}

      {data.filterError ? (
        <div className="flex items-start gap-2 rounded-[0.75rem] border border-danger/25 bg-danger-bg px-3.5 py-2.5 text-[12.5px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="font-mono break-words">{data.filterError}</span>
        </div>
      ) : null}

      {/* Data table card */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1rem] border border-border bg-surface">
        <div className="min-h-0 flex-1 overflow-auto overscroll-x-contain">
          {visibleColumns.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-[13px] text-muted">
              This relation has no visible columns.
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-surface shadow-[0_1px_0_0_var(--border)]">
                <tr>
                  {canBulkDelete ? (
                    <th className="w-9 border-r border-border bg-canvas/70 px-2.5 py-2 text-center">
                      <input
                        type="checkbox"
                        aria-label="Select all rows on page"
                        checked={allChecked}
                        onChange={toggleAllRows}
                        className="size-3.5 rounded accent-fg"
                      />
                    </th>
                  ) : null}
                  <th className="w-10 border-r border-border bg-canvas/70 px-2.5 py-2 text-right font-mono text-[11px] font-medium text-placeholder sm:px-3">
                    #
                  </th>
                  {visibleColumns.map(col => {
                    const isSorted = sortColumn === col.name
                    return (
                      <th
                        key={col.name}
                        className="border-r border-border bg-canvas/70 p-0 last:border-r-0"
                      >
                        <button
                          type="button"
                          onClick={() => handleSort(col.name)}
                          className="group flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-surface-hover sm:py-2"
                        >
                          <span className="flex min-w-0 flex-col">
                            <span className="flex items-center gap-1.5 font-mono text-[12px] font-semibold text-fg">
                              {col.isPrimaryKey ? (
                                <KeyRound
                                  className="size-3 shrink-0 text-fg"
                                  strokeWidth={2}
                                  aria-label="Primary key"
                                />
                              ) : null}
                              {col.foreignKey ? (
                                <Link2
                                  className="size-3 shrink-0 text-muted"
                                  strokeWidth={1.75}
                                  aria-label="Foreign key"
                                />
                              ) : null}
                              <span className="truncate">{col.name}</span>
                            </span>
                            <span className="truncate font-mono text-[10.5px] font-normal text-muted">
                              {col.udtName}
                            </span>
                          </span>
                          <span
                            className={cn(
                              'shrink-0 text-muted',
                              isSorted
                                ? 'text-fg'
                                : 'opacity-40 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-60'
                            )}
                          >
                            {isSorted && sortDir === 'desc' ? (
                              <ArrowDown className="size-3.5" strokeWidth={2} />
                            ) : isSorted ? (
                              <ArrowUp className="size-3.5" strokeWidth={2} />
                            ) : (
                              <ArrowUpDown
                                className="size-3"
                                strokeWidth={1.75}
                              />
                            )}
                          </span>
                        </button>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={visibleColumns.length + (canBulkDelete ? 2 : 1)}
                      className="px-4 py-16 text-center text-[13px] text-muted"
                    >
                      {hasActiveFilters
                        ? 'No rows match the current filters.'
                        : 'This table has no rows.'}
                    </td>
                  </tr>
                ) : (
                  data.rows.map((row, rowIdx) => {
                    const globalIdx =
                      (data.page - 1) * data.pageSize + rowIdx + 1
                    const isSelected =
                      selectedRowIndex === rowIdx || checkedIndices.has(rowIdx)
                    return (
                      <tr
                        key={rowIdx}
                        onClick={() => setSelectedRowIndex(rowIdx)}
                        className={cn(
                          'cursor-pointer transition-colors',
                          isSelected
                            ? 'bg-surface-muted'
                            : 'hover:bg-surface-hover active:bg-surface-hover'
                        )}
                      >
                        {canBulkDelete ? (
                          <td
                            className="border-r border-border px-2.5 py-2.5 text-center sm:py-2"
                            onClick={e => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Select row ${globalIdx}`}
                              checked={checkedIndices.has(rowIdx)}
                              onChange={() => toggleRow(rowIdx)}
                              className="size-3.5 rounded accent-fg"
                            />
                          </td>
                        ) : null}
                        <td className="border-r border-border px-2.5 py-2.5 text-right font-mono text-[11px] text-placeholder tabular-nums sm:px-3 sm:py-2">
                          {globalIdx}
                        </td>
                        {visibleColumns.map(col => (
                          <td
                            key={col.name}
                            className="border-r border-border px-3 py-2.5 align-middle last:border-r-0 sm:py-2"
                          >
                            {renderCell(row[col.name])}
                          </td>
                        ))}
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination footer */}
        <div className="flex flex-col gap-2 border-t border-border bg-surface px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] text-[12px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-3.5">
          <div className="flex items-center justify-between gap-2 tabular-nums sm:justify-start">
            <span>
              {data.rows.length === 0
                ? '0 rows'
                : `Showing ${formatNumber(rangeStart)}–${formatNumber(rangeEnd)} of ${data.isEstimatedCount ? '~' : ''}${formatNumber(data.totalRows)}`}
            </span>
            <span className="hidden text-border-strong sm:inline">·</span>
            <span className="font-mono text-[11.5px] text-placeholder">
              {data.durationMs} ms
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <label className="flex items-center gap-1.5">
              <span className="hidden sm:inline">Rows</span>
              <select
                aria-label="Rows per page"
                value={data.pageSize}
                onChange={e =>
                  navigate({ pageSize: Number(e.target.value), page: 1 })
                }
                className="h-8 rounded-[0.5rem] border border-border bg-canvas px-2 font-mono text-[12px] text-fg outline-none focus-visible:border-border-strong sm:h-7 sm:px-1.5"
              >
                {PAGE_SIZES.map(size => (
                  <option key={size} value={size}>
                    {size} / page
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="xs"
                className="h-8 px-2.5 sm:h-7 sm:px-2"
                disabled={data.page <= 1}
                onClick={() => navigate({ page: Math.max(1, data.page - 1) })}
              >
                <ChevronLeft className="size-3.5" strokeWidth={1.75} />
                Prev
              </Button>
              <span className="px-1.5 text-[12px] tabular-nums sm:px-2">
                {formatNumber(data.page)} / {formatNumber(data.totalPages)}
              </span>
              <Button
                variant="outline"
                size="xs"
                className="h-8 px-2.5 sm:h-7 sm:px-2"
                disabled={data.page >= data.totalPages}
                onClick={() =>
                  navigate({
                    page: Math.min(data.totalPages, data.page + 1),
                  })
                }
              >
                Next
                <ChevronRight className="size-3.5" strokeWidth={1.75} />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <RowInspector
        rows={data.rows}
        selectedIndex={selectedRowIndex}
        columns={columns}
        schema={schema}
        table={table}
        relationType={relationType}
        onClose={() => setSelectedRowIndex(null)}
        onSelectIndex={setSelectedRowIndex}
      />

      {isTable ? (
        <RowFormDrawer
          open={createOpen}
          schema={schema}
          table={table}
          columns={columns}
          onClose={() => setCreateOpen(false)}
        />
      ) : null}
    </div>
  )
}
