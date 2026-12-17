import Link from 'next/link'
import { ArrowRight, FolderTree, ShieldCheck, Table2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { DatabaseOverview } from '@/lib/types'
import { buildExplorerUrl, formatNumber } from '@/lib/utils'

type HomeOverviewProps = {
  overview: DatabaseOverview
}

export function HomeOverview({ overview }: HomeOverviewProps) {
  const totalTables = overview.relations.filter(r => r.type === 'table').length
  const totalViews = overview.relations.filter(r => r.type !== 'table').length
  const totalEstimatedRows = overview.relations.reduce(
    (sum, r) => sum + (r.type === 'view' ? 0 : r.estimatedRows),
    0
  )

  const largestTables = [...overview.relations]
    .filter(r => r.type !== 'view')
    .sort((a, b) => b.totalBytes - a.totalBytes)
    .slice(0, 6)

  const details: { label: string; value: React.ReactNode }[] = [
    {
      label: 'Status',
      value: (
        <span className="inline-flex items-center gap-1.5 font-medium text-fg">
          <span className="size-2 rounded-full bg-emerald-500" />
          Connected
        </span>
      ),
    },
    {
      label: 'Database',
      value: (
        <span className="font-mono font-medium text-fg">
          {overview.meta.database}
        </span>
      ),
    },
    {
      label: 'Host',
      value: (
        <span className="font-mono text-fg">
          {overview.meta.host}:{overview.meta.port}
        </span>
      ),
    },
    {
      label: 'User',
      value: <span className="font-mono text-fg">{overview.meta.user}</span>,
    },
    {
      label: 'Encryption',
      value: overview.meta.ssl ? (
        <span className="inline-flex items-center gap-1 text-fg">
          <ShieldCheck className="size-3.5 text-muted" strokeWidth={1.75} />
          SSL enabled
        </span>
      ) : (
        <span className="text-muted">Standard</span>
      ),
    },
    {
      label: 'PostgreSQL',
      value: (
        <span className="font-mono text-fg">
          {overview.serverVersion.split(' ')[0]}
        </span>
      ),
    },
    {
      label: 'Total size',
      value: (
        <span className="font-mono font-medium text-fg tabular-nums">
          {overview.totalSize}
        </span>
      ),
    },
    {
      label: 'Objects',
      value: (
        <span className="text-fg tabular-nums">
          {formatNumber(overview.schemas.length)}{' '}
          {overview.schemas.length === 1 ? 'schema' : 'schemas'} ·{' '}
          {formatNumber(totalTables)} {totalTables === 1 ? 'table' : 'tables'} ·{' '}
          {formatNumber(totalViews)} {totalViews === 1 ? 'view' : 'views'}
        </span>
      ),
    },
    {
      label: 'Est. total rows',
      value: (
        <span className="font-mono text-fg tabular-nums">
          ~{formatNumber(totalEstimatedRows)}
        </span>
      ),
    },
  ]

  return (
    <div className="flex-1 overflow-y-auto p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
      <div className="flex w-full flex-col gap-4">
        {/* Connection & Database summary */}
        <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h1 className="text-[14px] font-semibold text-fg">
              Database overview
            </h1>
            <Badge variant="outline" className="font-mono text-[10px]">
              PG {overview.serverVersion.split(' ')[0]}
            </Badge>
          </div>
          <dl className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
            {details.map(item => (
              <div
                key={item.label}
                className="flex flex-col gap-1 px-4 py-3 sm:border-r sm:border-b sm:border-border"
              >
                <dt className="text-[11.5px] font-medium text-muted">
                  {item.label}
                </dt>
                <dd className="truncate text-[13px]">{item.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Schemas */}
          <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 className="text-[14px] font-semibold text-fg">Schemas</h2>
              <Badge variant="muted" className="tabular-nums">
                {overview.schemas.length}
              </Badge>
            </div>
            {overview.schemas.length === 0 ? (
              <p className="px-4 py-8 text-center text-[13px] text-muted">
                No user schemas found.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {overview.schemas.map(schema => (
                  <Link
                    key={schema.name}
                    href={buildExplorerUrl({
                      section: 'data',
                      schema: schema.name,
                    })}
                    className="group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-hover"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FolderTree
                        className="size-4 shrink-0 text-muted"
                        strokeWidth={1.75}
                      />
                      <span className="truncate font-mono text-[13px] font-medium text-fg">
                        {schema.name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-[12px] text-muted tabular-nums">
                      <span>
                        {schema.tableCount}{' '}
                        {schema.tableCount === 1 ? 'table' : 'tables'}
                        {schema.viewCount > 0
                          ? ` · ${schema.viewCount} ${schema.viewCount === 1 ? 'view' : 'views'}`
                          : ''}
                      </span>
                      <ArrowRight
                        className="size-3.5 text-placeholder transition-colors group-hover:text-fg"
                        strokeWidth={1.75}
                      />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Largest tables */}
          <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 className="text-[14px] font-semibold text-fg">
                Largest tables
              </h2>
              <Link
                href={buildExplorerUrl({ section: 'activity', sub: 'storage' })}
                className="text-[12px] text-muted transition-colors hover:text-fg"
              >
                View all
              </Link>
            </div>
            {largestTables.length === 0 ? (
              <p className="px-4 py-8 text-center text-[13px] text-muted">
                No tables found.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {largestTables.map(rel => (
                  <Link
                    key={`${rel.schema}.${rel.name}`}
                    href={buildExplorerUrl({
                      section: 'data',
                      schema: rel.schema,
                      table: rel.name,
                    })}
                    className="group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-hover"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Table2
                        className="size-4 shrink-0 text-muted"
                        strokeWidth={1.75}
                      />
                      <span className="truncate font-mono text-[13px] font-medium text-fg">
                        {rel.schema}.{rel.name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 font-mono text-[12px] text-muted tabular-nums">
                      <span>~{formatNumber(rel.estimatedRows)} rows</span>
                      <span className="text-border-strong">·</span>
                      <span className="text-fg">{rel.totalSize}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
