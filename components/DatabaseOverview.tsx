'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  ChevronRight,
  Eye,
  Layers,
  Search,
  Table2,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import type { DatabaseOverview as DatabaseOverviewType } from '@/lib/types'
import { buildExplorerUrl, formatNumber } from '@/lib/utils'

type DatabaseOverviewProps = {
  overview: DatabaseOverviewType
  activeSchema: string
  includeSystem: boolean
}

export function DatabaseOverview({
  overview,
  activeSchema,
  includeSystem,
}: DatabaseOverviewProps) {
  const [query, setQuery] = useState('')

  const schemaRelations = useMemo(() => {
    const q = query.trim().toLowerCase()
    return overview.relations.filter(rel => {
      if (rel.schema !== activeSchema) return false
      if (!q) return true
      return rel.name.toLowerCase().includes(q)
    })
  }, [overview.relations, activeSchema, query])

  return (
    <div className="flex-1 overflow-y-auto p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
      <div className="mx-auto flex max-w-5xl flex-col">
        <section className="flex flex-col overflow-hidden rounded-[1rem] border border-border bg-surface">
          <div className="flex flex-col gap-3 border-b border-border p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div className="flex items-center gap-2">
              <h1 className="text-[15px] font-semibold text-fg">
                Schema{' '}
                <span className="font-mono text-muted">{activeSchema}</span>
              </h1>
              <Badge variant="muted" className="tabular-nums">
                {schemaRelations.length}
              </Badge>
            </div>
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-placeholder"
                strokeWidth={1.75}
              />
              <Input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search tables & views…"
                className="h-9 rounded-[0.625rem] bg-canvas pl-8 text-[16px] sm:h-8 sm:text-[12.5px]"
              />
            </div>
          </div>

          {schemaRelations.length === 0 ? (
            <div className="px-4 py-12 text-center text-[13px] text-muted">
              {query
                ? 'No tables or views match your search.'
                : `No tables or views found in schema "${activeSchema}".`}
            </div>
          ) : (
            <>
              {/* Mobile list view */}
              <ul className="divide-y divide-border sm:hidden">
                {schemaRelations.map(rel => {
                  const Icon =
                    rel.type === 'view'
                      ? Eye
                      : rel.type === 'materialized_view'
                        ? Layers
                        : Table2
                  const typeLabel =
                    rel.type === 'view'
                      ? 'View'
                      : rel.type === 'materialized_view'
                        ? 'Mat. View'
                        : 'Table'

                  return (
                    <li key={`${rel.schema}.${rel.name}`}>
                      <Link
                        href={buildExplorerUrl({
                          schema: rel.schema,
                          table: rel.name,
                          sys: includeSystem,
                        })}
                        className="flex min-h-[56px] items-center gap-3 px-3.5 py-3 transition-colors active:bg-surface-hover"
                      >
                        <Icon
                          className="size-4 shrink-0 text-muted"
                          strokeWidth={1.75}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-mono text-[13.5px] font-medium text-fg">
                              {rel.name}
                            </span>
                            {rel.type !== 'table' ? (
                              <Badge variant="outline">{typeLabel}</Badge>
                            ) : null}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted tabular-nums">
                            {rel.type !== 'view' ? (
                              <>
                                <span>
                                  {formatNumber(rel.estimatedRows)} rows
                                </span>
                                <span className="text-border-strong">·</span>
                              </>
                            ) : null}
                            <span>{rel.columnCount} cols</span>
                            {rel.totalSize !== '—' ? (
                              <>
                                <span className="text-border-strong">·</span>
                                <span>{rel.totalSize}</span>
                              </>
                            ) : null}
                          </div>
                        </div>
                        <ChevronRight
                          className="size-4 shrink-0 text-placeholder"
                          strokeWidth={1.75}
                        />
                      </Link>
                    </li>
                  )
                })}
              </ul>

              {/* Desktop table view */}
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-border bg-canvas/60 text-[11px] font-medium tracking-wide text-muted uppercase">
                      <th className="px-4 py-2.5">Name</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5 text-right">Est. Rows</th>
                      <th className="px-4 py-2.5 text-right">Columns</th>
                      <th className="px-4 py-2.5 text-right">Size</th>
                      <th className="w-10 px-4 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {schemaRelations.map(rel => {
                      const Icon =
                        rel.type === 'view'
                          ? Eye
                          : rel.type === 'materialized_view'
                            ? Layers
                            : Table2
                      const typeLabel =
                        rel.type === 'view'
                          ? 'View'
                          : rel.type === 'materialized_view'
                            ? 'Mat. View'
                            : 'Table'

                      return (
                        <tr
                          key={`${rel.schema}.${rel.name}`}
                          className="group transition-colors hover:bg-surface-hover"
                        >
                          <td className="px-4 py-3">
                            <Link
                              href={buildExplorerUrl({
                                schema: rel.schema,
                                table: rel.name,
                                sys: includeSystem,
                              })}
                              className="flex items-center gap-2 font-mono font-medium text-fg group-hover:underline"
                            >
                              <Icon
                                className="size-3.5 shrink-0 text-muted"
                                strokeWidth={1.75}
                              />
                              {rel.name}
                            </Link>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="outline">{typeLabel}</Badge>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-muted tabular-nums">
                            {rel.type === 'view'
                              ? '—'
                              : formatNumber(rel.estimatedRows)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-muted tabular-nums">
                            {rel.columnCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-muted tabular-nums">
                            {rel.totalSize}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              href={buildExplorerUrl({
                                schema: rel.schema,
                                table: rel.name,
                                sys: includeSystem,
                              })}
                              aria-label={`Open ${rel.name}`}
                              className="inline-flex text-muted transition-colors group-hover:text-fg"
                            >
                              <ArrowRight
                                className="size-4"
                                strokeWidth={1.75}
                              />
                            </Link>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
