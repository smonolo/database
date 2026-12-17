'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Database,
  Eye,
  FolderTree,
  HardDrive,
  HeartPulse,
  KeyRound,
  Layers,
  ListOrdered,
  Lock,
  Puzzle,
  Search,
  Shapes,
  Shield,
  Table2,
  Terminal,
  Users,
  X,
  Zap,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type {
  ExplorerSection,
  RelationSummary,
  SchemaSummary,
} from '@/lib/types'
import { buildExplorerUrl, cn, formatNumber } from '@/lib/utils'

type SidebarProps = {
  activeSection: ExplorerSection | null
  activeSub?: string
  schemas: SchemaSummary[]
  relations: RelationSummary[]
  activeSchema: string
  activeTable?: string
  includeSystem: boolean
  mobileOpen: boolean
  onCloseMobile: () => void
}

const SECTION_ITEMS: {
  id: ExplorerSection
  label: string
  shortLabel: string
  description: string
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>
}[] = [
  {
    id: 'data',
    label: 'Data',
    shortLabel: 'Data',
    description: 'Schemas, tables & rows',
    icon: Database,
  },
  {
    id: 'sql',
    label: 'SQL Console',
    shortLabel: 'SQL',
    description: 'Run custom SQL queries',
    icon: Terminal,
  },
  {
    id: 'roles',
    label: 'Roles & Users',
    shortLabel: 'Roles',
    description: 'Logins, attributes & memberships',
    icon: Users,
  },
  {
    id: 'permissions',
    label: 'Permissions',
    shortLabel: 'Permissions',
    description: 'Table & schema grants',
    icon: Shield,
  },
  {
    id: 'functions',
    label: 'Functions & Triggers',
    shortLabel: 'Functions',
    description: 'Stored routines & triggers',
    icon: Code2,
  },
  {
    id: 'types',
    label: 'Types & Sequences',
    shortLabel: 'Types',
    description: 'Enums, domains & sequences',
    icon: Shapes,
  },
  {
    id: 'activity',
    label: 'Activity & System',
    shortLabel: 'Activity',
    description: 'Connections, storage & extensions',
    icon: Activity,
  },
]

type SubItem = {
  id: string
  label: string
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>
}

const SECTION_SUBS: Record<Exclude<ExplorerSection, 'data'>, SubItem[]> = {
  sql: [{ id: 'editor', label: 'Query editor', icon: Terminal }],
  roles: [
    { id: 'all', label: 'All roles', icon: Users },
    { id: 'login', label: 'Login users', icon: KeyRound },
    { id: 'groups', label: 'Group roles', icon: Shield },
  ],
  permissions: [
    { id: 'tables', label: 'Table grants', icon: Table2 },
    { id: 'schemas', label: 'Schema grants', icon: FolderTree },
    { id: 'rls', label: 'RLS policies', icon: Lock },
  ],
  functions: [
    { id: 'functions', label: 'Functions & Procedures', icon: Code2 },
    { id: 'triggers', label: 'Triggers', icon: Zap },
  ],
  types: [
    { id: 'types', label: 'Enums & Custom types', icon: Shapes },
    { id: 'sequences', label: 'Sequences', icon: ListOrdered },
  ],
  activity: [
    { id: 'connections', label: 'Active connections', icon: Activity },
    { id: 'storage', label: 'Storage breakdown', icon: HardDrive },
    { id: 'health', label: 'Table health', icon: HeartPulse },
    { id: 'extensions', label: 'Installed extensions', icon: Puzzle },
  ],
}

