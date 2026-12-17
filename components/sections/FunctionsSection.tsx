'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2,
} from 'lucide-react'
import {
  createTriggerAction,
  dropFunctionAction,
  dropTriggerAction,
  saveFunctionAction,
  toggleTriggerAction,
} from '@/app/actions'
import { DetailList, DetailRow, ItemDrawer } from '@/components/ItemDrawer'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { FunctionInfo, FunctionsData, TriggerInfo } from '@/lib/types'
import { buildExplorerUrl, cn } from '@/lib/utils'

const DEFAULT_FUNCTION_SQL = `CREATE OR REPLACE FUNCTION public.my_function()
RETURNS text
LANGUAGE sql
AS $$
  SELECT 'ok'::text;
$$;`

const TRIGGER_EVENTS = ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']

type FunctionsSectionProps = {
  data: FunctionsData
  sub?: string
}

type InspectedItem =
  | { kind: 'function'; item: FunctionInfo }
  | { kind: 'trigger'; item: TriggerInfo }

export function FunctionsSection({
  data,
  sub = 'functions',
}: FunctionsSectionProps) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [inspected, setInspected] = useState<InspectedItem | null>(null)
  const [editingFnSql, setEditingFnSql] = useState<string | null>(null)
  const [creatingFn, setCreatingFn] = useState(false)
  const [copied, setCopied] = useState(false)
  const [confirmDrop, setConfirmDrop] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Trigger create form
  const [trigDrawerOpen, setTrigDrawerOpen] = useState(false)
  const [trigSchema, setTrigSchema] = useState('public')
  const [trigTable, setTrigTable] = useState('')
  const [trigName, setTrigName] = useState('')
  const [trigTiming, setTrigTiming] = useState('BEFORE')
  const [trigEvents, setTrigEvents] = useState<string[]>(['INSERT'])
  const [trigForEach, setTrigForEach] = useState<'ROW' | 'STATEMENT'>('ROW')
  const [trigFnSchema, setTrigFnSchema] = useState('public')
  const [trigFnName, setTrigFnName] = useState('')

  const q = query.trim().toLowerCase()
  const isTriggers = sub === 'triggers'

  const filteredFns = useMemo(() => {
    if (!q) return data.functions
    return data.functions.filter(
      f =>
        f.name.toLowerCase().includes(q) ||
        f.schema.toLowerCase().includes(q) ||
        f.language.toLowerCase().includes(q)
    )
  }, [data.functions, q])

  const filteredTriggers = useMemo(() => {
    if (!q) return data.triggers
    return data.triggers.filter(
      t =>
        t.name.toLowerCase().includes(q) ||
        t.table.toLowerCase().includes(q) ||
        t.functionName.toLowerCase().includes(q)
    )
  }, [data.triggers, q])

  const count = isTriggers ? filteredTriggers.length : filteredFns.length

  const closeAll = () => {
    setInspected(null)
    setEditingFnSql(null)
    setCreatingFn(false)
    setTrigDrawerOpen(false)
    setConfirmDrop(false)
    setError(null)
  }

  const copySql = async (sql: string) => {
    try {
      await navigator.clipboard.writeText(sql)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {}
  }

  const handleSaveFn = async (e: FormEvent) => {
    e.preventDefault()
    if (!editingFnSql) return
    setBusy(true)
    setError(null)
    const res = await saveFunctionAction(editingFnSql)
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    closeAll()
    router.refresh()
  }

  const handleDropFn = async (fn: FunctionInfo) => {
    setBusy(true)
    setError(null)
    const res = await dropFunctionAction({
      schema: fn.schema,
      name: fn.name,
      kind: fn.kind,
      arguments: fn.arguments,
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    closeAll()
    router.refresh()
  }

  const handleCreateTrigger = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await createTriggerAction({
      schema: trigSchema,
      table: trigTable,
      name: trigName,
      timing: trigTiming,
      events: trigEvents,
      forEach: trigForEach,
      functionSchema: trigFnSchema,
      functionName: trigFnName,
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    closeAll()
    router.refresh()
  }

  const handleToggleTrigger = async (t: TriggerInfo) => {
    setBusy(true)
    setError(null)
    const nextEnabled = !t.enabled
    const res = await toggleTriggerAction({
      schema: t.schema,
      table: t.table,
      name: t.name,
      enabled: nextEnabled,
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setInspected(prev =>
      prev?.kind === 'trigger'
        ? { kind: 'trigger', item: { ...prev.item, enabled: nextEnabled } }
        : prev
    )
    router.refresh()
  }

  const handleDropTrigger = async (t: TriggerInfo) => {
    setBusy(true)
    setError(null)
    const res = await dropTriggerAction({
      schema: t.schema,
      table: t.table,
      name: t.name,
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    closeAll()
    router.refresh()
  }

  const isFnEditorOpen = editingFnSql !== null

  return (
    <div className="flex-1 overflow-y-auto p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
      <div className="flex w-full flex-col gap-3">
        <section className="flex flex-col overflow-hidden rounded-[1rem] border border-border bg-surface">
          <div className="flex flex-col gap-3 border-b border-border p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div className="flex items-center gap-2">
              <h1 className="text-[15px] font-semibold text-fg">
                {isTriggers ? 'Triggers' : 'Functions & Procedures'}
              </h1>
              <Badge variant="muted" className="tabular-nums">
                {count}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-60 sm:flex-none">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-placeholder"
                  strokeWidth={1.75}
                />
                <Input
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder={
                    isTriggers ? 'Search triggers…' : 'Search functions…'
                  }
                  className="h-9 rounded-[0.625rem] bg-canvas pl-8 text-[16px] sm:h-8 sm:text-[12.5px]"
                />
              </div>
              <Button
                size="sm"
                className="h-9 sm:h-8"
                onClick={() => {
                  closeAll()
                  if (isTriggers) {
                    setTrigDrawerOpen(true)
                  } else {
                    setCreatingFn(true)
                    setEditingFnSql(DEFAULT_FUNCTION_SQL)
                  }
                }}
              >
                <Plus className="size-3.5" strokeWidth={2} />
                {isTriggers ? 'New trigger' : 'New function'}
              </Button>
            </div>
          </div>

          {isTriggers ? (
            filteredTriggers.length === 0 ? (
              <div className="px-4 py-12 text-center text-[13px] text-muted">
                No triggers found.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filteredTriggers.map(t => {
                  const key = `trig:${t.schema}.${t.table}.${t.name}`
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        closeAll()
                        setInspected({ kind: 'trigger', item: t })
                      }}
                      className="flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-surface-hover"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[13px] font-medium text-fg">
                            {t.name}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {t.timing} {t.events.join(' / ')}
                          </Badge>
                          {!t.enabled ? (
                            <Badge variant="danger" className="text-[10px]">
                              DISABLED
                            </Badge>
                          ) : null}
                        </div>
                        <span className="font-mono text-[12px] text-muted">
                          {t.schema}.{t.table}
                        </span>
                      </div>
                      <div className="font-mono text-[12px] text-muted">
                        → {t.functionName}()
                      </div>
                    </button>
                  )
                })}
              </div>
            )
          ) : filteredFns.length === 0 ? (
            <div className="px-4 py-12 text-center text-[13px] text-muted">
              No user-defined functions or procedures found.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {filteredFns.map((fn, idx) => {
                const key = `${fn.schema}.${fn.name}.${idx}`
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      closeAll()
                      setInspected({ kind: 'function', item: fn })
                    }}
                    className="flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-surface-hover"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[13px] font-medium text-fg">
                          {fn.schema}.{fn.name}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {fn.language}
                        </Badge>
                        <Badge variant="muted" className="text-[10px]">
                          {fn.volatility}
                        </Badge>
                        {fn.securityDefiner ? (
                          <Badge variant="solid" className="text-[10px]">
                            SECURITY DEFINER
                          </Badge>
                        ) : null}
                      </div>
                      <span className="font-mono text-[12px] text-muted">
                        → {fn.returnType}
                      </span>
                    </div>
                    <code className="overflow-x-auto font-mono text-[11.5px] text-muted">
                      ({fn.arguments})
                    </code>
                  </button>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {/* Function / Trigger Inspector & Function SQL Editor Drawer */}
      <ItemDrawer
        open={Boolean(inspected) || isFnEditorOpen}
        onClose={() => {
          if (isFnEditorOpen && !creatingFn && inspected) {
            setEditingFnSql(null)
            setError(null)
          } else {
            closeAll()
          }
        }}
        title={
          isFnEditorOpen
            ? creatingFn
              ? 'New function'
              : 'Edit function'
            : inspected?.kind === 'function'
              ? inspected.item.kind === 'procedure'
                ? 'Procedure details'
                : 'Function details'
              : 'Trigger details'
        }
        subtitle={
          inspected?.kind === 'function'
            ? `${inspected.item.schema}.${inspected.item.name}`
            : inspected?.kind === 'trigger'
              ? `${inspected.item.schema}.${inspected.item.table} · ${inspected.item.name}`
              : undefined
        }
        size={isFnEditorOpen || inspected?.kind === 'function' ? 'xl' : 'md'}
        busy={busy}
        error={error}
        actions={
          !isFnEditorOpen && inspected?.kind === 'function' ? (
            <>
              {inspected.item.definition ? (
                <>
                  <Button
                    variant="outline"
                    size="xs"
                    className="h-8 sm:h-7"
                    onClick={() => void copySql(inspected.item.definition!)}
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
                  <Button
                    variant="outline"
                    size="xs"
                    className="h-8 sm:h-7"
                    disabled={busy}
                    onClick={() => {
                      setConfirmDrop(false)
                      setError(null)
                      setCreatingFn(false)
                      setEditingFnSql(inspected.item.definition!)
                    }}
                  >
                    <Pencil className="size-3" strokeWidth={1.75} />
                    Edit
                  </Button>
                </>
              ) : null}
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted hover:text-danger sm:h-7 sm:w-7"
                aria-label={`Drop ${inspected.item.name}`}
                title="Drop function"
                disabled={busy}
                onClick={() => {
                  setConfirmDrop(v => !v)
                  setError(null)
                }}
              >
                <Trash2 className="size-3.5" strokeWidth={1.75} />
              </Button>
            </>
          ) : !isFnEditorOpen && inspected?.kind === 'trigger' ? (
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
                variant="outline"
                size="xs"
                className="h-8 sm:h-7"
                disabled={busy}
                onClick={() => void handleToggleTrigger(inspected.item)}
              >
                <Power className="size-3" strokeWidth={1.75} />
                {inspected.item.enabled ? 'Disable' : 'Enable'}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted hover:text-danger sm:h-7 sm:w-7"
                aria-label={`Drop trigger ${inspected.item.name}`}
                title="Drop trigger"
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
          !isFnEditorOpen && confirmDrop && inspected?.kind === 'function'
            ? {
                message: `Drop ${inspected.item.kind} "${inspected.item.schema}.${inspected.item.name}" permanently?`,
                confirmLabel: 'Drop',
                onCancel: () => setConfirmDrop(false),
                onConfirm: () => void handleDropFn(inspected.item),
              }
            : !isFnEditorOpen && confirmDrop && inspected?.kind === 'trigger'
              ? {
                  message: `Drop trigger "${inspected.item.name}" on ${inspected.item.schema}.${inspected.item.table}?`,
                  confirmLabel: 'Drop trigger',
                  onCancel: () => setConfirmDrop(false),
                  onConfirm: () => void handleDropTrigger(inspected.item),
                }
              : null
        }
        footer={
          isFnEditorOpen ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (!creatingFn && inspected) {
                    setEditingFnSql(null)
                    setError(null)
                  } else {
                    closeAll()
                  }
                }}
              >
                Cancel
              </Button>
              <Button type="submit" form="fn-sql-editor-form" disabled={busy}>
                {busy ? 'Saving…' : 'Save function'}
              </Button>
            </>
          ) : undefined
        }
      >
        {isFnEditorOpen ? (
          <form
            id="fn-sql-editor-form"
            onSubmit={e => void handleSaveFn(e)}
            className="flex h-full min-h-[320px] flex-col"
          >
            <textarea
              required
              spellCheck={false}
              value={editingFnSql}
              onChange={e => setEditingFnSql(e.target.value)}
              className="min-h-[340px] flex-1 resize-none rounded-[0.75rem] border border-border bg-canvas p-3.5 font-mono text-[16px] leading-relaxed text-fg outline-none focus-visible:border-border-strong sm:text-[12.5px]"
            />
          </form>
        ) : inspected?.kind === 'function' ? (
          <div className="flex flex-col gap-4">
            <DetailList>
              <DetailRow label="Name">
                <span className="font-mono font-medium">
                  {inspected.item.schema}.{inspected.item.name}
                </span>
              </DetailRow>
              <DetailRow label="Arguments">
                <span className="font-mono text-[12.5px] break-all">
                  ({inspected.item.arguments})
                </span>
              </DetailRow>
              <DetailRow label="Returns">
                <span className="font-mono">{inspected.item.returnType}</span>
              </DetailRow>
              <DetailRow label="Properties">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="outline">{inspected.item.kind}</Badge>
                  <Badge variant="outline">{inspected.item.language}</Badge>
                  <Badge variant="muted">{inspected.item.volatility}</Badge>
                  {inspected.item.securityDefiner ? (
                    <Badge variant="solid">SECURITY DEFINER</Badge>
                  ) : null}
                </div>
              </DetailRow>
            </DetailList>

            {inspected.item.definition ? (
              <div className="overflow-hidden rounded-[0.75rem] border border-border bg-canvas/40">
                <div className="border-b border-border px-3.5 py-2 text-[11px] font-medium tracking-wide text-muted uppercase">
                  SQL Definition
                </div>
                <pre className="max-h-[420px] overflow-auto p-3.5 font-mono text-[12px] leading-relaxed text-fg">
                  <code>{inspected.item.definition}</code>
                </pre>
              </div>
            ) : null}
          </div>
        ) : inspected?.kind === 'trigger' ? (
          <DetailList>
            <DetailRow label="Trigger name">
              <span className="font-mono font-medium">
                {inspected.item.name}
              </span>
            </DetailRow>
            <DetailRow label="Table">
              <span className="font-mono">
                {inspected.item.schema}.{inspected.item.table}
              </span>
            </DetailRow>
            <DetailRow label="Status">
              <Badge variant={inspected.item.enabled ? 'solid' : 'danger'}>
                {inspected.item.enabled ? 'ENABLED' : 'DISABLED'}
              </Badge>
            </DetailRow>
            <DetailRow label="Timing & Events">
              <Badge variant="outline">
                {inspected.item.timing} {inspected.item.events.join(' / ')}
              </Badge>
            </DetailRow>
            <DetailRow label="Function">
              <span className="font-mono">{inspected.item.functionName}()</span>
            </DetailRow>
          </DetailList>
        ) : null}
      </ItemDrawer>

      {/* Create Trigger Drawer */}
      <ItemDrawer
        open={trigDrawerOpen}
        onClose={closeAll}
        title="New trigger"
        size="md"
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
            <Button type="submit" form="create-trigger-form" disabled={busy}>
              {busy ? 'Creating…' : 'Create trigger'}
            </Button>
          </>
        }
      >
        <form
          id="create-trigger-form"
          onSubmit={e => void handleCreateTrigger(e)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-medium text-muted">
              Trigger name
            </label>
            <Input
              required
              value={trigName}
              onChange={e => setTrigName(e.target.value)}
              placeholder="set_updated_at"
              className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-medium text-muted">
                Table schema
              </label>
              <Input
                required
                value={trigSchema}
                onChange={e => setTrigSchema(e.target.value)}
                className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-medium text-muted">
                Table
              </label>
              <Input
                required
                value={trigTable}
                onChange={e => setTrigTable(e.target.value)}
                placeholder="users"
                className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-medium text-muted">
                Timing
              </label>
              <select
                value={trigTiming}
                onChange={e => setTrigTiming(e.target.value)}
                className="h-9 rounded-[0.75rem] border border-border bg-canvas px-3 font-mono text-[16px] text-fg outline-none sm:text-[13px]"
              >
                <option value="BEFORE">BEFORE</option>
                <option value="AFTER">AFTER</option>
                <option value="INSTEAD OF">INSTEAD OF</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-medium text-muted">
                For each
              </label>
              <select
                value={trigForEach}
                onChange={e =>
                  setTrigForEach(e.target.value as 'ROW' | 'STATEMENT')
                }
                className="h-9 rounded-[0.75rem] border border-border bg-canvas px-3 font-mono text-[16px] text-fg outline-none sm:text-[13px]"
              >
                <option value="ROW">ROW</option>
                <option value="STATEMENT">STATEMENT</option>
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-[12px] font-medium text-muted">Events</span>
            <div className="grid grid-cols-2 gap-2">
              {TRIGGER_EVENTS.map(ev => (
                <label
                  key={ev}
                  className="flex cursor-pointer items-center gap-2 rounded-[0.625rem] border border-border bg-canvas px-3 py-2 font-mono text-[12px] text-fg"
                >
                  <input
                    type="checkbox"
                    checked={trigEvents.includes(ev)}
                    onChange={e =>
                      setTrigEvents(prev =>
                        e.target.checked
                          ? [...prev, ev]
                          : prev.filter(x => x !== ev)
                      )
                    }
                    className="size-3.5 rounded accent-fg"
                  />
                  {ev}
                </label>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-medium text-muted">
                Function schema
              </label>
              <Input
                required
                value={trigFnSchema}
                onChange={e => setTrigFnSchema(e.target.value)}
                className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-medium text-muted">
                Function name
              </label>
              <Input
                required
                value={trigFnName}
                onChange={e => setTrigFnName(e.target.value)}
                placeholder="touch_updated_at"
                className="h-9 bg-canvas font-mono text-[16px] sm:text-[13px]"
              />
            </div>
          </div>
        </form>
      </ItemDrawer>
    </div>
  )
}
