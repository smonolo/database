'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { Info, LogOut, Menu, RefreshCw, Sparkles } from 'lucide-react'
import { refreshMetadata } from '@/app/actions'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { buildExplorerUrl, cn } from '@/lib/utils'

type TopBarProps = {
  includeSystem: boolean
  userEmail: string
  onOpenMobileMenu: () => void
  onOpenInfo: () => void
  onOpenChat: () => void
}

export function TopBar({
  includeSystem,
  userEmail,
  onOpenMobileMenu,
  onOpenInfo,
  onOpenChat,
}: TopBarProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const handleRefresh = () => {
    startTransition(async () => {
      await refreshMetadata()
      router.refresh()
    })
  }

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        redirect: 'manual',
      })
    } finally {
      window.location.assign('/login')
    }
  }

  return (
    <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-3 pt-[env(safe-area-inset-top)] sm:px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Toggle sidebar"
          onClick={onOpenMobileMenu}
        >
          <Menu className="size-4" strokeWidth={1.75} />
        </Button>

        <Link
          href={buildExplorerUrl({ sys: includeSystem })}
          className="flex items-center gap-2 transition-opacity hover:opacity-70"
        >
          <span
            className="size-5 shrink-0 rounded-[0.375rem] bg-brand sm:size-6"
            aria-hidden="true"
          />
          <span className="text-[15px] font-bold tracking-[-0.3px] text-fg">
            Database
          </span>
        </Link>
      </div>

      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label="AI Assistant"
          title="AI Assistant"
          onClick={onOpenChat}
        >
          <Sparkles className="size-4" strokeWidth={1.75} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Database information"
          title="Information"
          onClick={onOpenInfo}
        >
          <Info className="size-4" strokeWidth={1.75} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Refresh data"
          title="Refresh"
          disabled={isPending}
          onClick={handleRefresh}
        >
          <RefreshCw
            className={cn('size-4', isPending && 'animate-spin')}
            strokeWidth={1.75}
          />
        </Button>
        <ThemeToggle />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Sign out"
          title={`Sign out (${userEmail})`}
          onClick={() => void handleLogout()}
        >
          <LogOut className="size-4" strokeWidth={1.75} />
        </Button>
      </div>
    </header>
  )
}
