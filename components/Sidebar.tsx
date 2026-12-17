'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ChevronDown,
  Eye,
  FolderTree,
  Layers,
  Search,
  Table2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { RelationSummary, SchemaSummary } from '@/lib/types'
import { buildExplorerUrl, cn, formatNumber } from '@/lib/utils'

type SidebarProps = {
  schemas: SchemaSummary[]
  relations: RelationSummary[]
  activeSchema: string
  activeTable?: string
  includeSystem: boolean
  mobileOpen: boolean
  onCloseMobile: () => void
}

export function Sidebar({
  schemas,
  relations,
  activeSchema,
  activeTable,
  includeSystem,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const router = useRouter()
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen, onCloseMobile])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return relations.filter(rel => {
      if (rel.schema !== activeSchema) return false
      if (!q) return true
      return rel.name.toLowerCase().includes(q)
    })
  }, [relations, activeSchema, search])

  const tables = useMemo(
    () => filtered.filter(r => r.type === 'table'),
    [filtered]
  )
  const views = useMemo(
    () =>
      filtered.filter(r => r.type === 'view' || r.type === 'materialized_view'),
    [filtered]
  )

  const handleSchemaChange = (nextSchema: string) => {
    router.push(
      buildExplorerUrl({
        schema: nextSchema,
        sys: includeSystem,
      })
    )
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex flex-col gap-2.5 border-b border-border p-3">
        <div className="flex items-center justify-between lg:hidden">
          <span className="text-[13px] font-semibold text-fg">Explorer</span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close sidebar"
            onClick={onCloseMobile}
          >
            <X className="size-4" />
          </Button>
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="schema-select"
            className="flex items-center gap-1.5 px-0.5 text-[11px] font-medium tracking-wide text-muted uppercase"
          >
            <FolderTree className="size-3" strokeWidth={1.75} />
            Schema
          </label>
          <div className="relative">
            <select
              id="schema-select"
              value={activeSchema}
              onChange={e => handleSchemaChange(e.target.value)}
              className="h-10 w-full appearance-none rounded-[0.75rem] border border-border bg-canvas pr-8 pl-3 font-mono text-[16px] font-medium text-fg transition-colors outline-none focus-visible:border-border-strong sm:h-9 sm:text-[13px]"
            >
              {schemas.map(schema => (
                <option key={schema.name} value={schema.name}>
                  {schema.name} ({schema.tableCount + schema.viewCount})
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted"
              strokeWidth={1.75}
            />
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <div className="px-3 pt-3 pb-1.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-placeholder"
              strokeWidth={1.75}
            />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Filter tables & views…"
              aria-label="Filter tables and views"
              className="h-9 rounded-[0.625rem] bg-canvas pr-7 pl-8 text-[16px] sm:h-8 sm:text-[12.5px]"
            />
            {search ? (
              <button
                type="button"
                aria-label="Clear filter"
                onClick={() => setSearch('')}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-muted hover:text-fg"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        <nav
          aria-label="Database objects"
          className="flex-1 overflow-y-auto px-2 py-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          {tables.length === 0 && views.length === 0 ? (
            <p className="px-2.5 py-6 text-center text-[12.5px] text-muted">
              {search
                ? 'No matching tables or views.'
                : `No tables or views in "${activeSchema}".`}
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {tables.length > 0 ? (
                <div>
                  <div className="mb-1 flex items-center justify-between px-2 text-[11px] font-medium tracking-wide text-muted uppercase">
                    <span>Tables</span>
                    <span className="tabular-nums">{tables.length}</span>
                  </div>
                  <ul className="flex flex-col gap-0.5">
                    {tables.map(rel => {
                      const isActive =
                        rel.schema === activeSchema && rel.name === activeTable
                      return (
                        <li key={`${rel.schema}.${rel.name}`}>
                          <Link
                            href={buildExplorerUrl({
                              schema: rel.schema,
                              table: rel.name,
                              sys: includeSystem,
                            })}
                            onClick={onCloseMobile}
                            className={cn(
                              'group flex min-h-10 items-center gap-2 rounded-[0.625rem] px-2.5 py-1.5 text-[13px] transition-colors sm:min-h-8',
                              isActive
                                ? 'bg-fg font-medium text-fg-inverse'
                                : 'text-fg hover:bg-surface-hover'
                            )}
                          >
                            <Table2
                              className={cn(
                                'size-3.5 shrink-0',
                                isActive ? 'text-fg-inverse' : 'text-muted'
                              )}
                              strokeWidth={1.75}
                            />
                            <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]">
                              {rel.name}
                            </span>
                            <span
                              className={cn(
                                'shrink-0 text-[11px] tabular-nums',
                                isActive
                                  ? 'text-fg-inverse/75'
                                  : 'text-placeholder group-hover:text-muted'
                              )}
                            >
                              {formatNumber(rel.estimatedRows)}
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : null}

              {views.length > 0 ? (
                <div>
                  <div className="mb-1 flex items-center justify-between px-2 text-[11px] font-medium tracking-wide text-muted uppercase">
                    <span>Views</span>
                    <span className="tabular-nums">{views.length}</span>
                  </div>
                  <ul className="flex flex-col gap-0.5">
                    {views.map(rel => {
                      const isActive =
                        rel.schema === activeSchema && rel.name === activeTable
                      const Icon =
                        rel.type === 'materialized_view' ? Layers : Eye
                      return (
                        <li key={`${rel.schema}.${rel.name}`}>
                          <Link
                            href={buildExplorerUrl({
                              schema: rel.schema,
                              table: rel.name,
                              sys: includeSystem,
                            })}
                            onClick={onCloseMobile}
                            className={cn(
                              'flex min-h-10 items-center gap-2 rounded-[0.625rem] px-2.5 py-1.5 text-[13px] transition-colors sm:min-h-8',
                              isActive
                                ? 'bg-fg font-medium text-fg-inverse'
                                : 'text-fg hover:bg-surface-hover'
                            )}
                          >
                            <Icon
                              className={cn(
                                'size-3.5 shrink-0',
                                isActive ? 'text-fg-inverse' : 'text-muted'
                              )}
                              strokeWidth={1.75}
                            />
                            <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]">
                              {rel.name}
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </nav>
      </div>
    </div>
  )

  return (
    <>
      <aside className="hidden w-68 shrink-0 border-r border-border lg:block">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px] dark:bg-black/80"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-border pt-[env(safe-area-inset-top)] shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}
    </>
  )
}
