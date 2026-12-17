'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  KeyRound,
  Link2,
  Plus,
  X,
} from 'lucide-react'
import { RowFormDrawer } from '@/components/RowFormDrawer'
import { RowInspector } from '@/components/RowInspector'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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

type DataTableViewProps = {
  schema: string
  table: string
  relationType: RelationType
  columns: ColumnInfo[]
  data: TableDataResult
  sortColumn?: string
  sortDir?: 'asc' | 'desc'
  filter?: DataFilter | null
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
  filter,
  includeSystem,
}: DataTableViewProps) {
  const router = useRouter()
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [mobileFilterOpen, setMobileFilterOpen] = useState(Boolean(filter))
  const isTable = relationType === 'table'

  const defaultCol = filter?.column || columns[0]?.name || ''
  const [draftCol, setDraftCol] = useState(defaultCol)
  const [draftOp, setDraftOp] = useState<FilterOperator>(
    filter?.operator || 'contains'
  )
  const [draftVal, setDraftVal] = useState(filter?.value || '')

  const needsValue = draftOp !== 'is_null' && draftOp !== 'is_not_null'
  const hasActiveFilter = Boolean(filter)

  const navigate = (overrides: {
    page?: number
    pageSize?: number
    sort?: string | undefined
    dir?: 'asc' | 'desc' | undefined
    filterCol?: string | undefined
    filterOp?: string | undefined
    filterVal?: string | undefined
  }) => {
    const nextUrl = buildExplorerUrl({
      schema,
      table,
      tab: 'data',
      page: overrides.page ?? data.page,
      pageSize: overrides.pageSize ?? data.pageSize,
      sort: 'sort' in overrides ? overrides.sort : sortColumn,
      dir: 'dir' in overrides ? overrides.dir : sortDir,
      filterCol:
        'filterCol' in overrides ? overrides.filterCol : filter?.column,
      filterOp: 'filterOp' in overrides ? overrides.filterOp : filter?.operator,
      filterVal: 'filterVal' in overrides ? overrides.filterVal : filter?.value,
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

  const handleApplyFilter = (e: FormEvent) => {
    e.preventDefault()
    if (!draftCol) return
    if (needsValue && draftVal.trim() === '') {
      navigate({
        filterCol: undefined,
        filterOp: undefined,
        filterVal: undefined,
        page: 1,
      })
      return
    }
    navigate({
      filterCol: draftCol,
      filterOp: draftOp,
      filterVal: needsValue ? draftVal.trim() : undefined,
      page: 1,
    })
  }

  const handleClearFilter = () => {
    setDraftVal('')
    setDraftOp('contains')
    navigate({
      filterCol: undefined,
      filterOp: undefined,
      filterVal: undefined,
      page: 1,
    })
  }

  const rangeStart =
    data.rows.length === 0 ? 0 : (data.page - 1) * data.pageSize + 1
  const rangeEnd =
    data.rows.length === 0 ? 0 : rangeStart + data.rows.length - 1

  const activeOpLabel =
    OPERATORS.find(op => op.value === filter?.operator)?.label ??
    filter?.operator

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Filter bar (collapsible on mobile, always open on sm+) */}
      <div className="rounded-[1rem] border border-border bg-surface">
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
            <span className="shrink-0">Filter</span>
            {hasActiveFilter && filter ? (
              <Badge
                variant="default"
                className="max-w-full truncate font-mono"
              >
                {filter.column} {activeOpLabel}
                {filter.value ? ` "${filter.value}"` : ''}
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
          {hasActiveFilter ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={handleClearFilter}
            >
              <X className="size-3.5" strokeWidth={1.75} />
              Clear
            </Button>
          ) : null}
          {isTable ? (
            <Button type="button" size="xs" onClick={() => setCreateOpen(true)}>
              <Plus className="size-3.5" strokeWidth={2} />
              New
            </Button>
          ) : null}
        </div>

        <form
          onSubmit={handleApplyFilter}
          className={cn(
            'flex-col gap-2 p-2.5 sm:flex sm:flex-row sm:flex-wrap sm:items-center',
            mobileFilterOpen
              ? 'flex border-t border-border sm:border-t-0'
              : 'hidden sm:flex'
          )}
        >
          <div className="hidden items-center gap-1.5 px-1 text-[12px] font-medium text-muted sm:flex">
            <Filter className="size-3.5" strokeWidth={1.75} />
            <span>Filter</span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:contents">
            <select
              aria-label="Filter column"
              value={draftCol}
              onChange={e => setDraftCol(e.target.value)}
              className="h-9 w-full rounded-[0.625rem] border border-border bg-canvas px-2.5 font-mono text-[16px] text-fg outline-none focus-visible:border-border-strong sm:h-8 sm:w-auto sm:max-w-[180px] sm:text-[12.5px]"
            >
              {columns.map(col => (
                <option key={col.name} value={col.name}>
                  {col.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter operator"
              value={draftOp}
              onChange={e => setDraftOp(e.target.value as FilterOperator)}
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
              value={draftVal}
              onChange={e => setDraftVal(e.target.value)}
              placeholder="Value…"
              aria-label="Filter value"
              className="h-9 w-full rounded-[0.625rem] bg-canvas font-mono text-[16px] sm:h-8 sm:max-w-xs sm:min-w-[140px] sm:flex-1 sm:text-[12.5px]"
            />
          ) : null}

          <div className="flex items-center gap-1.5 sm:ml-auto">
            <Button
              type="submit"
              size="sm"
              className="h-9 flex-1 sm:h-8 sm:flex-none"
            >
              Apply
            </Button>
            {hasActiveFilter ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="hidden sm:inline-flex"
                onClick={handleClearFilter}
              >
                <X className="size-3.5" strokeWidth={1.75} />
                Clear
              </Button>
            ) : null}
            {isTable ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="hidden sm:inline-flex"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="size-3.5" strokeWidth={2} />
                New item
              </Button>
            ) : null}
          </div>
        </form>
      </div>

      {data.filterError ? (
        <div className="flex items-start gap-2 rounded-[0.75rem] border border-danger/25 bg-danger-bg px-3.5 py-2.5 text-[12.5px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="font-mono break-words">{data.filterError}</span>
        </div>
      ) : null}

      {/* Data table card */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1rem] border border-border bg-surface">
        <div className="min-h-0 flex-1 overflow-auto overscroll-x-contain">
          {columns.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-[13px] text-muted">
              This relation has no columns.
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-surface shadow-[0_1px_0_0_var(--border)]">
                <tr>
                  <th className="w-10 border-r border-border bg-canvas/70 px-2.5 py-2 text-right font-mono text-[11px] font-medium text-placeholder sm:px-3">
                    #
                  </th>
                  {columns.map(col => {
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
                      colSpan={columns.length + 1}
                      className="px-4 py-16 text-center text-[13px] text-muted"
                    >
                      {hasActiveFilter
                        ? 'No rows match the current filter.'
                        : 'This table has no rows.'}
                    </td>
                  </tr>
                ) : (
                  data.rows.map((row, rowIdx) => {
                    const globalIdx =
                      (data.page - 1) * data.pageSize + rowIdx + 1
                    const isSelected = selectedRowIndex === rowIdx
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
                        <td className="border-r border-border px-2.5 py-2.5 text-right font-mono text-[11px] text-placeholder tabular-nums sm:px-3 sm:py-2">
                          {globalIdx}
                        </td>
                        {columns.map(col => (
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
