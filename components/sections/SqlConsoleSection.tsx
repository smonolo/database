'use client'

import { useCallback, useEffect, useState, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  History,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { executeSqlAction } from '@/app/actions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { downloadTextFile, toCsv } from '@/lib/export'
import {
  consumePendingSqlDraft,
  createSqlTab,
  readSqlTabs,
  SQL_DRAFT_EVENT,
  writeSqlTabs,
  type PendingSqlDraft,
  type SqlTab,
} from '@/lib/sql-tabs'
import type { SqlExecutionResult } from '@/lib/types'
import { cn, formatNumber } from '@/lib/utils'

const HISTORY_KEY = 'pg-explorer-sql-history'
const MAX_HISTORY = 10
const DDL_COMMANDS = new Set([
  'CREATE',
  'ALTER',
  'DROP',
  'TRUNCATE',
  'GRANT',
  'REVOKE',
])

function readHistory(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed
          .filter((x): x is string => typeof x === 'string')
          .slice(0, MAX_HISTORY)
      : []
  } catch {
    return []
  }
}

function writeHistory(items: string[]): void {
  try {
    window.localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify(items.slice(0, MAX_HISTORY))
    )
  } catch {}
}

function renderCell(value: unknown) {
  if (value === null || value === undefined) {
    return (
      <span className="inline-flex rounded bg-surface-muted/80 px-1.5 py-0.5 font-mono text-[11px] text-muted italic">
        NULL
      </span>
    )
  }
  if (typeof value === 'boolean') {
    return (
      <Badge variant={value ? 'default' : 'muted'} className="font-mono">
        {String(value)}
      </Badge>
    )
  }
  if (typeof value === 'object') {
    return (
      <span className="block max-w-[260px] truncate font-mono text-[12px] text-muted">
        {JSON.stringify(value)}
      </span>
    )
  }
  return (
    <span className="block max-w-[260px] truncate font-mono text-[12.5px] text-fg">
      {String(value)}
    </span>
  )
}

const DEFAULT_TAB: SqlTab = {
  id: 'tab-default',
  title: 'Query 1',
  sql: 'SELECT now();',
}

