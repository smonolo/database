'use client'

import * as React from 'react'
import { Check, Copy, Terminal } from 'lucide-react'

type Block =
  | { type: 'code'; lang: string; content: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'p'; lines: string[] }

function parseBlocks(text: string): Block[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const blocks: Block[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim().toLowerCase()
      const codeLines: string[] = []
      i += 1
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i += 1
      }
      if (i < lines.length) i += 1 // skip closing ```
      blocks.push({ type: 'code', lang, content: codeLines.join('\n') })
      continue
    }

    // Blank line
    if (line.trim() === '') {
      i += 1
      continue
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ''))
        i += 1
      }
      blocks.push({ type: 'ul', items })
      continue
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''))
        i += 1
      }
      blocks.push({ type: 'ol', items })
      continue
    }

    // Paragraph (strip leading # heading markers into bold/plain text)
    const pLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      const cleaned = lines[i].replace(/^#{1,6}\s+/, '')
      pLines.push(cleaned)
      i += 1
    }
    if (pLines.length > 0) {
      blocks.push({ type: 'p', lines: pLines })
    }
  }

  return blocks
}

const INLINE_RE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  let key = 0

  INLINE_RE.lastIndex = 0
  while ((match = INLINE_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }

    const token = match[0]
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key++}
          className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[12px] break-all text-fg sm:break-normal"
        >
          {token.slice(1, -1)}
        </code>
      )
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-semibold text-fg">
          {token.slice(2, -2)}
        </strong>
      )
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>
      )
    }

    lastIndex = match.index + token.length
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }

  return nodes
}

const SQL_LANGS = new Set(['sql', 'postgresql', 'postgres', 'pgsql'])

function CodeBlock({
  lang,
  content,
  onOpenSql,
}: {
  lang: string
  content: string
  onOpenSql?: (sql: string) => void
}) {
  const [copied, setCopied] = React.useState(false)
  const isSql = SQL_LANGS.has(lang)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {}
  }

  if (isSql && onOpenSql) {
    return (
      <div className="overflow-hidden rounded-[0.5rem] border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-border bg-surface-muted/60 px-2.5 py-1.5">
          <span className="font-mono text-[10.5px] font-medium tracking-wider text-muted uppercase">
            SQL
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex h-6 items-center gap-1 rounded-[0.375rem] border border-border bg-surface px-2 text-[11px] font-medium text-muted transition-colors hover:border-border-strong hover:text-fg"
            >
              {copied ? (
                <>
                  <Check className="size-3" strokeWidth={2} />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="size-3" strokeWidth={1.75} />
                  Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onOpenSql(content)}
              className="inline-flex h-6 items-center gap-1 rounded-[0.375rem] bg-fg px-2 text-[11px] font-medium text-fg-inverse transition-opacity hover:opacity-90"
            >
              <Terminal className="size-3" strokeWidth={1.75} />
              Open in SQL Console
            </button>
          </div>
        </div>
        <pre className="overflow-x-auto p-2.5 font-mono text-[12px] leading-relaxed text-fg">
          <code>{content}</code>
        </pre>
      </div>
    )
  }

  return (
    <pre className="overflow-x-auto rounded-[0.5rem] border border-border bg-surface p-2.5 font-mono text-[12px] leading-relaxed text-fg">
      <code>{content}</code>
    </pre>
  )
}

export function BasicMarkdown({
  content,
  onOpenSql,
}: {
  content: string
  onOpenSql?: (sql: string) => void
}) {
  const blocks = parseBlocks(content)

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          return (
            <CodeBlock
              key={idx}
              lang={block.lang}
              content={block.content}
              onOpenSql={onOpenSql}
            />
          )
        }

        if (block.type === 'ul') {
          return (
            <ul key={idx} className="flex list-disc flex-col gap-1 pl-4">
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item)}</li>
              ))}
            </ul>
          )
        }

        if (block.type === 'ol') {
          return (
            <ol key={idx} className="flex list-decimal flex-col gap-1 pl-4">
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item)}</li>
              ))}
            </ol>
          )
        }

        return (
          <p key={idx} className="leading-relaxed">
            {block.lines.map((line, i) => (
              <React.Fragment key={i}>
                {i > 0 ? <br /> : null}
                {renderInline(line)}
              </React.Fragment>
            ))}
          </p>
        )
      })}
    </div>
  )
}
