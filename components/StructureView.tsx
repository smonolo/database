'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  Plus,
  Trash2,
} from 'lucide-react'
import { addTableColumnAction, dropTableColumnAction } from '@/app/actions'
import { DetailList, DetailRow, ItemDrawer } from '@/components/ItemDrawer'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type {
  ColumnInfo,
  ConstraintInfo,
  IndexInfo,
  RelationStructure,
  RlsPolicyInfo,
} from '@/lib/types'
import { buildExplorerUrl, cn } from '@/lib/utils'

type StructureViewProps = {
  structure: RelationStructure
  includeSystem: boolean
}

type InspectedItem =
  | { kind: 'column'; item: ColumnInfo }
  | { kind: 'index'; item: IndexInfo }
  | { kind: 'constraint'; item: ConstraintInfo }
  | { kind: 'policy'; item: RlsPolicyInfo }

export function StructureView({
  structure,
  includeSystem,
}: StructureViewProps) {
  const router = useRouter()
  const {
    relation,
    columns,
    indexes,
    constraints,
    viewDefinition,
    rlsEnabled,
    rlsForced,
    policies = [],
  } = structure

  const isTable = relation.type === 'table'
  const [inspected, setInspected] = useState<InspectedItem | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [colName, setColName] = useState('')
  const [colType, setColType] = useState('text')
  const [colNullable, setColNullable] = useState(true)
  const [colDefault, setColDefault] = useState('')
  const [confirmDrop, setConfirmDrop] = useState(false)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const closeAll = () => {
    setInspected(null)
    setAddOpen(false)
    setConfirmDrop(false)
    setError(null)
  }

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {}
  }

  const handleAddColumn = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await addTableColumnAction({
      schema: relation.schema,
      table: relation.name,
      column: {
        name: colName,
        dataType: colType,
        isNullable: colNullable,
        defaultValue: colDefault.trim() || undefined,
      },
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setColName('')
    setColDefault('')
    closeAll()
    router.refresh()
  }

  const handleDropColumn = async (name: string) => {
    setBusy(true)
    setError(null)
    const res = await dropTableColumnAction({
      schema: relation.schema,
      table: relation.name,
      column: name,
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
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-5">
      {/* View definition (for views & materialized views) */}
      {viewDefinition ? (
        <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-[14px] font-semibold text-fg">
              View definition
            </h2>
            <Badge variant="outline" className="font-mono text-[10px]">
              SQL
            </Badge>
          </div>
          <pre className="overflow-x-auto bg-canvas/50 p-4 font-mono text-[12px] leading-relaxed text-fg">
            <code>{viewDefinition.trim()}</code>
          </pre>
        </section>
      ) : null}

      {/* Columns */}
      <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-[14px] font-semibold text-fg">Columns</h2>
            <Badge variant="muted" className="tabular-nums">
              {columns.length}
            </Badge>
          </div>
          {isTable ? (
            <Button
              size="xs"
              className="h-8 sm:h-7"
              onClick={() => {
                closeAll()
                setAddOpen(true)
              }}
            >
              <Plus className="size-3.5" strokeWidth={2} />
              Add column
            </Button>
          ) : null}
        </div>

        {/* Mobile columns list */}
        <ul className="divide-y divide-border sm:hidden">
          {columns.map(col => (
            <li key={col.name}>
              <button
                type="button"
                onClick={() => {
                  closeAll()
                  setInspected({ kind: 'column', item: col })
                }}
                className="flex w-full flex-col gap-1.5 px-3.5 py-3 text-left transition-colors hover:bg-surface-hover"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-mono text-[13px] font-medium text-fg">
                      {col.name}
                    </span>
                    {col.isPrimaryKey ? (
                      <Badge variant="solid" className="gap-0.5 text-[10px]">
                        <KeyRound className="size-2.5" />
                        PK
                      </Badge>
                    ) : null}
                    {col.foreignKey ? (
                      <Badge variant="outline" className="gap-0.5 text-[10px]">
                        <Link2 className="size-2.5" />
                        FK
                      </Badge>
                    ) : null}
                  </div>
                  <Badge variant={col.isNullable ? 'muted' : 'outline'}>
                    {col.isNullable ? 'NULL' : 'NOT NULL'}
                  </Badge>
                </div>
                <div className="font-mono text-[12px] text-muted">
                  {col.dataType}
                </div>
                {col.defaultValue ? (
                  <div className="truncate font-mono text-[11.5px] text-placeholder">
                    default: {col.defaultValue}
                  </div>
                ) : null}
                {col.foreignKey ? (
                  <div className="font-mono text-[12px] text-muted">
                    → {col.foreignKey.schema}.{col.foreignKey.table}.
                    {col.foreignKey.column}
                  </div>
                ) : null}
                {col.comment ? (
                  <p className="text-[12px] text-muted">{col.comment}</p>
                ) : null}
              </button>
            </li>
          ))}
        </ul>

        {/* Desktop columns table */}
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-border bg-canvas/60 text-[11px] font-medium tracking-wide text-muted uppercase">
                <th className="w-10 px-4 py-2.5 text-right">#</th>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Nullable</th>
                <th className="px-4 py-2.5">Default</th>
                <th className="px-4 py-2.5">References</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {columns.map(col => (
                <tr
                  key={col.name}
                  onClick={() => {
                    closeAll()
                    setInspected({ kind: 'column', item: col })
                  }}
                  className="cursor-pointer transition-colors hover:bg-surface-hover"
                >
                  <td className="px-4 py-2.5 text-right font-mono text-[11px] text-placeholder tabular-nums">
                    {col.ordinalPosition}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-medium text-fg">
                        {col.name}
                      </span>
                      {col.isPrimaryKey ? (
                        <Badge variant="solid" className="gap-0.5 text-[10px]">
                          <KeyRound className="size-2.5" />
                          PK
                        </Badge>
                      ) : null}
                      {col.foreignKey ? (
                        <Badge
                          variant="outline"
                          className="gap-0.5 text-[10px]"
                        >
                          <Link2 className="size-2.5" />
                          FK
                        </Badge>
                      ) : null}
                    </div>
                    {col.comment ? (
                      <p className="mt-0.5 text-[11.5px] text-muted">
                        {col.comment}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-muted">
                    {col.dataType}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge variant={col.isNullable ? 'muted' : 'outline'}>
                      {col.isNullable ? 'YES' : 'NOT NULL'}
                    </Badge>
                  </td>
                  <td className="max-w-[240px] truncate px-4 py-2.5 font-mono text-[12px] text-muted">
                    {col.defaultValue ?? '—'}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[12px] text-muted">
                    {col.foreignKey ? (
                      `${col.foreignKey.schema}.${col.foreignKey.table}.${col.foreignKey.column}`
                    ) : (
                      <span className="text-placeholder">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Indexes */}
      <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-[14px] font-semibold text-fg">Indexes</h2>
          <Badge variant="muted" className="tabular-nums">
            {indexes.length}
          </Badge>
        </div>
        {indexes.length === 0 ? (
          <p className="px-4 py-6 text-[13px] text-muted">
            No indexes defined on this relation.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {indexes.map(idx => (
              <button
                key={idx.name}
                type="button"
                onClick={() => {
                  closeAll()
                  setInspected({ kind: 'index', item: idx })
                }}
                className="flex w-full flex-col gap-1.5 px-3.5 py-3 text-left transition-colors hover:bg-surface-hover sm:px-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-mono text-[12.5px] font-medium text-fg">
                      {idx.name}
                    </span>
                    {idx.isPrimary ? (
                      <Badge variant="solid" className="text-[10px]">
                        PRIMARY
                      </Badge>
                    ) : idx.isUnique ? (
                      <Badge variant="default" className="text-[10px]">
                        UNIQUE
                      </Badge>
                    ) : null}
                  </div>
                  <span className="font-mono text-[11.5px] text-muted tabular-nums">
                    {idx.size}
                  </span>
                </div>
                <code className="overflow-x-auto font-mono text-[11.5px] break-all text-muted sm:break-normal">
                  {idx.definition}
                </code>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Constraints */}
      <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-[14px] font-semibold text-fg">Constraints</h2>
          <Badge variant="muted" className="tabular-nums">
            {constraints.length}
          </Badge>
        </div>
        {constraints.length === 0 ? (
          <p className="px-4 py-6 text-[13px] text-muted">
            No constraints defined on this relation.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {constraints.map(con => (
              <button
                key={con.name}
                type="button"
                onClick={() => {
                  closeAll()
                  setInspected({ kind: 'constraint', item: con })
                }}
                className="flex w-full flex-col gap-1.5 px-3.5 py-3 text-left transition-colors hover:bg-surface-hover sm:px-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-mono text-[12.5px] font-medium text-fg">
                    {con.name}
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    {con.type}
                  </Badge>
                  {con.referencedSchema && con.referencedTable ? (
                    <span className="font-mono text-[11.5px] text-muted">
                      → {con.referencedSchema}.{con.referencedTable}
                    </span>
                  ) : null}
                </div>
                <code className="overflow-x-auto font-mono text-[11.5px] break-all text-muted sm:break-normal">
                  {con.definition}
                </code>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Row-Level Security (for tables) */}
      {isTable && (rlsEnabled || policies.length > 0) ? (
        <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-semibold text-fg">
                Row-Level Security
              </h2>
              <Badge
                variant={rlsEnabled ? 'solid' : 'muted'}
                className="text-[10px]"
              >
                {rlsEnabled ? 'ENABLED' : 'DISABLED'}
              </Badge>
              {rlsForced ? (
                <Badge variant="outline" className="text-[10px]">
                  FORCED
                </Badge>
              ) : null}
            </div>
            <Badge variant="muted" className="tabular-nums">
              {policies.length}
            </Badge>
          </div>
          {policies.length === 0 ? (
            <p className="px-4 py-6 text-[13px] text-muted">
              RLS is enabled, but no policies are defined on this table.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {policies.map(pol => (
                <button
                  key={pol.name}
                  type="button"
                  onClick={() => {
                    closeAll()
                    setInspected({ kind: 'policy', item: pol })
                  }}
                  className="flex w-full flex-col gap-1.5 px-3.5 py-3 text-left transition-colors hover:bg-surface-hover sm:px-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[12.5px] font-medium text-fg">
                      {pol.name}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {pol.command}
                    </Badge>
                    <Badge variant="muted" className="text-[10px]">
                      {pol.permissive ? 'PERMISSIVE' : 'RESTRICTIVE'}
                    </Badge>
                    {pol.roles.length > 0 ? (
                      <span className="font-mono text-[11.5px] text-muted">
                        roles: {pol.roles.join(', ')}
                      </span>
                    ) : null}
                  </div>
                  {pol.usingExpr ? (
                    <code className="overflow-x-auto font-mono text-[11.5px] break-all text-muted sm:break-normal">
                      USING ({pol.usingExpr})
                    </code>
                  ) : null}
                  {pol.withCheckExpr ? (
                    <code className="overflow-x-auto font-mono text-[11.5px] break-all text-muted sm:break-normal">
                      WITH CHECK ({pol.withCheckExpr})
                    </code>
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Inspector Drawer */}
      <ItemDrawer
        open={Boolean(inspected)}
        onClose={closeAll}
        title={
          inspected?.kind === 'column'
            ? 'Column details'
            : inspected?.kind === 'index'
              ? 'Index details'
              : inspected?.kind === 'constraint'
                ? 'Constraint details'
                : 'RLS policy'
        }
        subtitle={
          inspected
            ? `${relation.schema}.${relation.name} · ${inspected.item.name}`
            : undefined
        }
        size="md"
        busy={busy}
        error={error}
        actions={
          inspected?.kind === 'column' ? (
            <>
              {inspected.item.foreignKey ? (
                <Link
                  href={buildExplorerUrl({
                    section: 'data',
                    schema: inspected.item.foreignKey.schema,
                    table: inspected.item.foreignKey.table,
                    sys: includeSystem,
                  })}
                  className={cn(
                    buttonVariants({ variant: 'outline', size: 'xs' }),
                    'h-8 sm:h-7'
                  )}
                >
                  <ExternalLink className="size-3" strokeWidth={1.75} />
                  Open {inspected.item.foreignKey.table}
                </Link>
              ) : null}
              {isTable ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted hover:text-danger sm:h-7 sm:w-7"
                  aria-label={`Drop column ${inspected.item.name}`}
                  title="Drop column"
                  disabled={busy}
                  onClick={() => {
                    setConfirmDrop(v => !v)
                    setError(null)
                  }}
                >
                  <Trash2 className="size-3.5" strokeWidth={1.75} />
                </Button>
              ) : null}
            </>
          ) : inspected?.kind === 'index' ? (
            <Button
              variant="outline"
              size="xs"
              className="h-8 sm:h-7"
              onClick={() => void copyText(inspected.item.definition)}
            >
              {copied ? (
                <>
                  <Check className="size-3.5" strokeWidth={1.75} />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="size-3.5" strokeWidth={1.75} />
                  Copy SQL
                </>
              )}
            </Button>
          ) : inspected?.kind === 'constraint' ? (
            <>
              {inspected.item.referencedSchema &&
              inspected.item.referencedTable ? (
                <Link
                  href={buildExplorerUrl({
                    section: 'data',
                    schema: inspected.item.referencedSchema,
                    table: inspected.item.referencedTable,
                    sys: includeSystem,
                  })}
                  className={cn(
                    buttonVariants({ variant: 'outline', size: 'xs' }),
                    'h-8 sm:h-7'
                  )}
                >
                  <ExternalLink className="size-3" strokeWidth={1.75} />
                  Open {inspected.item.referencedTable}
                </Link>
              ) : null}
              <Button
                variant="outline"
                size="xs"
                className="h-8 sm:h-7"
                onClick={() => void copyText(inspected.item.definition)}
              >
                {copied ? (
                  <>
                    <Check className="size-3.5" strokeWidth={1.75} />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" strokeWidth={1.75} />
                    Copy SQL
                  </>
                )}
              </Button>
            </>
          ) : undefined
        }
        confirmBanner={
          confirmDrop && inspected?.kind === 'column'
            ? {
                message: `Drop column "${inspected.item.name}" from ${relation.schema}.${relation.name}?`,
                confirmLabel: 'Drop column',
                onCancel: () => setConfirmDrop(false),
                onConfirm: () => void handleDropColumn(inspected.item.name),
              }
            : null
        }
      >
        {inspected?.kind === 'column' ? (
          <DetailList>
            <DetailRow label="Column name">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono font-medium">
                  {inspected.item.name}
                </span>
                {inspected.item.isPrimaryKey ? (
                  <Badge variant="solid" className="gap-0.5 text-[10px]">
                    <KeyRound className="size-2.5" />
                    PK
                  </Badge>
                ) : null}
                {inspected.item.foreignKey ? (
                  <Badge variant="outline" className="gap-0.5 text-[10px]">
                    <Link2 className="size-2.5" />
                    FK
                  </Badge>
                ) : null}
              </div>
            </DetailRow>
            <DetailRow label="Position">
              <span className="font-mono tabular-nums">
                #{inspected.item.ordinalPosition}
              </span>
            </DetailRow>
            <DetailRow label="Data type">
              <span className="font-mono">{inspected.item.dataType}</span>
            </DetailRow>
            <DetailRow label="Nullable">
              <Badge variant={inspected.item.isNullable ? 'muted' : 'outline'}>
                {inspected.item.isNullable ? 'YES' : 'NOT NULL'}
              </Badge>
            </DetailRow>
            <DetailRow label="Default">
              <span className="font-mono break-all text-muted">
                {inspected.item.defaultValue ?? '—'}
              </span>
            </DetailRow>
            {inspected.item.foreignKey ? (
              <DetailRow label="Foreign key">
                <span className="font-mono">
                  {inspected.item.foreignKey.schema}.
                  {inspected.item.foreignKey.table}.
                  {inspected.item.foreignKey.column}
                </span>
              </DetailRow>
            ) : null}
            {inspected.item.comment ? (
              <DetailRow label="Comment">
                <span>{inspected.item.comment}</span>
              </DetailRow>
            ) : null}
          </DetailList>
        ) : inspected?.kind === 'index' ? (
          <DetailList>
            <DetailRow label="Index name">
              <span className="font-mono font-medium">
                {inspected.item.name}
              </span>
            </DetailRow>
            <DetailRow label="Type">
              <div className="flex flex-wrap gap-1.5">
                {inspected.item.isPrimary ? (
                  <Badge variant="solid">PRIMARY</Badge>
                ) : inspected.item.isUnique ? (
                  <Badge variant="default">UNIQUE</Badge>
                ) : (
                  <Badge variant="outline">INDEX</Badge>
                )}
              </div>
            </DetailRow>
            <DetailRow label="Size">
              <span className="font-mono tabular-nums">
                {inspected.item.size}
              </span>
            </DetailRow>
            <DetailRow label="Definition">
              <pre className="overflow-x-auto rounded-[0.5rem] border border-border bg-surface p-2.5 font-mono text-[12px] leading-relaxed text-fg">
                <code>{inspected.item.definition}</code>
              </pre>
            </DetailRow>
          </DetailList>
        ) : inspected?.kind === 'constraint' ? (
          <DetailList>
            <DetailRow label="Constraint name">
              <span className="font-mono font-medium">
                {inspected.item.name}
              </span>
            </DetailRow>
            <DetailRow label="Type">
              <Badge variant="outline">{inspected.item.type}</Badge>
            </DetailRow>
            {inspected.item.referencedSchema &&
            inspected.item.referencedTable ? (
              <DetailRow label="References">
                <span className="font-mono">
                  {inspected.item.referencedSchema}.
                  {inspected.item.referencedTable}
                </span>
              </DetailRow>
            ) : null}
            <DetailRow label="Definition">
              <pre className="overflow-x-auto rounded-[0.5rem] border border-border bg-surface p-2.5 font-mono text-[12px] leading-relaxed text-fg">
                <code>{inspected.item.definition}</code>
              </pre>
            </DetailRow>
          </DetailList>
        ) : inspected?.kind === 'policy' ? (
          <DetailList>
            <DetailRow label="Policy name">
              <span className="font-mono font-medium">
                {inspected.item.name}
              </span>
            </DetailRow>
            <DetailRow label="Command & Mode">
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="outline">{inspected.item.command}</Badge>
                <Badge variant="muted">
                  {inspected.item.permissive ? 'PERMISSIVE' : 'RESTRICTIVE'}
                </Badge>
              </div>
            </DetailRow>
            <DetailRow label="Roles">
              <span className="font-mono">
                {inspected.item.roles.length > 0
                  ? inspected.item.roles.join(', ')
                  : 'PUBLIC'}
              </span>
            </DetailRow>
            {inspected.item.usingExpr ? (
              <DetailRow label="USING">
                <pre className="overflow-x-auto rounded-[0.5rem] border border-border bg-surface p-2.5 font-mono text-[12px] text-fg">
                  <code>{inspected.item.usingExpr}</code>
                </pre>
              </DetailRow>
            ) : null}
            {inspected.item.withCheckExpr ? (
              <DetailRow label="WITH CHECK">
                <pre className="overflow-x-auto rounded-[0.5rem] border border-border bg-surface p-2.5 font-mono text-[12px] text-fg">
                  <code>{inspected.item.withCheckExpr}</code>
                </pre>
              </DetailRow>
            ) : null}
          </DetailList>
        ) : null}
      </ItemDrawer>

      {/* Add Column Drawer */}
      <ItemDrawer
        open={addOpen}
        onClose={closeAll}
        title={`Add column to ${relation.name}`}
        size="sm"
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
            <Button type="submit" form="add-column-form" disabled={busy}>
              {busy ? 'Adding…' : 'Add column'}
            </Button>
          </>
        }
      >
        <form
          id="add-column-form"
          onSubmit={e => void handleAddColumn(e)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-muted">
              Column name
            </label>
            <Input
              required
              value={colName}
              onChange={e => setColName(e.target.value)}
              placeholder="notes"
              className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-muted">
              Data type
            </label>
            <Input
              required
              value={colType}
              onChange={e => setColType(e.target.value)}
              placeholder="text / integer / timestamptz / jsonb"
              className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-muted">
              Default expression (optional)
            </label>
            <Input
              value={colDefault}
              onChange={e => setColDefault(e.target.value)}
              placeholder="now() / '' / 0"
              className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-fg">
            <input
              type="checkbox"
              checked={colNullable}
              onChange={e => setColNullable(e.target.checked)}
              className="size-3.5 rounded accent-fg"
            />
            Nullable
          </label>
        </form>
      </ItemDrawer>
    </div>
  )
}