export function SqlConsoleSection() {
  const router = useRouter()
  const [tabs, setTabs] = useState<SqlTab[]>([DEFAULT_TAB])
  const [activeTabId, setActiveTabId] = useState<string>(DEFAULT_TAB.id)
  const [hydrated, setHydrated] = useState(false)
  const [runningTabId, setRunningTabId] = useState<string | null>(null)
  const [resultsByTab, setResultsByTab] = useState<
    Record<string, SqlExecutionResult>
  >({})
  const [history, setHistory] = useState<string[]>([])
  const [showHistory, setShowHistory] = useState(false)

  const appendDraftTab = useCallback((draft: PendingSqlDraft) => {
    const newTab = createSqlTab(draft.title || 'AI Draft', draft.sql)
    setTabs(prev => [...prev, newTab])
    setActiveTabId(newTab.id)
  }, [])

  useEffect(() => {
    const saved = readSqlTabs()
    const pending = consumePendingSqlDraft()
    const initial = saved.length > 0 ? saved : [DEFAULT_TAB]

    if (pending) {
      const draftTab = createSqlTab(pending.title, pending.sql)
      setTabs([...initial, draftTab])
      setActiveTabId(draftTab.id)
    } else {
      setTabs(initial)
      setActiveTabId(initial[0].id)
    }

    setHistory(readHistory())
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    writeSqlTabs(tabs)
  }, [tabs, hydrated])

  useEffect(() => {
    const onDraft = (e: Event) => {
      const pending = consumePendingSqlDraft()
      const detail = (e as CustomEvent<PendingSqlDraft>).detail
      const draft = pending ?? detail
      if (draft?.sql) {
        appendDraftTab(draft)
      }
    }
    window.addEventListener(SQL_DRAFT_EVENT, onDraft)
    return () => window.removeEventListener(SQL_DRAFT_EVENT, onDraft)
  }, [appendDraftTab])

  const activeTab = tabs.find(t => t.id === activeTabId) ?? tabs[0]
  const sql = activeTab?.sql ?? ''
  const result = activeTab ? (resultsByTab[activeTab.id] ?? null) : null
  const running = runningTabId !== null

  const updateActiveSql = (nextSql: string) => {
    if (!activeTab) return
    setTabs(prev =>
      prev.map(t => (t.id === activeTab.id ? { ...t, sql: nextSql } : t))
    )
  }

  const addNewTab = () => {
    const nextNum = tabs.length + 1
    const newTab = createSqlTab(`Query ${nextNum}`, '')
    setTabs(prev => [...prev, newTab])
    setActiveTabId(newTab.id)
  }

  const closeTab = (id: string) => {
    if (tabs.length <= 1) {
      setTabs([createSqlTab('Query 1', '')])
      setResultsByTab({})
      return
    }
    const idx = tabs.findIndex(t => t.id === id)
    const remaining = tabs.filter(t => t.id !== id)
    setTabs(remaining)
    setResultsByTab(prev => {
      const copy = { ...prev }
      delete copy[id]
      return copy
    })
    if (activeTabId === id) {
      const fallback = remaining[Math.max(0, idx - 1)] ?? remaining[0]
      setActiveTabId(fallback.id)
    }
  }

  const runQuery = async () => {
    if (!activeTab) return
    const trimmed = activeTab.sql.trim()
    if (!trimmed || running) return

    const tabId = activeTab.id
    setRunningTabId(tabId)
    const res = await executeSqlAction(trimmed)
    setResultsByTab(prev => ({ ...prev, [tabId]: res }))
    setRunningTabId(null)

    const nextHistory = [
      trimmed,
      ...history.filter(item => item !== trimmed),
    ].slice(0, MAX_HISTORY)
    setHistory(nextHistory)
    writeHistory(nextHistory)

    if (res.ok && DDL_COMMANDS.has(res.command.toUpperCase())) {
      router.refresh()
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      void runQuery()
    }
  }

  const handleExportCsv = () => {
    if (!result?.ok || result.columns.length === 0) return
    downloadTextFile(
      `query-result-${Date.now()}.csv`,
      toCsv(result.columns, result.rows),
      'text/csv;charset=utf-8'
    )
  }

  const handleExportJson = () => {
    if (!result?.ok) return
    downloadTextFile(
      `query-result-${Date.now()}.json`,
      JSON.stringify(result.rows, null, 2),
      'application/json;charset=utf-8'
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5">
      {/* Editor card */}
      <section className="flex flex-col overflow-hidden rounded-[1rem] border border-border bg-surface">
        {/* Multi-editor tab bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-canvas/50 px-2 py-1.5 sm:flex-nowrap">
          <div
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
            role="tablist"
            aria-label="SQL query editors"
          >
            {tabs.map(tab => {
              const isActive = tab.id === activeTab?.id
              return (
                <div
                  key={tab.id}
                  role="tab"
                  aria-selected={isActive}
                  className={cn(
                    'group flex h-9 shrink-0 items-center gap-1 rounded-[0.5rem] pr-1 pl-2.5 text-[12px] transition-colors sm:h-8',
                    isActive
                      ? 'bg-surface-muted font-medium text-fg'
                      : 'text-muted hover:bg-surface-hover hover:text-fg'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setActiveTabId(tab.id)}
                    className="max-w-[140px] truncate py-1 text-left"
                  >
                    {tab.title}
                  </button>
                  {tabs.length > 1 ? (
                    <button
                      type="button"
                      aria-label={`Close ${tab.title}`}
                      onClick={e => {
                        e.stopPropagation()
                        closeTab(tab.id)
                      }}
                      className="inline-flex h-6 w-6 items-center justify-center rounded text-muted opacity-75 transition-opacity hover:bg-surface hover:text-fg hover:opacity-100 sm:h-5 sm:w-5"
                    >
                      <X className="size-3" strokeWidth={1.75} />
                    </button>
                  ) : null}
                </div>
              )
            })}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              aria-label="New query editor"
              title="New query editor"
              onClick={addNewTab}
            >
              <Plus className="size-3.5" strokeWidth={2} />
            </Button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {history.length > 0 ? (
              <Button
                variant="outline"
                size="xs"
                className="h-8 sm:h-7"
                onClick={() => setShowHistory(v => !v)}
              >
                <History className="size-3.5" strokeWidth={1.75} />
                <span className="hidden sm:inline">History</span>
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="xs"
              className="h-8 sm:h-7"
              disabled={!sql.trim() || running}
              onClick={() => updateActiveSql('')}
            >
              <Trash2 className="size-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Clear</span>
            </Button>
            <Button
              size="sm"
              className="h-8"
              disabled={!sql.trim() || running}
              onClick={() => void runQuery()}
            >
              <Play className="size-3.5 fill-current" />
              {running ? 'Running…' : 'Run'}
            </Button>
          </div>
        </div>

        {showHistory && history.length > 0 ? (
          <div className="max-h-40 divide-y divide-border overflow-y-auto border-b border-border bg-canvas/60">
            {history.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  updateActiveSql(item)
                  setShowHistory(false)
                }}
                className="block w-full truncate px-4 py-2 text-left font-mono text-[12px] text-muted transition-colors hover:bg-surface-hover hover:text-fg"
              >
                {item}
              </button>
            ))}
          </div>
        ) : null}

        <textarea
          value={sql}
          onChange={e => updateActiveSql(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={6}
          spellCheck={false}
          placeholder="Write one or more PostgreSQL queries… (Cmd/Ctrl + Enter to run)"
          aria-label="SQL query editor"
          className="w-full resize-y bg-canvas/40 p-3.5 font-mono text-[16px] leading-relaxed text-fg outline-none placeholder:text-placeholder sm:p-4 sm:text-[13px]"
        />
      </section>

      {/* Results area */}
      {result ? (
        result.ok ? (
          result.columns.length > 0 ? (
            <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1rem] border border-border bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2 text-[12px] text-muted">
                <div className="flex flex-wrap items-center gap-2 tabular-nums">
                  <Badge variant="muted" className="font-mono text-[10px]">
                    {result.command}
                  </Badge>
                  <span>
                    {formatNumber(result.rows.length)}
                    {result.truncated ? '+' : ''}{' '}
                    {result.rows.length === 1 ? 'row' : 'rows'}
                    {result.truncated ? ' (capped at 500)' : ''}
                  </span>
                  <span className="text-border-strong">·</span>
                  <span className="font-mono text-[11.5px] text-placeholder">
                    {result.durationMs} ms
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="xs"
                    className="h-7"
                    onClick={handleExportCsv}
                  >
                    <Download className="size-3" strokeWidth={1.75} />
                    CSV
                  </Button>
                  <Button
                    variant="outline"
                    size="xs"
                    className="h-7"
                    onClick={handleExportJson}
                  >
                    <Download className="size-3" strokeWidth={1.75} />
                    JSON
                  </Button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-auto overscroll-x-contain">
                <table className="w-full border-collapse text-left">
                  <thead className="sticky top-0 z-10 bg-surface shadow-[0_1px_0_0_var(--border)]">
                    <tr>
                      <th className="w-10 border-r border-border bg-canvas/70 px-2.5 py-2 text-right font-mono text-[11px] font-medium text-placeholder">
                        #
                      </th>
                      {result.columns.map(col => (
                        <th
                          key={col}
                          className="border-r border-border bg-canvas/70 px-3 py-2 font-mono text-[12px] font-semibold text-fg last:border-r-0"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {result.rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={result.columns.length + 1}
                          className="px-4 py-10 text-center text-[13px] text-muted"
                        >
                          Query returned 0 rows.
                        </td>
                      </tr>
                    ) : (
                      result.rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-surface-hover">
                          <td className="border-r border-border px-2.5 py-2 text-right font-mono text-[11px] text-placeholder tabular-nums">
                            {idx + 1}
                          </td>
                          {result.columns.map(col => (
                            <td
                              key={col}
                              className="border-r border-border px-3 py-2 align-middle last:border-r-0"
                            >
                              {renderCell(row[col])}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-[0.875rem] border border-border bg-surface px-4 py-3 text-[13px] text-fg">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="size-4 text-muted"
                  strokeWidth={1.75}
                />
                <span className="font-mono font-medium">{result.command}</span>
                {result.rowCount !== null ? (
                  <span className="text-muted tabular-nums">
                    · {formatNumber(result.rowCount)}{' '}
                    {result.rowCount === 1 ? 'row' : 'rows'} affected
                  </span>
                ) : null}
              </div>
              <span className="font-mono text-[12px] text-placeholder tabular-nums">
                {result.durationMs} ms
              </span>
            </div>
          )
        ) : (
          <div className="flex items-start gap-2.5 rounded-[0.875rem] border border-danger/25 bg-danger-bg px-4 py-3 text-[12.5px] text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="font-mono break-words">{result.error}</div>
              <div className="mt-1 font-mono text-[11px] opacity-75">
                {result.durationMs} ms
              </div>
            </div>
          </div>
        )
      ) : null}
    </div>
  )
}
