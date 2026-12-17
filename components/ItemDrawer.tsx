'use client'

import { useEffect, type ReactNode } from 'react'
import { AlertCircle, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type ItemDrawerProps = {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  busy?: boolean
  size?: 'sm' | 'md' | 'lg' | 'xl'
  actions?: ReactNode
  confirmBanner?: {
    message: string
    confirmLabel: string
    onConfirm: () => void
    onCancel: () => void
  } | null
  error?: string | null
  footer?: ReactNode
  children: ReactNode
}

const SIZE_CLASS: Record<NonNullable<ItemDrawerProps['size']>, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
}

export function ItemDrawer({
  open,
  onClose,
  title,
  subtitle,
  busy = false,
  size = 'lg',
  actions,
  confirmBanner,
  error,
  footer,
  children,
}: ItemDrawerProps) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, busy, onClose])

  if (!open) return null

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
        aria-label={title}
        className={cn(
          'relative z-10 flex h-full w-full flex-col border-l border-border bg-surface pt-[env(safe-area-inset-top)] shadow-2xl',
          SIZE_CLASS[size]
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-[14px] font-semibold text-fg">
              {title}
            </h2>
            {subtitle ? (
              <p className="truncate font-mono text-[12px] text-muted">
                {subtitle}
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close drawer"
            disabled={busy}
            onClick={onClose}
          >
            <X className="size-4" strokeWidth={1.75} />
          </Button>
        </div>

        {actions ? (
          <div className="flex flex-wrap items-center justify-end gap-1.5 border-b border-border px-4 py-2.5">
            {actions}
          </div>
        ) : null}

        {confirmBanner ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-danger/25 bg-danger-bg px-4 py-2.5 text-[12.5px] text-danger">
            <span className="font-medium">{confirmBanner.message}</span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="h-8 sm:h-7"
                disabled={busy}
                onClick={confirmBanner.onCancel}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="xs"
                className="h-8 sm:h-7"
                disabled={busy}
                onClick={confirmBanner.onConfirm}
              >
                {busy ? 'Working…' : confirmBanner.confirmLabel}
              </Button>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="mx-4 mt-3 flex items-start gap-2 rounded-[0.75rem] border border-danger/25 bg-danger-bg px-3.5 py-2.5 text-[12.5px] text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span className="font-mono break-words">{error}</span>
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto overscroll-contain p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {children}
        </div>

        {footer ? (
          <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function DetailList({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-[0.75rem] border border-border bg-canvas/40">
      {children}
    </div>
  )
}

export function DetailRow({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5 p-3.5">
      <span className="text-[11px] font-medium tracking-wide text-muted uppercase">
        {label}
      </span>
      <div className="min-w-0 text-[13px] text-fg">{children}</div>
    </div>
  )
}
