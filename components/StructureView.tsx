import Link from 'next/link'
import { KeyRound, Link2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { RelationStructure } from '@/lib/types'
import { buildExplorerUrl } from '@/lib/utils'

type StructureViewProps = {
  structure: RelationStructure
  includeSystem: boolean
}

export function StructureView({
  structure,
  includeSystem,
}: StructureViewProps) {
  const { columns, indexes, constraints } = structure

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-5">
      {/* Columns */}
      <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-[14px] font-semibold text-fg">Columns</h2>
          <Badge variant="muted" className="tabular-nums">
            {columns.length}
          </Badge>
        </div>

        {/* Mobile columns list */}
        <ul className="divide-y divide-border sm:hidden">
          {columns.map(col => (
            <li key={col.name} className="flex flex-col gap-1.5 px-3.5 py-3">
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
                <Link
                  href={buildExplorerUrl({
                    schema: col.foreignKey.schema,
                    table: col.foreignKey.table,
                    sys: includeSystem,
                  })}
                  className="font-mono text-[12px] text-fg underline underline-offset-2"
                >
                  → {col.foreignKey.schema}.{col.foreignKey.table}.
                  {col.foreignKey.column}
                </Link>
              ) : null}
              {col.comment ? (
                <p className="text-[12px] text-muted">{col.comment}</p>
              ) : null}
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
                <tr key={col.name} className="hover:bg-surface-hover">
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
                  <td className="px-4 py-2.5 font-mono text-[12px]">
                    {col.foreignKey ? (
                      <Link
                        href={buildExplorerUrl({
                          schema: col.foreignKey.schema,
                          table: col.foreignKey.table,
                          sys: includeSystem,
                        })}
                        className="text-fg underline underline-offset-2 transition-opacity hover:opacity-70"
                      >
                        {col.foreignKey.schema}.{col.foreignKey.table}.
                        {col.foreignKey.column}
                      </Link>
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
              <div
                key={idx.name}
                className="flex flex-col gap-1.5 px-3.5 py-3 hover:bg-surface-hover sm:px-4"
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
              </div>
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
              <div
                key={con.name}
                className="flex flex-col gap-1.5 px-3.5 py-3 hover:bg-surface-hover sm:px-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-mono text-[12.5px] font-medium text-fg">
                    {con.name}
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    {con.type}
                  </Badge>
                  {con.referencedSchema && con.referencedTable ? (
                    <Link
                      href={buildExplorerUrl({
                        schema: con.referencedSchema,
                        table: con.referencedTable,
                        sys: includeSystem,
                      })}
                      className="font-mono text-[11.5px] text-fg underline underline-offset-2 transition-opacity hover:opacity-70"
                    >
                      → {con.referencedSchema}.{con.referencedTable}
                    </Link>
                  ) : null}
                </div>
                <code className="overflow-x-auto font-mono text-[11.5px] break-all text-muted sm:break-normal">
                  {con.definition}
                </code>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
