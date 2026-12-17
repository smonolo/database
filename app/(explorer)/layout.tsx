import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { ConnectionError } from '@/components/ConnectionError'
import { ExplorerShell } from '@/components/ExplorerShell'
import { getDatabaseUrl } from '@/lib/db'
import { getDatabaseOverview } from '@/lib/queries'
import { getSession } from '@/lib/session'

export const dynamic = 'force-dynamic'

function sanitizeDbError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unable to reach database'
  return raw.replace(
    /postgres(?:ql)?:\/\/[^\s'"]+/gi,
    'postgresql://[redacted]'
  )
}

function ShellSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-13 shrink-0 items-center justify-between border-b border-border bg-surface px-4">
        <div className="flex items-center gap-2.5">
          <div className="size-6 rounded-[0.375rem] bg-brand" />
          <div className="h-4 w-20 animate-pulse rounded bg-surface-muted" />
        </div>
        <div className="flex items-center gap-2">
          <div className="size-7 animate-pulse rounded-[0.5rem] bg-surface-muted" />
          <div className="size-7 animate-pulse rounded-[0.5rem] bg-surface-muted" />
          <div className="size-7 animate-pulse rounded-[0.5rem] bg-surface-muted" />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="hidden w-68 shrink-0 flex-col gap-2 border-r border-border bg-surface p-3 lg:flex">
          <div className="h-5 w-24 animate-pulse rounded bg-surface-muted" />
          <div className="mt-2 h-10 w-full animate-pulse rounded-[0.75rem] bg-surface-muted" />
          <div className="h-10 w-full animate-pulse rounded-[0.75rem] bg-surface-muted" />
          <div className="h-10 w-full animate-pulse rounded-[0.75rem] bg-surface-muted" />
          <div className="h-10 w-full animate-pulse rounded-[0.75rem] bg-surface-muted" />
        </div>
        <div className="flex-1 bg-canvas p-5">
          <div className="h-64 w-full animate-pulse rounded-[1rem] border border-border bg-surface" />
        </div>
      </div>
    </div>
  )
}

export default async function ExplorerLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getSession()
  if (!session) {
    redirect('/login')
  }

  if (!getDatabaseUrl()) {
    return <ConnectionError missingUrl />
  }

  let overview
  try {
    overview = await getDatabaseOverview(false)
  } catch (err) {
    return <ConnectionError missingUrl={false} message={sanitizeDbError(err)} />
  }

  return (
    <Suspense fallback={<ShellSkeleton />}>
      <ExplorerShell overview={overview} userEmail={session.email}>
        {children}
      </ExplorerShell>
    </Suspense>
  )
}
