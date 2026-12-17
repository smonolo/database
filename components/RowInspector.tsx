'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  KeyRound,
  Link2,
  Pencil,
  Trash2,
  X,
} from 'lucide-react'
import { deleteRowAction, updateRowAction } from '@/app/actions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ColumnInfo, RelationType } from '@/lib/types'
import { cn } from '@/lib/utils'

type RowInspectorProps = {
  rows: Record<string, unknown>[]
  selectedIndex: number | null
  columns: ColumnInfo[]
  schema: string
  table: string
  relationType: RelationType
  onClose: () => void
  onSelectIndex: (index: number) => void
}

type EditField = {
  isNull: boolean
  text: string
}

function formatCopyValue(value: unknown): string {
  if (value === null || value === undefined) return 'null'
  if (typeof value === 'object') return JSON.stringify(value, null, 2)
  return String(value)
}

function toEditState(
  row: Record<string, unknown>,
  columns: ColumnInfo[]
): Record<string, EditField> {
  const out: Record<string, EditField> = {}
  for (const col of columns) {
    const val = row[col.name]
    if (val === null || val === undefined) {
      out[col.name] = { isNull: true, text: '' }
    } else if (typeof val === 'object') {
      out[col.name] = { isNull: false, text: JSON.stringify(val, null, 2) }
    } else {
      out[col.name] = { isNull: false, text: String(val) }
    }
  }
  return out
}

function isMultilineType(col: ColumnInfo): boolean {
  return (
    col.udtName === 'json' || col.udtName === 'jsonb' || col.udtName === 'text'
  )
}

