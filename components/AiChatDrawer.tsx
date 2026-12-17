'use client'

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  ArrowUp,
  Lock,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react'
import { BasicMarkdown } from '@/components/BasicMarkdown'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { deriveSqlTabTitle, queueSqlDraft } from '@/lib/sql-tabs'
import { cn, formatNumber } from '@/lib/utils'

type ChatMeta = {
  model: string
  durationMs: number
  inputTokens: number | null
  outputTokens: number | null
  totalTokens: number | null
  costUsd: number | null
}

type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  meta?: ChatMeta
}

type StreamChunk =
  | { t: 'd'; v: string }
  | {
      t: 'm'
      model: string
      durationMs: number
      inputTokens: number | null
      outputTokens: number | null
      totalTokens: number | null
      costUsd: number | null
    }
  | { t: 'e'; error: string }

type AiChatDrawerProps = {
  open: boolean
  onClose: () => void
  activeSchema: string
  activeTable?: string
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms} ms`
  return `${(ms / 1000).toFixed(1)}s`
}

function formatCost(usd: number): string {
  if (usd <= 0) return '$0.00'
  if (usd < 0.0001) return '<$0.0001'
  if (usd < 0.01) return `$${usd.toFixed(4)}`
  return `$${usd.toFixed(3)}`
}

export function AiChatDrawer({
  open,
  onClose,
  activeSchema,
  activeTable,
}: AiChatDrawerProps) {
  const router = useRouter()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  useEffect(() => {
    if (open && window.matchMedia('(min-width: 640px)').matches) {
      inputRef.current?.focus()
    }
  }, [open])

  useEffect(() => {
    const el = scrollRef.current
    if (el) {
      el.scrollTop = el.scrollHeight
    }
  }, [messages, streaming])

  if (!open) return null

  const suggestions = activeTable
    ? [
        `Describe the structure of ${activeSchema}.${activeTable}`,
        `Show the latest 5 rows of ${activeSchema}.${activeTable}`,
        'How many tables and schemas are in this database?',
      ]
    : [
        'How many schemas and tables are in this database?',
        'Which tables have the most rows?',
        `List all tables in schema ${activeSchema}`,
      ]

  const stopStreaming = () => {
    abortRef.current?.abort()
    abortRef.current = null
    setStreaming(false)
  }

  const sendMessage = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || streaming) return

    setError(null)
    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      content: trimmed,
    }
    const assistantId = `${Date.now()}-a`
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
    }

    const fullHistory = [...messages, userMsg]
    const payloadHistory = fullHistory.slice(-10)
    setMessages([...fullHistory, assistantMsg])
    setInput('')
    setStreaming(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: payloadHistory.map(m => ({
            role: m.role,
            content: m.content,
          })),
          context: {
            schema: activeSchema,
            table: activeTable,
          },
        }),
      })

      if (!res.ok) {
        let msg = `Request failed (${res.status})`
        try {
          const data = (await res.json()) as { error?: string }
          if (data.error) msg = data.error
        } catch {}
        setMessages(prev => prev.filter(m => m.id !== assistantId))
        setError(msg)
        return
      }

      const reader = res.body?.getReader()
      if (!reader) {
        setMessages(prev => prev.filter(m => m.id !== assistantId))
        setError('Empty response stream.')
        return
      }

      const decoder = new TextDecoder()
      let buffer = ''
      let accumulated = ''
      let meta: ChatMeta | undefined

      const processLine = (line: string) => {
        const trimmedLine = line.trim()
        if (!trimmedLine) return
        try {
          const chunk = JSON.parse(trimmedLine) as StreamChunk
          if (chunk.t === 'd') {
            accumulated += chunk.v
            setMessages(prev =>
              prev.map(m =>
                m.id === assistantId ? { ...m, content: accumulated } : m
              )
            )
          } else if (chunk.t === 'm') {
            meta = {
              model: chunk.model,
              durationMs: chunk.durationMs,
              inputTokens: chunk.inputTokens,
              outputTokens: chunk.outputTokens,
              totalTokens: chunk.totalTokens,
              costUsd: chunk.costUsd,
            }
            setMessages(prev =>
              prev.map(m => (m.id === assistantId ? { ...m, meta } : m))
            )
          } else if (chunk.t === 'e') {
            setError(chunk.error)
          }
        } catch {}
      }

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          processLine(line)
        }
      }

      buffer += decoder.decode()
      if (buffer.trim()) {
        processLine(buffer)
      }

      if (!accumulated.trim()) {
        setMessages(prev =>
          prev.map(m =>
            m.id === assistantId
              ? { ...m, content: 'No response returned.', meta }
              : m
          )
        )
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setMessages(prev => prev.filter(m => m.id !== assistantId))
        setError(err instanceof Error ? err.message : 'Failed to send message.')
      }
    } finally {
      abortRef.current = null
      setStreaming(false)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void sendMessage(input)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void sendMessage(input)
    }
  }

  const handleOpenSql = (sql: string) => {
    queueSqlDraft({
      title: deriveSqlTabTitle(sql),
      sql,
    })
    onClose()
    router.push('/sql')
  }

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
        aria-label="AI Assistant"
        className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-border bg-surface pt-[env(safe-area-inset-top)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles className="size-4 shrink-0 text-fg" strokeWidth={1.75} />
            <h2 className="truncate text-[14px] font-semibold text-fg">
              AI Assistant
            </h2>
            <Badge variant="muted" className="gap-1">
              <Lock className="size-2.5" strokeWidth={1.75} />
              Read-only
            </Badge>
          </div>
          <div className="flex items-center gap-1">
            {messages.length > 0 ? (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Clear chat"
                title="Clear chat"
                disabled={streaming}
                onClick={() => {
                  setMessages([])
                  setError(null)
                }}
              >
                <Trash2 className="size-4" strokeWidth={1.75} />
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close AI assistant"
              onClick={onClose}
            >
              <X className="size-4" strokeWidth={1.75} />
            </Button>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto overscroll-contain p-4"
        >
          {messages.length === 0 ? (
            <div className="flex h-full flex-col justify-center gap-4 py-6">
              <div className="flex flex-col gap-1">
                <p className="text-[14px] font-semibold text-fg">
                  Ask anything about your database
                </p>
                <p className="text-[12.5px] leading-relaxed text-muted">
                  Inspect schemas, tables, columns, indexes, and rows in
                  read-only mode. Need to make changes? Ask for a query and open
                  it in the SQL Console.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                {suggestions.map(prompt => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-[0.75rem] border border-border bg-canvas px-3.5 py-2.5 text-left text-[12.5px] text-fg transition-colors hover:border-border-strong hover:bg-surface-hover"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3.5">
              {messages.map((msg, idx) => {
                const isUser = msg.role === 'user'
                const isWaiting =
                  !isUser &&
                  streaming &&
                  idx === messages.length - 1 &&
                  msg.content === ''

                return (
                  <div
                    key={msg.id}
                    className={cn(
                      'flex flex-col gap-1',
                      isUser ? 'items-end' : 'items-start'
                    )}
                  >
                    <div
                      className={cn(
                        'max-w-[92%] min-w-0 rounded-[0.875rem] px-3.5 py-2.5 text-[13px] break-words',
                        isUser
                          ? 'bg-fg whitespace-pre-wrap text-fg-inverse'
                          : 'border border-border bg-canvas text-fg'
                      )}
                    >
                      {isUser ? (
                        msg.content
                      ) : isWaiting ? (
                        <span className="inline-flex items-center gap-2 text-muted">
                          <span className="size-2 animate-pulse rounded-full bg-muted" />
                          Querying database…
                        </span>
                      ) : (
                        <BasicMarkdown
                          content={msg.content}
                          onOpenSql={handleOpenSql}
                        />
                      )}
                    </div>

                    {!isUser && msg.meta ? (
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 px-1 font-mono text-[11px] text-placeholder tabular-nums">
                        <span>{msg.meta.model}</span>
                        <span>·</span>
                        <span>{formatDuration(msg.meta.durationMs)}</span>
                        {msg.meta.totalTokens !== null ? (
                          <>
                            <span>·</span>
                            <span
                              title={
                                msg.meta.inputTokens !== null &&
                                msg.meta.outputTokens !== null
                                  ? `${formatNumber(msg.meta.inputTokens)} input / ${formatNumber(msg.meta.outputTokens)} output`
                                  : undefined
                              }
                            >
                              {formatNumber(msg.meta.totalTokens)} tokens
                            </span>
                          </>
                        ) : null}
                        {msg.meta.costUsd !== null ? (
                          <>
                            <span>·</span>
                            <span>{formatCost(msg.meta.costUsd)}</span>
                          </>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          )}

          {error ? (
            <div className="mt-3 flex items-start gap-2 rounded-[0.75rem] border border-danger/25 bg-danger-bg px-3.5 py-2.5 text-[12.5px] text-danger">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span className="break-words">{error}</span>
            </div>
          ) : null}
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t border-border bg-surface p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <div className="flex items-end gap-2 rounded-[0.875rem] border border-border bg-canvas p-1.5 focus-within:border-border-strong">
            <textarea
              ref={inputRef}
              rows={1}
              enterKeyHint="send"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about schemas, tables, or rows…"
              aria-label="Ask AI about your database"
              disabled={streaming}
              className="max-h-32 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-[16px] text-fg outline-none placeholder:text-placeholder disabled:opacity-50 sm:text-[13px]"
            />
            {streaming ? (
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="h-9 w-9 shrink-0 rounded-[0.625rem]"
                aria-label="Stop generating"
                onClick={stopStreaming}
              >
                <Square className="size-3.5 fill-current" />
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon"
                className="h-9 w-9 shrink-0 rounded-[0.625rem]"
                aria-label="Send message"
                disabled={!input.trim()}
              >
                <ArrowUp className="size-4" strokeWidth={2} />
              </Button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