export function Sidebar({
  activeSection,
  activeSub,
  schemas,
  relations,
  activeSchema,
  activeTable,
  includeSystem,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const router = useRouter()
  const [sidebarView, setSidebarView] = useState<'root' | 'section'>(
    activeSection ? 'section' : 'root'
  )
  const [search, setSearch] = useState('')

  useEffect(() => {
    setSidebarView(activeSection ? 'section' : 'root')
  }, [activeSection, activeTable])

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

  const currentSectionMeta = activeSection
    ? (SECTION_ITEMS.find(s => s.id === activeSection) ?? SECTION_ITEMS[0])
    : null

  const handleSchemaChange = (nextSchema: string) => {
    router.push(
      buildExplorerUrl({
        section: 'data',
        schema: nextSchema,
        sys: includeSystem,
      })
    )
  }

  const renderRootSidebar = () => (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
        <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">
          Sections
        </span>
        <div className="flex items-center gap-1">
          {currentSectionMeta ? (
            <button
              type="button"
              onClick={() => setSidebarView('section')}
              className="inline-flex h-7 items-center gap-1 rounded-[0.5rem] px-2 text-[12px] font-medium text-fg transition-colors hover:bg-surface-hover"
              title={`Return to ${currentSectionMeta.label}`}
            >
              <span>{currentSectionMeta.shortLabel}</span>
              <ChevronRight
                className="size-3.5 text-muted"
                strokeWidth={1.75}
              />
            </button>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 lg:hidden"
            aria-label="Close sidebar"
            onClick={onCloseMobile}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      <nav
        aria-label="Database sections"
        className="flex-1 overflow-y-auto p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <ul className="flex flex-col gap-1">
          {SECTION_ITEMS.map(item => {
            const Icon = item.icon
            const isCurrent = item.id === activeSection
            const href =
              item.id === 'data'
                ? buildExplorerUrl({
                    section: 'data',
                    schema: activeSchema,
                    table: activeTable,
                    sys: includeSystem,
                  })
                : buildExplorerUrl({ section: item.id })

            return (
              <li key={item.id}>
                {isCurrent ? (
                  <button
                    type="button"
                    onClick={() => setSidebarView('section')}
                    className="flex min-h-[48px] w-full items-center gap-2.5 rounded-[0.75rem] bg-surface-muted px-3 py-2 text-left text-fg transition-colors hover:bg-surface-muted/80"
                  >
                    <Icon
                      className="size-5 shrink-0 text-fg"
                      strokeWidth={1.75}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold">
                        {item.label}
                      </span>
                      <span className="block truncate text-[11px] text-muted">
                        {item.description}
                      </span>
                    </span>
                    <ChevronRight
                      className="size-3.5 shrink-0 text-muted"
                      strokeWidth={1.75}
                    />
                  </button>
                ) : (
                  <Link
                    href={href}
                    onClick={() => {
                      setSidebarView('section')
                      onCloseMobile()
                    }}
                    className="flex min-h-[48px] w-full items-center gap-2.5 rounded-[0.75rem] px-3 py-2 text-left text-fg transition-colors hover:bg-surface-hover"
                  >
                    <Icon
                      className="size-5 shrink-0 text-muted"
                      strokeWidth={1.75}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">
                        {item.label}
                      </span>
                      <span className="block truncate text-[11px] text-muted">
                        {item.description}
                      </span>
                    </span>
                    <ChevronRight
                      className="size-3.5 shrink-0 text-placeholder"
                      strokeWidth={1.75}
                    />
                  </Link>
                )}
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )

  const renderSectionHeader = () => (
    <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-2.5">
      <button
        type="button"
        onClick={() => setSidebarView('root')}
        className="inline-flex h-7 items-center gap-1 rounded-[0.5rem] px-1.5 text-[12px] font-medium text-muted transition-colors hover:bg-surface-hover hover:text-fg"
      >
        <ChevronLeft className="size-3.5" strokeWidth={1.75} />
        <span>Back</span>
      </button>
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-[12px] font-semibold text-fg">
          {currentSectionMeta?.shortLabel}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 lg:hidden"
          aria-label="Close sidebar"
          onClick={onCloseMobile}
        >
          <X className="size-4" />
        </Button>
      </div>
    </div>
  )

  const renderDataSectionSidebar = () => (
    <div className="flex h-full flex-col bg-surface">
      {renderSectionHeader()}

      <div className="flex flex-col gap-1 border-b border-border p-3">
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
                              section: 'data',
                              schema: rel.schema,
                              table: rel.name,
                              sys: includeSystem,
                            })}
                            onClick={onCloseMobile}
                            className={cn(
                              'group flex min-h-10 items-center gap-2 rounded-[0.625rem] px-2.5 py-1.5 text-[13px] transition-colors sm:min-h-8',
                              isActive
                                ? 'bg-surface-muted font-medium text-fg'
                                : 'text-fg hover:bg-surface-hover'
                            )}
                          >
                            <Table2
                              className={cn(
                                'size-4 shrink-0',
                                isActive ? 'text-fg' : 'text-muted'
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
                                  ? 'text-muted'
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
                              section: 'data',
                              schema: rel.schema,
                              table: rel.name,
                              sys: includeSystem,
                            })}
                            onClick={onCloseMobile}
                            className={cn(
                              'flex min-h-10 items-center gap-2 rounded-[0.625rem] px-2.5 py-1.5 text-[13px] transition-colors sm:min-h-8',
                              isActive
                                ? 'bg-surface-muted font-medium text-fg'
                                : 'text-fg hover:bg-surface-hover'
                            )}
                          >
                            <Icon
                              className={cn(
                                'size-4 shrink-0',
                                isActive ? 'text-fg' : 'text-muted'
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

  const renderSubSectionSidebar = (
    section: Exclude<ExplorerSection, 'data'>
  ) => {
    const subs = SECTION_SUBS[section]
    const currentSub = activeSub || subs[0]?.id

    return (
      <div className="flex h-full flex-col bg-surface">
        {renderSectionHeader()}
        <nav
          aria-label={`${currentSectionMeta?.label ?? 'Section'} navigation`}
          className="flex-1 overflow-y-auto p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <ul className="flex flex-col gap-0.5">
            {subs.map(sub => {
              const Icon = sub.icon
              const isActive = currentSub === sub.id
              return (
                <li key={sub.id}>
                  <Link
                    href={buildExplorerUrl({ section, sub: sub.id })}
                    onClick={onCloseMobile}
                    className={cn(
                      'flex min-h-10 items-center gap-2.5 rounded-[0.625rem] px-2.5 py-2 text-[13px] transition-colors sm:min-h-9',
                      isActive
                        ? 'bg-surface-muted font-medium text-fg'
                        : 'text-fg hover:bg-surface-hover'
                    )}
                  >
                    <Icon
                      className={cn(
                        'size-4 shrink-0',
                        isActive ? 'text-fg' : 'text-muted'
                      )}
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{sub.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>
    )
  }

  const sidebarContent =
    sidebarView === 'root' || !activeSection
      ? renderRootSidebar()
      : activeSection === 'data'
        ? renderDataSectionSidebar()
        : renderSubSectionSidebar(activeSection)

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
