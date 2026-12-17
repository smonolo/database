'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Columns3,
  ExternalLink,
  Eye,
  FolderPlus,
  Layers,
  Plus,
  Search,
  Table2,
  Trash2,
} from 'lucide-react'
import {
  createSchemaAction,
  createTableAction,
  dropRelationAction,
} from '@/app/actions'
import { DetailList, DetailRow, ItemDrawer } from '@/components/ItemDrawer'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type {
  DatabaseOverview as DatabaseOverviewType,
  RelationSummary,
} from '@/lib/types'
import { buildExplorerUrl, cn, formatNumber } from '@/lib/utils'

type ColDraft = {
  name: string
  dataType: string
  isPrimaryKey: boolean
  isNullable: boolean
  defaultValue: string
}

type DatabaseOverviewProps = {
  overview: DatabaseOverviewType
  activeSchema: string
  includeSystem: boolean
}

function relationTypeLabel(type: RelationSummary['type']): string {
  if (type === 'view') return 'View'
  if (type === 'materialized_view') return 'Mat. View'
  return 'Table'
}

export function DatabaseOverview({
  overview,
  activeSchema,
  includeSystem,
}: DatabaseOverviewProps) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [inspected, setInspected] = useState<RelationSummary | null>(null)
  const [createDrawer, setCreateDrawer] = useState<null | 'schema' | 'table'>(
    null
  )
  const [confirmDrop, setConfirmDrop] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // New schema form
  const [newSchemaName, setNewSchemaName] = useState('')

  // New table form
  const [tableName, setTableName] = useState('')
  const [cols, setCols] = useState<ColDraft[]>([
    {
      name: 'id',
      dataType: 'bigserial',
      isPrimaryKey: true,
      isNullable: false,
      defaultValue: '',
    },
    {
      name: 'created_at',
      dataType: 'timestamptz',
      isPrimaryKey: false,
      isNullable: false,
      defaultValue: 'now()',
    },
  ])

  const schemaRelations = useMemo(() => {
    const q = query.trim().toLowerCase()
    return overview.relations.filter(rel => {
      if (rel.schema !== activeSchema) return false
      if (!q) return true
      return rel.name.toLowerCase().includes(q)
    })
  }, [overview.relations, activeSchema, query])

  const closeAll = () => {
    setInspected(null)
    setCreateDrawer(null)
    setConfirmDrop(false)
    setError(null)
  }

  const handleCreateSchema = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await createSchemaAction(newSchemaName)
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    const created = newSchemaName.trim()
    setNewSchemaName('')
    closeAll()
    router.push(buildExplorerUrl({ section: 'data', schema: created }))
    router.refresh()
  }

  const handleCreateTable = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await createTableAction({
      schema: activeSchema,
      name: tableName,
      columns: cols.map(c => ({
        name: c.name,
        dataType: c.dataType,
        isPrimaryKey: c.isPrimaryKey,
        isNullable: c.isNullable,
        defaultValue: c.defaultValue.trim() || undefined,
      })),
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    const created = tableName.trim()
    setTableName('')
    closeAll()
    router.push(
      buildExplorerUrl({
        section: 'data',
        schema: activeSchema,
        table: created,
      })
    )
    router.refresh()
  }

  const handleDropRelation = async (rel: RelationSummary) => {
    setBusy(true)
    setError(null)
    const res = await dropRelationAction({
      schema: rel.schema,
      name: rel.name,
      type: rel.type,
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    closeAll()
    router.refresh()
  }

  return (
    <div className="flex-1 overflow-y-auto p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
      <div className="flex w-full flex-col gap-3">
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
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-56 sm:flex-none">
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
              <Button
                variant="outline"
                size="sm"
                className="h-9 sm:h-8"
                onClick={() => {
                  closeAll()
                  setCreateDrawer('schema')
                }}
              >
                <FolderPlus className="size-3.5" strokeWidth={1.75} />
                New schema
              </Button>
              <Button
                size="sm"
                className="h-9 sm:h-8"
                onClick={() => {
                  closeAll()
                  setCreateDrawer('table')
                }}
              >
                <Plus className="size-3.5" strokeWidth={2} />
                New table
              </Button>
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
                  const typeLabel = relationTypeLabel(rel.type)
                  const key = `${rel.schema}.${rel.name}`

                  return (
                    <li key={key}>
                      <button
                        type="button"
                        onClick={() => {
                          closeAll()
                          setInspected(rel)
                        }}
                        className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-surface-hover"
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
                      </button>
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
                      const typeLabel = relationTypeLabel(rel.type)
                      const key = `${rel.schema}.${rel.name}`

                      return (
                        <tr
                          key={key}
                          onClick={() => {
                            closeAll()
                            setInspected(rel)
                          }}
                          className="cursor-pointer transition-colors hover:bg-surface-hover"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2 font-mono font-medium text-fg">
                              <Icon
                                className="size-3.5 shrink-0 text-muted"
                                strokeWidth={1.75}
                              />
                              {rel.name}
                            </div>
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

      {/* Relation Inspector Drawer */}
      <ItemDrawer
        open={Boolean(inspected)}
        onClose={closeAll}
        title={
          inspected ? `${relationTypeLabel(inspected.type)} details` : 'Details'
        }
        subtitle={
          inspected ? `${inspected.schema}.${inspected.name}` : undefined
        }
        size="md"
        busy={busy}
        error={error}
        actions={
          inspected ? (
            <>
              <Link
                href={buildExplorerUrl({
                  section: 'data',
                  schema: inspected.schema,
                  table: inspected.name,
                  sys: includeSystem,
                })}
                className={cn(buttonVariants({ size: 'xs' }), 'h-8 sm:h-7')}
              >
                <ExternalLink className="size-3" strokeWidth={1.75} />
                Open data
              </Link>
              <Link
                href={buildExplorerUrl({
                  section: 'data',
                  schema: inspected.schema,
                  table: inspected.name,
                  tab: 'structure',
                  sys: includeSystem,
                })}
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'xs' }),
                  'h-8 sm:h-7'
                )}
              >
                <Columns3 className="size-3" strokeWidth={1.75} />
                Structure
              </Link>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted hover:text-danger sm:h-7 sm:w-7"
                aria-label={`Drop ${inspected.name}`}
                title={`Drop ${relationTypeLabel(inspected.type).toLowerCase()}`}
                disabled={busy}
                onClick={() => {
                  setConfirmDrop(v => !v)
                  setError(null)
                }}
              >
                <Trash2 className="size-3.5" strokeWidth={1.75} />
              </Button>
            </>
          ) : undefined
        }
        confirmBanner={
          confirmDrop && inspected
            ? {
                message: `Drop ${relationTypeLabel(inspected.type).toLowerCase()} "${inspected.schema}.${inspected.name}" permanently?`,
                confirmLabel: 'Drop',
                onCancel: () => setConfirmDrop(false),
                onConfirm: () => void handleDropRelation(inspected),
              }
            : null
        }
      >
        {inspected ? (
          <DetailList>
            <DetailRow label="Name">
              <span className="font-mono font-medium">
                {inspected.schema}.{inspected.name}
              </span>
            </DetailRow>
            <DetailRow label="Type">
              <Badge variant="outline">
                {relationTypeLabel(inspected.type)}
              </Badge>
            </DetailRow>
            <DetailRow label="Estimated rows">
              <span className="font-mono tabular-nums">
                {inspected.type === 'view'
                  ? '—'
                  : formatNumber(inspected.estimatedRows)}
              </span>
            </DetailRow>
            <DetailRow label="Columns">
              <span className="font-mono tabular-nums">
                {inspected.columnCount}
              </span>
            </DetailRow>
            <DetailRow label="Total size">
              <span className="font-mono tabular-nums">
                {inspected.totalSize}
              </span>
            </DetailRow>
          </DetailList>
        ) : null}
      </ItemDrawer>

      {/* Create Schema / Table Drawer */}
      <ItemDrawer
        open={Boolean(createDrawer)}
        onClose={closeAll}
        title={
          createDrawer === 'schema'
            ? 'New schema'
            : `New table in ${activeSchema}`
        }
        size="lg"
        busy={busy}
        error={error}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={closeAll}
            >
              Cancel
            </Button>
            <Button type="submit" form="overview-create-form" disabled={busy}>
              {busy ? 'Creating…' : 'Create'}
            </Button>
          </>
        }
      >
        <form
          id="overview-create-form"
          onSubmit={e =>
            void (createDrawer === 'schema'
              ? handleCreateSchema(e)
              : handleCreateTable(e))
          }
        >
          {createDrawer === 'schema' ? (
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-medium text-muted">
                Schema name
              </label>
              <Input
                required
                value={newSchemaName}
                onChange={e => setNewSchemaName(e.target.value)}
                placeholder="analytics"
                className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
              />
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-medium text-muted">
                  Table name
                </label>
                <Input
                  required
                  value={tableName}
                  onChange={e => setTableName(e.target.value)}
                  placeholder="orders"
                  className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-muted">
                    Columns
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() =>
                      setCols(prev => [
                        ...prev,
                        {
                          name: '',
                          dataType: 'text',
                          isPrimaryKey: false,
                          isNullable: true,
                          defaultValue: '',
                        },
                      ])
                    }
                  >
                    <Plus className="size-3" />
                    Add column
                  </Button>
                </div>

                <div className="flex flex-col gap-2.5">
                  {cols.map((col, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col gap-2 rounded-[0.75rem] border border-border bg-canvas/60 p-3"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          required
                          value={col.name}
                          onChange={e =>
                            setCols(prev =>
                              prev.map((c, i) =>
                                i === idx ? { ...c, name: e.target.value } : c
                              )
                            )
                          }
                          placeholder="column_name"
                          className="h-8 bg-surface font-mono text-[16px] sm:text-[12.5px]"
                        />
                        <Input
                          required
                          value={col.dataType}
                          onChange={e =>
                            setCols(prev =>
                              prev.map((c, i) =>
                                i === idx
                                  ? { ...c, dataType: e.target.value }
                                  : c
                              )
                            )
                          }
                          placeholder="text / int / uuid"
                          className="h-8 bg-surface font-mono text-[16px] sm:text-[12.5px]"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3 text-[12px] text-fg">
                          <label className="flex cursor-pointer items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={col.isPrimaryKey}
                              onChange={e =>
                                setCols(prev =>
                                  prev.map((c, i) =>
                                    i === idx
                                      ? {
                                          ...c,
                                          isPrimaryKey: e.target.checked,
                                          isNullable: e.target.checked
                                            ? false
                                            : c.isNullable,
                                        }
                                      : c
                                  )
                                )
                              }
                              className="size-3.5 rounded accent-fg"
                            />
                            PK
                          </label>
                          <label className="flex cursor-pointer items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={col.isNullable}
                              disabled={col.isPrimaryKey}
                              onChange={e =>
                                setCols(prev =>
                                  prev.map((c, i) =>
                                    i === idx
                                      ? { ...c, isNullable: e.target.checked }
                                      : c
                                  )
                                )
                              }
                              className="size-3.5 rounded accent-fg"
                            />
                            Nullable
                          </label>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Input
                            value={col.defaultValue}
                            onChange={e =>
                              setCols(prev =>
                                prev.map((c, i) =>
                                  i === idx
                                    ? { ...c, defaultValue: e.target.value }
                                    : c
                                )
                              )
                            }
                            placeholder="Default (optional)"
                            className="h-8 w-36 bg-surface font-mono text-[16px] sm:h-7 sm:text-[12px]"
                          />
                          {cols.length > 1 ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted hover:text-danger"
                              onClick={() =>
                                setCols(prev =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </form>
      </ItemDrawer>
    </div>
  )
}
