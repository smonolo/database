'use client'

import { useEffect, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  KeyRound,
  Link2,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { ColumnInfo } from '@/lib/types'
import { cn } from '@/lib/utils'

type RowInspectorProps = {
  rows: Record<string, unknown>[]
  selectedIndex: number | null
  columns: ColumnInfo[]
  tableName: string
  onClose: () => void
  onSelectIndex: (index: number) => void
}

function formatCopyValue(value: unknown): string {
  if (value === null || value === undefined) return 'null'
  if (typeof value === 'object') return JSON.stringify(value, null, 2)
  return String(value)
}

export function RowInspector({
  rows,
  selectedIndex,
  columns,
  tableName,
  onClose,
  onSelectIndex,
}: RowInspectorProps) {
  const [mode, setMode] = useState<'fields' | 'json'>('fields')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const row = selectedIndex !== null ? rows[selectedIndex] : null

  useEffect(() => {
    if (selectedIndex === null) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowUp' && selectedIndex > 0) {
        onSelectIndex(selectedIndex - 1)
      }
      if (e.key === 'ArrowDown' && selectedIndex < rows.length - 1) {
        onSelectIndex(selectedIndex + 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedIndex, rows.length, onClose, onSelectIndex])

  if (selectedIndex === null || !row) return null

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
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Item inspector"
        className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-border bg-surface pt-[env(safe-area-inset-top)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-[14px] font-semibold text-fg">
              Item details
            </h2>
            <p className="truncate font-mono text-[12px] text-muted">
              {tableName} · Row {selectedIndex + 1} of {rows.length}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous row"
              disabled={selectedIndex <= 0}
              onClick={() => onSelectIndex(selectedIndex - 1)}
            >
              <ChevronLeft className="size-4" strokeWidth={1.75} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next row"
              disabled={selectedIndex >= rows.length - 1}
              onClick={() => onSelectIndex(selectedIndex + 1)}
            >
              <ChevronRight className="size-4" strokeWidth={1.75} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close inspector"
              onClick={onClose}
            >
              <X className="size-4" strokeWidth={1.75} />
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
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

          <Button
            variant="outline"
            size="xs"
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
                Copy JSON
              </>
            )}
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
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
      </div>
    </div>
  )
}