export function RowInspector({
  rows,
  selectedIndex,
  columns,
  schema,
  table,
  relationType,
  onClose,
  onSelectIndex,
}: RowInspectorProps) {
  const router = useRouter()
  const [mode, setMode] = useState<'fields' | 'json'>('fields')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [editFields, setEditFields] = useState<Record<string, EditField>>({})
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const row = selectedIndex !== null ? rows[selectedIndex] : null
  const pkColumns = columns.filter(c => c.isPrimaryKey)
  const canMutate = relationType === 'table' && pkColumns.length > 0

  useEffect(() => {
    setEditing(false)
    setConfirmDelete(false)
    setActionError(null)
  }, [selectedIndex, schema, table])

  useEffect(() => {
    if (selectedIndex === null) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        if (editing) {
          setEditing(false)
          setActionError(null)
        } else {
          onClose()
        }
      }
      if (!editing && !confirmDelete) {
        if (e.key === 'ArrowUp' && selectedIndex > 0) {
          onSelectIndex(selectedIndex - 1)
        }
        if (e.key === 'ArrowDown' && selectedIndex < rows.length - 1) {
          onSelectIndex(selectedIndex + 1)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    selectedIndex,
    rows.length,
    editing,
    confirmDelete,
    busy,
    onClose,
    onSelectIndex,
  ])

  if (selectedIndex === null || !row) return null

  const getPrimaryKey = (): Record<string, unknown> => {
    const pk: Record<string, unknown> = {}
    for (const col of pkColumns) {
      pk[col.name] = row[col.name]
    }
    return pk
  }

  const startEditing = () => {
    setEditFields(toEditState(row, columns))
    setConfirmDelete(false)
    setActionError(null)
    setEditing(true)
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setActionError(null)

    const initial = toEditState(row, columns)
    const changes: Record<string, unknown> = {}

    for (const col of columns) {
      const next = editFields[col.name]
      const prev = initial[col.name]
      if (!next || !prev) continue
      if (next.isNull !== prev.isNull || next.text !== prev.text) {
        changes[col.name] = next.isNull ? null : next.text
      }
    }

    if (Object.keys(changes).length === 0) {
      setBusy(false)
      setEditing(false)
      return
    }

    const res = await updateRowAction({
      schema,
      table,
      primaryKey: getPrimaryKey(),
      changes,
    })
    setBusy(false)

    if (!res.ok) {
      setActionError(res.error)
      return
    }

    setEditing(false)
    router.refresh()
  }

  const handleDelete = async () => {
    setBusy(true)
    setActionError(null)

    const res = await deleteRowAction({
      schema,
      table,
      primaryKey: getPrimaryKey(),
    })
    setBusy(false)

    if (!res.ok) {
      setActionError(res.error)
      return
    }

    setConfirmDelete(false)
    onClose()
    router.refresh()
  }

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      window.setTimeout(() => {
        setCopiedKey(prev => (prev === key ? null : prev))
      }, 1500)
    } catch {}
  }

  const colMap = new Map(columns.map(c => [c.name, c]))
  const entries =
    columns.length > 0
      ? columns.map(c => [c.name, row[c.name]] as const)
      : Object.entries(row)

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px] dark:bg-black/80"
        onClick={() => {
          if (!busy) onClose()
        }}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editing ? 'Edit item' : 'Item details'}
        className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-border bg-surface pt-[env(safe-area-inset-top)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-[14px] font-semibold text-fg">
              {editing ? 'Edit item' : 'Item details'}
            </h2>
            <p className="truncate font-mono text-[12px] text-muted">
              {schema}.{table} · Row {selectedIndex + 1} of {rows.length}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {!editing ? (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Previous row"
                  disabled={selectedIndex <= 0 || busy}
                  onClick={() => onSelectIndex(selectedIndex - 1)}
                >
                  <ChevronLeft className="size-4" strokeWidth={1.75} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Next row"
                  disabled={selectedIndex >= rows.length - 1 || busy}
                  onClick={() => onSelectIndex(selectedIndex + 1)}
                >
                  <ChevronRight className="size-4" strokeWidth={1.75} />
                </Button>
              </>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close inspector"
              disabled={busy}
              onClick={onClose}
            >
              <X className="size-4" strokeWidth={1.75} />
            </Button>
          </div>
        </div>

        {!editing ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <div
              className="grid grid-cols-2 gap-1 rounded-[0.625rem] bg-surface-muted p-0.5"
              role="tablist"
              aria-label="Inspector view mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'fields'}
                onClick={() => setMode('fields')}
                className={cn(
                  'h-7 rounded-[0.5rem] px-3 text-[12px] font-medium transition-opacity',
                  mode === 'fields'
                    ? 'bg-fg text-fg-inverse'
                    : 'text-muted hover:text-fg'
                )}
              >
                Fields
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'json'}
                onClick={() => setMode('json')}
                className={cn(
                  'h-7 rounded-[0.5rem] px-3 text-[12px] font-medium transition-opacity',
                  mode === 'json'
                    ? 'bg-fg text-fg-inverse'
                    : 'text-muted hover:text-fg'
                )}
              >
                JSON
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="xs"
                className="h-8 sm:h-7"
                onClick={() =>
                  void copyText('__all__', JSON.stringify(row, null, 2))
                }
              >
                {copiedKey === '__all__' ? (
                  <>
                    <Check className="size-3.5" strokeWidth={1.75} />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" strokeWidth={1.75} />
                    Copy
                  </>
                )}
              </Button>
              {canMutate ? (
                <>
                  <Button
                    variant="outline"
                    size="xs"
                    className="h-8 sm:h-7"
                    disabled={busy}
                    onClick={startEditing}
                  >
                    <Pencil className="size-3" strokeWidth={1.75} />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted hover:text-danger sm:h-7 sm:w-7"
                    aria-label="Delete row"
                    title="Delete row"
                    disabled={busy}
                    onClick={() => {
                      setConfirmDelete(v => !v)
                      setActionError(null)
                    }}
                  >
                    <Trash2 className="size-3.5" strokeWidth={1.75} />
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        ) : null}

        {confirmDelete && !editing ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-danger/25 bg-danger-bg px-4 py-2.5 text-[12.5px] text-danger">
            <span className="font-medium">Delete this row permanently?</span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="xs"
                className="h-8 sm:h-7"
                disabled={busy}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="xs"
                className="h-8 sm:h-7"
                disabled={busy}
                onClick={() => void handleDelete()}
              >
                {busy ? 'Deleting…' : 'Delete'}
              </Button>
            </div>
          </div>
        ) : null}

        {actionError ? (
          <div className="mx-4 mt-3 flex items-start gap-2 rounded-[0.75rem] border border-danger/25 bg-danger-bg px-3.5 py-2.5 text-[12.5px] text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span className="font-mono break-words">{actionError}</span>
          </div>
        ) : null}

        {editing ? (
          <form
            onSubmit={e => void handleSave(e)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="flex-1 overflow-y-auto overscroll-contain p-4">
              <div className="flex flex-col gap-4">
                {columns.map(col => {
                  const f = editFields[col.name] ?? { isNull: false, text: '' }
                  return (
                    <div key={col.name} className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <label
                          htmlFor={`edit-${col.name}`}
                          className="flex min-w-0 items-center gap-1.5"
                        >
                          <span className="truncate font-mono text-[12.5px] font-semibold text-fg">
                            {col.name}
                          </span>
                          {col.isPrimaryKey ? (
                            <Badge
                              variant="solid"
                              className="gap-0.5 text-[10px]"
                            >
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
                        </label>

                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] text-muted">
                            {col.dataType}
                          </span>
                          {col.isNullable ? (
                            <button
                              type="button"
                              onClick={() =>
                                setEditFields(prev => ({
                                  ...prev,
                                  [col.name]: {
                                    isNull: !f.isNull,
                                    text: f.isNull ? f.text : '',
                                  },
                                }))
                              }
                              className={cn(
                                'rounded px-1.5 py-0.5 font-mono text-[10.5px] transition-colors',
                                f.isNull
                                  ? 'bg-fg text-fg-inverse'
                                  : 'bg-surface-muted text-muted hover:text-fg'
                              )}
                            >
                              NULL
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {col.udtName === 'bool' ? (
                        <select
                          id={`edit-${col.name}`}
                          value={f.isNull ? '__null__' : f.text}
                          onChange={e => {
                            const val = e.target.value
                            setEditFields(prev => ({
                              ...prev,
                              [col.name]:
                                val === '__null__'
                                  ? { isNull: true, text: '' }
                                  : { isNull: false, text: val },
                            }))
                          }}
                          className="h-9 w-full rounded-[0.75rem] border border-border bg-canvas px-3 font-mono text-[16px] text-fg outline-none focus-visible:border-border-strong sm:text-[13px]"
                        >
                          {col.isNullable ? (
                            <option value="__null__">NULL</option>
                          ) : null}
                          <option value="true">true</option>
                          <option value="false">false</option>
                        </select>
                      ) : isMultilineType(col) ? (
                        <textarea
                          id={`edit-${col.name}`}
                          rows={col.udtName === 'text' ? 3 : 4}
                          value={f.isNull ? '' : f.text}
                          placeholder={f.isNull ? 'NULL' : ''}
                          onChange={e =>
                            setEditFields(prev => ({
                              ...prev,
                              [col.name]: {
                                isNull: false,
                                text: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-[0.75rem] border border-border bg-canvas px-3 py-2 font-mono text-[16px] text-fg outline-none placeholder:text-placeholder focus-visible:border-border-strong sm:text-[12.5px]"
                        />
                      ) : (
                        <Input
                          id={`edit-${col.name}`}
                          value={f.isNull ? '' : f.text}
                          placeholder={f.isNull ? 'NULL' : ''}
                          onChange={e =>
                            setEditFields(prev => ({
                              ...prev,
                              [col.name]: {
                                isNull: false,
                                text: e.target.value,
                              },
                            }))
                          }
                          className="h-9 bg-canvas font-mono text-[16px] sm:text-[12.5px]"
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setEditing(false)
                  setActionError(null)
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex-1 overflow-y-auto overscroll-contain p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            {relationType === 'table' && pkColumns.length === 0 ? (
              <p className="mb-3 rounded-[0.625rem] border border-border bg-canvas px-3 py-2 text-[12px] text-muted">
                Read-only: editing and deleting rows requires a primary key.
              </p>
            ) : null}

            {mode === 'json' ? (
              <pre className="overflow-x-auto rounded-[0.75rem] border border-border bg-canvas p-4 font-mono text-[12px] leading-relaxed text-fg">
                {JSON.stringify(row, null, 2)}
              </pre>
            ) : (
              <div className="divide-y divide-border overflow-hidden rounded-[0.75rem] border border-border bg-canvas/40">
                {entries.map(([key, value]) => {
                  const col = colMap.get(key)
                  const isNull = value === null || value === undefined
                  const isObj = !isNull && typeof value === 'object'

                  return (
                    <div key={key} className="flex flex-col gap-1.5 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate font-mono text-[12.5px] font-semibold text-fg">
                            {key}
                          </span>
                          {col?.isPrimaryKey ? (
                            <Badge
                              variant="solid"
                              className="gap-0.5 text-[10px]"
                            >
                              <KeyRound className="size-2.5" />
                              PK
                            </Badge>
                          ) : null}
                          {col?.foreignKey ? (
                            <Badge
                              variant="outline"
                              className="gap-0.5 text-[10px]"
                            >
                              <Link2 className="size-2.5" />
                              FK
                            </Badge>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {col ? (
                            <span className="font-mono text-[11px] text-muted">
                              {col.dataType}
                            </span>
                          ) : null}
                          <button
                            type="button"
                            aria-label={`Copy ${key}`}
                            title="Copy value"
                            onClick={() =>
                              void copyText(key, formatCopyValue(value))
                            }
                            className="rounded p-1 text-muted transition-colors hover:bg-surface-muted hover:text-fg"
                          >
                            {copiedKey === key ? (
                              <Check className="size-3" strokeWidth={2} />
                            ) : (
                              <Copy className="size-3" strokeWidth={1.75} />
                            )}
                          </button>
                        </div>
                      </div>

                      {isNull ? (
                        <div>
                          <span className="inline-flex rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-muted italic">
                            NULL
                          </span>
                        </div>
                      ) : isObj ? (
                        <pre className="max-h-60 overflow-auto rounded-[0.5rem] border border-border bg-surface p-2.5 font-mono text-[12px] leading-relaxed text-fg">
                          {JSON.stringify(value, null, 2)}
                        </pre>
                      ) : typeof value === 'boolean' ? (
                        <div>
                          <Badge
                            variant={value ? 'default' : 'muted'}
                            className="font-mono"
                          >
                            {String(value)}
                          </Badge>
                        </div>
                      ) : (
                        <div className="font-mono text-[12.5px] leading-relaxed break-all whitespace-pre-wrap text-fg">
                          {String(value)}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
