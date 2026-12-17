'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, KeyRound, Link2, X } from 'lucide-react'
import { createRowAction } from '@/app/actions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ColumnInfo } from '@/lib/types'
import { cn } from '@/lib/utils'

type FieldMode = 'default' | 'null' | 'value'

type FieldState = {
  mode: FieldMode
  text: string
}

type RowFormDrawerProps = {
  open: boolean
  schema: string
  table: string
  columns: ColumnInfo[]
  onClose: () => void
}

function buildInitialState(columns: ColumnInfo[]): Record<string, FieldState> {
  const state: Record<string, FieldState> = {}
  for (const col of columns) {
    if (col.defaultValue !== null) {
      state[col.name] = { mode: 'default', text: '' }
    } else if (col.isNullable) {
      state[col.name] = { mode: 'null', text: '' }
    } else {
      state[col.name] = { mode: 'value', text: '' }
    }
  }
  return state
}

function isMultilineType(col: ColumnInfo): boolean {
  return (
    col.udtName === 'json' || col.udtName === 'jsonb' || col.udtName === 'text'
  )
}

export function RowFormDrawer({
  open,
  schema,
  table,
  columns,
  onClose,
}: RowFormDrawerProps) {
  const router = useRouter()
  const [fields, setFields] = useState<Record<string, FieldState>>(() =>
    buildInitialState(columns)
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setFields(buildInitialState(columns))
    setError(null)
  }, [open, columns])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, submitting, onClose])

  if (!open) return null

  const updateField = (name: string, next: FieldState) => {
    setFields(prev => ({ ...prev, [name]: next }))
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)

    const values: Record<string, unknown> = {}
    for (const col of columns) {
      const f = fields[col.name]
      if (!f || f.mode === 'default') continue
      if (f.mode === 'null') {
        values[col.name] = null
      } else {
        values[col.name] = f.text
      }
    }

    const res = await createRowAction({ schema, table, values })
    setSubmitting(false)

    if (!res.ok) {
      setError(res.error)
      return
    }

    onClose()
    router.refresh()
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px] dark:bg-black/80"
        onClick={() => {
          if (!submitting) onClose()
        }}
        aria-hidden="true"
      />
      <form
        onSubmit={e => void handleSubmit(e)}
        role="dialog"
        aria-modal="true"
        aria-label="Create item"
        className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-border bg-surface pt-[env(safe-area-inset-top)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-[14px] font-semibold text-fg">
              New item
            </h2>
            <p className="truncate font-mono text-[12px] text-muted">
              {schema}.{table}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close"
            disabled={submitting}
            onClick={onClose}
          >
            <X className="size-4" strokeWidth={1.75} />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-4">
          {error ? (
            <div className="mb-4 flex items-start gap-2 rounded-[0.75rem] border border-danger/25 bg-danger-bg px-3.5 py-2.5 text-[12.5px] text-danger">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span className="font-mono break-words">{error}</span>
            </div>
          ) : null}

          <div className="flex flex-col gap-4">
            {columns.map(col => {
              const f = fields[col.name] ?? { mode: 'value', text: '' }
              const isRequired = !col.isNullable && col.defaultValue === null

              return (
                <div key={col.name} className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label
                      htmlFor={`new-${col.name}`}
                      className="flex min-w-0 items-center gap-1.5"
                    >
                      <span className="truncate font-mono text-[12.5px] font-semibold text-fg">
                        {col.name}
                      </span>
                      {isRequired ? (
                        <span className="text-[12px] text-danger">*</span>
                      ) : null}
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
                    </label>

                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] text-muted">
                        {col.dataType}
                      </span>
                      {col.defaultValue !== null ? (
                        <button
                          type="button"
                          onClick={() =>
                            updateField(col.name, {
                              mode: f.mode === 'default' ? 'value' : 'default',
                              text: '',
                            })
                          }
                          className={cn(
                            'rounded px-1.5 py-0.5 font-mono text-[10.5px] transition-colors',
                            f.mode === 'default'
                              ? 'bg-fg text-fg-inverse'
                              : 'bg-surface-muted text-muted hover:text-fg'
                          )}
                        >
                          DEFAULT
                        </button>
                      ) : null}
                      {col.isNullable ? (
                        <button
                          type="button"
                          onClick={() =>
                            updateField(col.name, {
                              mode: f.mode === 'null' ? 'value' : 'null',
                              text: '',
                            })
                          }
                          className={cn(
                            'rounded px-1.5 py-0.5 font-mono text-[10.5px] transition-colors',
                            f.mode === 'null'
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
                      id={`new-${col.name}`}
                      value={
                        f.mode === 'default'
                          ? '__default__'
                          : f.mode === 'null'
                            ? '__null__'
                            : f.text
                      }
                      onChange={e => {
                        const val = e.target.value
                        if (val === '__default__') {
                          updateField(col.name, { mode: 'default', text: '' })
                        } else if (val === '__null__') {
                          updateField(col.name, { mode: 'null', text: '' })
                        } else {
                          updateField(col.name, { mode: 'value', text: val })
                        }
                      }}
                      className="h-9 w-full rounded-[0.75rem] border border-border bg-canvas px-3 font-mono text-[16px] text-fg outline-none focus-visible:border-border-strong sm:text-[13px]"
                    >
                      {col.defaultValue !== null ? (
                        <option value="__default__">
                          Default ({col.defaultValue})
                        </option>
                      ) : null}
                      {col.isNullable ? (
                        <option value="__null__">NULL</option>
                      ) : null}
                      <option value="">Select boolean…</option>
                      <option value="true">true</option>
                      <option value="false">false</option>
                    </select>
                  ) : isMultilineType(col) ? (
                    <textarea
                      id={`new-${col.name}`}
                      rows={col.udtName === 'text' ? 2 : 3}
                      value={f.mode === 'value' ? f.text : ''}
                      placeholder={
                        f.mode === 'default'
                          ? `Default: ${col.defaultValue}`
                          : f.mode === 'null'
                            ? 'NULL'
                            : col.udtName.startsWith('json')
                              ? '{}'
                              : ''
                      }
                      required={isRequired && f.mode === 'value'}
                      onChange={e =>
                        updateField(col.name, {
                          mode: 'value',
                          text: e.target.value,
                        })
                      }
                      className="w-full rounded-[0.75rem] border border-border bg-canvas px-3 py-2 font-mono text-[16px] text-fg outline-none placeholder:text-placeholder focus-visible:border-border-strong sm:text-[12.5px]"
                    />
                  ) : (
                    <Input
                      id={`new-${col.name}`}
                      value={f.mode === 'value' ? f.text : ''}
                      placeholder={
                        f.mode === 'default'
                          ? `Default: ${col.defaultValue}`
                          : f.mode === 'null'
                            ? 'NULL'
                            : ''
                      }
                      required={isRequired && f.mode === 'value'}
                      onChange={e =>
                        updateField(col.name, {
                          mode: 'value',
                          text: e.target.value,
                        })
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
            disabled={submitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Creating…' : 'Create item'}
          </Button>
        </div>
      </form>
    </div>
  )
}
