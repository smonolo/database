'use client'

import { useEffect } from 'react'
import { Lock, ShieldCheck, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { DatabaseOverview } from '@/lib/types'
import { formatNumber } from '@/lib/utils'

type DatabaseInfoModalProps = {
  open: boolean
  onClose: () => void
  overview: DatabaseOverview
  userEmail: string
}

export function DatabaseInfoModal({
  open,
  onClose,
  overview,
  userEmail,
}: DatabaseInfoModalProps) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const totalTables = overview.relations.filter(r => r.type === 'table').length
  const totalViews = overview.relations.filter(r => r.type !== 'table').length

  const rows: { label: string; value: React.ReactNode }[] = [
    {
      label: 'Signed in as',
      value: <span className="font-mono text-fg">{userEmail}</span>,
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
      label: 'Connection',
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
      label: 'Access',
      value: (
        <Badge variant="muted" className="gap-1">
          <Lock className="size-3" strokeWidth={1.75} />
          Rows R/W · Schema R/O
        </Badge>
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
      label: 'Database size',
      value: (
        <span className="font-mono text-fg tabular-nums">
          {overview.totalSize}
        </span>
      ),
    },
    {
      label: 'Schemas',
      value: (
        <span className="font-mono text-fg tabular-nums">
          {formatNumber(overview.schemas.length)}
        </span>
      ),
    },
    {
      label: 'Objects',
      value: (
        <span className="text-fg tabular-nums">
          {formatNumber(totalTables)} {totalTables === 1 ? 'table' : 'tables'}
          {' · '}
          {formatNumber(totalViews)} {totalViews === 1 ? 'view' : 'views'}
        </span>
      ),
    },
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px] dark:bg-black/80"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Database information"
        className="relative z-10 flex max-h-[min(90dvh,40rem)] w-full max-w-sm flex-col gap-4 overflow-y-auto rounded-[1rem] border border-border bg-surface p-5 shadow-lg sm:p-6"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-fg">Information</h2>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close information"
            onClick={onClose}
          >
            <X className="size-4" strokeWidth={1.75} />
          </Button>
        </div>

        <dl className="divide-y divide-border overflow-hidden rounded-[0.75rem] border border-border bg-canvas/50">
          {rows.map(item => (
            <div
              key={item.label}
              className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-[12.5px]"
            >
              <dt className="shrink-0 text-muted">{item.label}</dt>
              <dd className="min-w-0 truncate text-right">{item.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}
