import Link from 'next/link'
import { ChevronRight, Eye, Layers, Table2 } from 'lucide-react'
import { DataTableView } from '@/components/DataTableView'
import { StructureView } from '@/components/StructureView'
import { Badge } from '@/components/ui/badge'
import type {
  DataFilter,
  RelationStructure,
  TableDataResult,
} from '@/lib/types'
import { buildExplorerUrl, cn, formatNumber } from '@/lib/utils'

type TableExplorerProps = {
  structure: RelationStructure
  tab: 'data' | 'structure'
  data?: TableDataResult | null
  sortColumn?: string
  sortDir?: 'asc' | 'desc'
  filter?: DataFilter | null
  includeSystem: boolean
}

export function TableExplorer({
  structure,
  tab,
  data,
  sortColumn,
  sortDir,
  filter,
  includeSystem,
}: TableExplorerProps) {
  const { relation, columns } = structure
  const Icon =
    relation.type === 'view'
      ? Eye
      : relation.type === 'materialized_view'
        ? Layers
        : Table2

  const typeLabel =
    relation.type === 'view'
      ? 'View'
      : relation.type === 'materialized_view'
        ? 'Materialized View'
        : 'Table'

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 sm:p-5">
      {/* Table header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[13px]">
            <Link
              href={buildExplorerUrl({
                schema: relation.schema,
                sys: includeSystem,
              })}
              className="shrink-0 font-mono text-muted transition-colors hover:text-fg"
            >
              {relation.schema}
            </Link>
            <ChevronRight className="size-3.5 shrink-0 text-placeholder" />
            <span className="flex min-w-0 items-center gap-1.5 font-mono text-[15px] font-bold text-fg">
              <Icon className="size-4 shrink-0 text-muted" strokeWidth={1.75} />
              <span className="truncate">{relation.name}</span>
            </span>
            <Badge variant="outline" className="ml-0.5 shrink-0">
              {typeLabel}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted tabular-nums">
            <span>
              {columns.length} {columns.length === 1 ? 'column' : 'columns'}
            </span>
            {relation.type !== 'view' ? (
              <>
                <span className="text-border-strong">·</span>
                <span>~{formatNumber(relation.estimatedRows)} est. rows</span>
                <span className="text-border-strong">·</span>
                <span>{relation.totalSize}</span>
              </>
            ) : null}
          </div>
        </div>

        {/* Segmented tabs (inspired by aib-sitac) */}
        <div
          className="grid w-full grid-cols-2 gap-1 rounded-[0.75rem] bg-surface-muted p-1 sm:w-auto"
          role="tablist"
          aria-label="Table views"
        >
          <Link
            role="tab"
            aria-selected={tab === 'data'}
            href={buildExplorerUrl({
              schema: relation.schema,
              table: relation.name,
              tab: 'data',
              sys: includeSystem,
            })}
            className={cn(
              'flex h-8 items-center justify-center rounded-[0.5rem] px-3.5 text-[12.5px] font-medium transition-opacity',
              tab === 'data'
                ? 'bg-fg text-fg-inverse'
                : 'text-muted hover:text-fg'
            )}
          >
            Explore items
          </Link>
          <Link
            role="tab"
            aria-selected={tab === 'structure'}
            href={buildExplorerUrl({
              schema: relation.schema,
              table: relation.name,
              tab: 'structure',
              sys: includeSystem,
            })}
            className={cn(
              'flex h-8 items-center justify-center rounded-[0.5rem] px-3.5 text-[12.5px] font-medium transition-opacity',
              tab === 'structure'
                ? 'bg-fg text-fg-inverse'
                : 'text-muted hover:text-fg'
            )}
          >
            Structure
          </Link>
        </div>
      </div>

      {tab === 'structure' || !data ? (
        <StructureView structure={structure} includeSystem={includeSystem} />
      ) : (
        <DataTableView
          key={`${relation.schema}.${relation.name}`}
          schema={relation.schema}
          table={relation.name}
          relationType={relation.type}
          columns={columns}
          data={data}
          sortColumn={sortColumn}
          sortDir={sortDir}
          filter={filter}
          includeSystem={includeSystem}
        />
      )}
    </div>
  )
}
