'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Check,
  Copy,
  ExternalLink,
  Plus,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react'
import {
  createExtensionAction,
  dropExtensionAction,
  signalBackendAction,
  vacuumAnalyzeTableAction,
} from '@/app/actions'
import { DetailList, DetailRow, ItemDrawer } from '@/components/ItemDrawer'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type {
  ActivityData,
  ConnectionActivityInfo,
  ExtensionInfo,
  RelationSummary,
  TableHealthInfo,
} from '@/lib/types'
import { buildExplorerUrl, cn, formatNumber } from '@/lib/utils'

type ActivitySectionProps = {
  data: ActivityData
  relations: RelationSummary[]
  totalDatabaseSize: string
  sub?: string
}

type InspectedItem =
  | { kind: 'connection'; item: ConnectionActivityInfo }
  | { kind: 'health'; item: TableHealthInfo }
  | { kind: 'storage'; item: RelationSummary }
  | { kind: 'extension'; item: ExtensionInfo }

function formatDateShort(iso: string | null): string {
  if (!iso) return '—'
  return iso.slice(0, 16).replace('T', ' ')
}

export function ActivitySection({
  data,
  relations,
  totalDatabaseSize,
  sub = 'connections',
}: ActivitySectionProps) {
  const router = useRouter()
  const [inspected, setInspected] = useState<InspectedItem | null>(null)
  const [confirmAction, setConfirmAction] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [extDrawerOpen, setExtDrawerOpen] = useState(false)
  const [extName, setExtName] = useState('')
  const [extSchema, setExtSchema] = useState('')

  const storageRelations = useMemo(
    () =>
      [...relations]
        .filter(r => r.type !== 'view')
        .sort((a, b) => b.totalBytes - a.totalBytes),
    [relations]
  )

  const maxBytes = storageRelations[0]?.totalBytes || 1

  const title =
    sub === 'storage'
      ? 'Storage breakdown'
      : sub === 'health'
        ? 'Table health'
        : sub === 'extensions'
          ? 'Installed extensions'
          : 'Active connections'

  const count =
    sub === 'storage'
      ? storageRelations.length
      : sub === 'health'
        ? data.tableHealth.length
        : sub === 'extensions'
          ? data.extensions.length
          : data.connections.length

  const closeAll = () => {
    setInspected(null)
    setExtDrawerOpen(false)
    setConfirmAction(false)
    setError(null)
  }

  const copyQuery = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {}
  }

  const handleSignal = async (pid: number, terminate: boolean) => {
    setBusy(true)
    setError(null)
    const res = await signalBackendAction({ pid, terminate })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    closeAll()
    router.refresh()
  }

  const handleVacuum = async (schema: string, table: string) => {
    setBusy(true)
    setError(null)
    const res = await vacuumAnalyzeTableAction({ schema, table })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    router.refresh()
  }

  const handleInstallExt = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await createExtensionAction({
      name: extName,
      schema: extSchema || undefined,
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setExtName('')
    setExtSchema('')
    closeAll()
    router.refresh()
  }

  const handleDropExt = async (name: string) => {
    setBusy(true)
    setError(null)
    const res = await dropExtensionAction(name)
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
          <div className="flex items-center justify-between gap-2 border-b border-border p-3.5 sm:p-4">
            <div className="flex items-center gap-2">
              <h1 className="text-[15px] font-semibold text-fg">{title}</h1>
              <Badge variant="muted" className="tabular-nums">
                {count}
              </Badge>
            </div>
            {sub === 'storage' ? (
              <span className="font-mono text-[12px] text-muted tabular-nums">
                Total: {totalDatabaseSize}
              </span>
            ) : sub === 'extensions' ? (
              <Button
                size="sm"
                className="h-8"
                onClick={() => {
                  closeAll()
                  setExtDrawerOpen(true)
                }}
              >
                <Plus className="size-3.5" strokeWidth={2} />
                Install extension
              </Button>
            ) : null}
          </div>

          {sub === 'storage' ? (
            storageRelations.length === 0 ? (
              <div className="px-4 py-12 text-center text-[13px] text-muted">
                No tables found.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {storageRelations.map(rel => {
                  const pct = Math.max(
                    2,
                    Math.round((rel.totalBytes / maxBytes) * 100)
                  )
                  return (
                    <button
                      key={`${rel.schema}.${rel.name}`}
                      type="button"
                      onClick={() => {
                        closeAll()
                        setInspected({ kind: 'storage', item: rel })
                      }}
                      className="flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-surface-hover"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-[13px] font-medium text-fg">
                          {rel.schema}.{rel.name}
                        </span>
                        <div className="flex shrink-0 items-center gap-2 font-mono text-[12px] text-muted tabular-nums">
                          <span>~{formatNumber(rel.estimatedRows)} rows</span>
                          <span className="text-border-strong">·</span>
                          <span className="font-medium text-fg">
                            {rel.totalSize}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-fg/75"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  )
                })}
              </div>
            )
          ) : sub === 'health' ? (
            data.tableHealth.length === 0 ? (
              <div className="px-4 py-12 text-center text-[13px] text-muted">
                No table statistics available.
              </div>
            ) : (
              <>
                <ul className="divide-y divide-border sm:hidden">
                  {data.tableHealth.map(t => {
                    const total = t.liveTuples + t.deadTuples
                    const deadPct =
                      total > 0 ? Math.round((t.deadTuples / total) * 100) : 0
                    return (
                      <li key={`vac:${t.schema}.${t.table}`}>
                        <button
                          type="button"
                          onClick={() => {
                            closeAll()
                            setInspected({ kind: 'health', item: t })
                          }}
                          className="flex w-full flex-col gap-1.5 px-3.5 py-3 text-left transition-colors hover:bg-surface-hover"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-mono text-[13px] font-medium text-fg">
                              {t.schema}.{t.table}
                            </span>
                            <span
                              className={cn(
                                'shrink-0 font-mono text-[11.5px] tabular-nums',
                                deadPct >= 20 ? 'text-danger' : 'text-muted'
                              )}
                            >
                              {deadPct}% dead
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11.5px] text-muted tabular-nums">
                            <span>{formatNumber(t.liveTuples)} live</span>
                            <span>·</span>
                            <span>{formatNumber(t.deadTuples)} dead</span>
                            <span>·</span>
                            <span>
                              {formatNumber(t.idxScan)} idx /{' '}
                              {formatNumber(t.seqScan)} seq
                            </span>
                          </div>
                        </button>
                      </li>
                    )
                  })}
                </ul>

                <div className="hidden overflow-x-auto sm:block">
                  <table className="w-full border-collapse text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-border bg-canvas/60 text-[11px] font-medium tracking-wide text-muted uppercase">
                        <th className="px-4 py-2.5">Table</th>
                        <th className="px-4 py-2.5 text-right">Live rows</th>
                        <th className="px-4 py-2.5 text-right">Dead rows</th>
                        <th className="px-4 py-2.5 text-right">Seq scans</th>
                        <th className="px-4 py-2.5 text-right">Idx scans</th>
                        <th className="px-4 py-2.5">Last vacuum</th>
                        <th className="px-4 py-2.5">Last analyze</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {data.tableHealth.map(t => {
                        const total = t.liveTuples + t.deadTuples
                        const deadPct =
                          total > 0
                            ? Math.round((t.deadTuples / total) * 100)
                            : 0
                        return (
                          <tr
                            key={`vac:${t.schema}.${t.table}`}
                            onClick={() => {
                              closeAll()
                              setInspected({ kind: 'health', item: t })
                            }}
                            className="cursor-pointer transition-colors hover:bg-surface-hover"
                          >
                            <td className="px-4 py-3 font-mono font-medium text-fg">
                              {t.schema}.{t.table}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-fg tabular-nums">
                              {formatNumber(t.liveTuples)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              <span
                                className={
                                  deadPct >= 20 ? 'text-danger' : 'text-muted'
                                }
                              >
                                {formatNumber(t.deadTuples)} ({deadPct}%)
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-muted tabular-nums">
                              {formatNumber(t.seqScan)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-muted tabular-nums">
                              {formatNumber(t.idxScan)}
                            </td>
                            <td className="px-4 py-3 font-mono text-[12px] text-muted tabular-nums">
                              {formatDateShort(t.lastVacuum)}
                            </td>
                            <td className="px-4 py-3 font-mono text-[12px] text-muted tabular-nums">
                              {formatDateShort(t.lastAnalyze)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )
          ) : sub === 'extensions' ? (
            data.extensions.length === 0 ? (
              <div className="px-4 py-12 text-center text-[13px] text-muted">
                No extensions installed.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {data.extensions.map(ext => (
                  <button
                    key={ext.name}
                    type="button"
                    onClick={() => {
                      closeAll()
                      setInspected({ kind: 'extension', item: ext })
                    }}
                    className="flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-surface-hover"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[13px] font-medium text-fg">
                        {ext.name}
                      </span>
                      <Badge
                        variant="outline"
                        className="font-mono text-[10px]"
                      >
                        v{ext.version}
                      </Badge>
                      <span className="font-mono text-[11.5px] text-muted">
                        ({ext.schema})
                      </span>
                    </div>
                    {ext.description ? (
                      <p className="text-[12.5px] text-muted">
                        {ext.description}
                      </p>
                    ) : null}
                  </button>
                ))}
              </div>
            )
          ) : data.connections.length === 0 ? (
            <div className="px-4 py-12 text-center text-[13px] text-muted">
              No visible connections.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {data.connections.map(conn => (
                <button
                  key={conn.pid}
                  type="button"
                  onClick={() => {
                    closeAll()
                    setInspected({ kind: 'connection', item: conn })
                  }}
                  className="flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-surface-hover"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[12.5px] font-medium text-fg">
                        PID {conn.pid}
                      </span>
                      <Badge
                        variant={conn.state === 'active' ? 'solid' : 'muted'}
                        className="text-[10px]"
                      >
                        {conn.state}
                      </Badge>
                      <span className="font-mono text-[12px] text-muted">
                        {conn.user}
                      </span>
                      {conn.applicationName !== '—' ? (
                        <span className="text-[12px] text-placeholder">
                          · {conn.applicationName}
                        </span>
                      ) : null}
                    </div>
                    <span className="font-mono text-[11.5px] text-muted tabular-nums">
                      {conn.clientAddr} · {conn.duration}
                    </span>
                  </div>
                  {conn.query ? (
                    <code className="line-clamp-2 overflow-x-auto font-mono text-[11.5px] break-all text-muted sm:break-normal">
                      {conn.query}
                    </code>
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Inspector Drawer */}
      <ItemDrawer
        open={Boolean(inspected)}
        onClose={closeAll}
        title={
          inspected?.kind === 'connection'
            ? 'Connection details'
            : inspected?.kind === 'health'
              ? 'Table health'
              : inspected?.kind === 'storage'
                ? 'Table storage'
                : 'Extension details'
        }
        subtitle={
          inspected?.kind === 'connection'
            ? `PID ${inspected.item.pid} · ${inspected.item.user}`
            : inspected?.kind === 'health'
              ? `${inspected.item.schema}.${inspected.item.table}`
              : inspected?.kind === 'storage'
                ? `${inspected.item.schema}.${inspected.item.name}`
                : inspected?.kind === 'extension'
                  ? `${inspected.item.name} v${inspected.item.version}`
                  : undefined
        }
        size="md"
        busy={busy}
        error={error}
        actions={
          inspected?.kind === 'connection' ? (
            <>
              {inspected.item.query ? (
                <Button
                  variant="outline"
                  size="xs"
                  className="h-8 sm:h-7"
                  onClick={() => void copyQuery(inspected.item.query)}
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
              ) : null}
              {inspected.item.state === 'active' ? (
                <Button
                  variant="outline"
                  size="xs"
                  className="h-8 sm:h-7"
                  disabled={busy}
                  onClick={() => void handleSignal(inspected.item.pid, false)}
                >
                  <Square className="size-3" strokeWidth={1.75} />
                  Cancel query
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted hover:text-danger sm:h-7 sm:w-7"
                aria-label={`Terminate PID ${inspected.item.pid}`}
                title="Terminate connection"
                disabled={busy}
                onClick={() => {
                  setConfirmAction(v => !v)
                  setError(null)
                }}
              >
                <Trash2 className="size-3.5" strokeWidth={1.75} />
              </Button>
            </>
          ) : inspected?.kind === 'health' ? (
            <>
              <Link
                href={buildExplorerUrl({
                  section: 'data',
                  schema: inspected.item.schema,
                  table: inspected.item.table,
                })}
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'xs' }),
                  'h-8 sm:h-7'
                )}
              >
                <ExternalLink className="size-3" strokeWidth={1.75} />
                Open table
              </Link>
              <Button
                size="xs"
                className="h-8 sm:h-7"
                disabled={busy}
                onClick={() =>
                  void handleVacuum(inspected.item.schema, inspected.item.table)
                }
              >
                <RefreshCw className="size-3" strokeWidth={1.75} />
                {busy ? 'Running…' : 'VACUUM ANALYZE'}
              </Button>
            </>
          ) : inspected?.kind === 'storage' ? (
            <Link
              href={buildExplorerUrl({
                section: 'data',
                schema: inspected.item.schema,
                table: inspected.item.name,
              })}
              className={cn(buttonVariants({ size: 'xs' }), 'h-8 sm:h-7')}
            >
              <ExternalLink className="size-3" strokeWidth={1.75} />
              Open table
            </Link>
          ) : inspected?.kind === 'extension' ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted hover:text-danger sm:h-7 sm:w-7"
              aria-label={`Drop ${inspected.item.name}`}
              title="Drop extension"
              disabled={busy}
              onClick={() => {
                setConfirmAction(v => !v)
                setError(null)
              }}
            >
              <Trash2 className="size-3.5" strokeWidth={1.75} />
            </Button>
          ) : undefined
        }
        confirmBanner={
          confirmAction && inspected?.kind === 'connection'
            ? {
                message: `Terminate backend PID ${inspected.item.pid}?`,
                confirmLabel: 'Terminate',
                onCancel: () => setConfirmAction(false),
                onConfirm: () => void handleSignal(inspected.item.pid, true),
              }
            : confirmAction && inspected?.kind === 'extension'
              ? {
                  message: `Drop extension "${inspected.item.name}"?`,
                  confirmLabel: 'Drop extension',
                  onCancel: () => setConfirmAction(false),
                  onConfirm: () => void handleDropExt(inspected.item.name),
                }
              : null
        }
      >
        {inspected?.kind === 'connection' ? (
          <div className="flex flex-col gap-4">
            <DetailList>
              <DetailRow label="PID">
                <span className="font-mono font-medium tabular-nums">
                  {inspected.item.pid}
                </span>
              </DetailRow>
              <DetailRow label="State">
                <Badge
                  variant={
                    inspected.item.state === 'active' ? 'solid' : 'muted'
                  }
                >
                  {inspected.item.state}
                </Badge>
              </DetailRow>
              <DetailRow label="User">
                <span className="font-mono">{inspected.item.user}</span>
              </DetailRow>
              <DetailRow label="Application">
                <span className="font-mono">
                  {inspected.item.applicationName}
                </span>
              </DetailRow>
              <DetailRow label="Client address">
                <span className="font-mono tabular-nums">
                  {inspected.item.clientAddr}
                </span>
              </DetailRow>
              <DetailRow label="Duration">
                <span className="font-mono tabular-nums">
                  {inspected.item.duration}
                </span>
              </DetailRow>
            </DetailList>

            {inspected.item.query ? (
              <div className="overflow-hidden rounded-[0.75rem] border border-border bg-canvas/40">
                <div className="border-b border-border px-3.5 py-2 text-[11px] font-medium tracking-wide text-muted uppercase">
                  Query
                </div>
                <pre className="max-h-72 overflow-auto p-3.5 font-mono text-[12px] leading-relaxed text-fg">
                  <code>{inspected.item.query}</code>
                </pre>
              </div>
            ) : null}
          </div>
        ) : inspected?.kind === 'health' ? (
          <DetailList>
            <DetailRow label="Table">
              <span className="font-mono font-medium">
                {inspected.item.schema}.{inspected.item.table}
              </span>
            </DetailRow>
            <DetailRow label="Live rows">
              <span className="font-mono tabular-nums">
                {formatNumber(inspected.item.liveTuples)}
              </span>
            </DetailRow>
            <DetailRow label="Dead rows">
              <span className="font-mono tabular-nums">
                {formatNumber(inspected.item.deadTuples)} (
                {inspected.item.liveTuples + inspected.item.deadTuples > 0
                  ? Math.round(
                      (inspected.item.deadTuples /
                        (inspected.item.liveTuples +
                          inspected.item.deadTuples)) *
                        100
                    )
                  : 0}
                %)
              </span>
            </DetailRow>
            <DetailRow label="Sequential scans">
              <span className="font-mono tabular-nums">
                {formatNumber(inspected.item.seqScan)}
              </span>
            </DetailRow>
            <DetailRow label="Index scans">
              <span className="font-mono tabular-nums">
                {formatNumber(inspected.item.idxScan)}
              </span>
            </DetailRow>
            <DetailRow label="Last vacuum">
              <span className="font-mono tabular-nums">
                {formatDateShort(inspected.item.lastVacuum)}
              </span>
            </DetailRow>
            <DetailRow label="Last analyze">
              <span className="font-mono tabular-nums">
                {formatDateShort(inspected.item.lastAnalyze)}
              </span>
            </DetailRow>
          </DetailList>
        ) : inspected?.kind === 'storage' ? (
          <DetailList>
            <DetailRow label="Relation">
              <span className="font-mono font-medium">
                {inspected.item.schema}.{inspected.item.name}
              </span>
            </DetailRow>
            <DetailRow label="Type">
              <Badge variant="outline">
                {inspected.item.type === 'materialized_view'
                  ? 'Mat. View'
                  : 'Table'}
              </Badge>
            </DetailRow>
            <DetailRow label="Total size">
              <span className="font-mono font-medium tabular-nums">
                {inspected.item.totalSize}
              </span>
            </DetailRow>
            <DetailRow label="Estimated rows">
              <span className="font-mono tabular-nums">
                ~{formatNumber(inspected.item.estimatedRows)}
              </span>
            </DetailRow>
            <DetailRow label="Columns">
              <span className="font-mono tabular-nums">
                {inspected.item.columnCount}
              </span>
            </DetailRow>
          </DetailList>
        ) : inspected?.kind === 'extension' ? (
          <DetailList>
            <DetailRow label="Extension">
              <span className="font-mono font-medium">
                {inspected.item.name}
              </span>
            </DetailRow>
            <DetailRow label="Version">
              <Badge variant="outline" className="font-mono">
                v{inspected.item.version}
              </Badge>
            </DetailRow>
            <DetailRow label="Schema">
              <span className="font-mono">{inspected.item.schema}</span>
            </DetailRow>
            <DetailRow label="Description">
              <span className="text-muted">
                {inspected.item.description || '—'}
              </span>
            </DetailRow>
          </DetailList>
        ) : null}
      </ItemDrawer>

      {/* Install Extension Drawer */}
      <ItemDrawer
        open={extDrawerOpen}
        onClose={closeAll}
        title="Install extension"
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
            <Button type="submit" form="install-extension-form" disabled={busy}>
              {busy ? 'Installing…' : 'Install'}
            </Button>
          </>
        }
      >
        <form
          id="install-extension-form"
          onSubmit={e => void handleInstallExt(e)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-muted">
              Extension name
            </label>
            <Input
              required
              value={extName}
              onChange={e => setExtName(e.target.value)}
              placeholder="pg_trgm"
              className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-muted">
              Schema (optional)
            </label>
            <Input
              value={extSchema}
              onChange={e => setExtSchema(e.target.value)}
              placeholder="public"
              className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
            />
          </div>
        </form>
      </ItemDrawer>
    </div>
  )
}
