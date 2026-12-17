'use client'

import { useRouter } from 'next/navigation'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'

type ConnectionErrorProps = {
  missingUrl: boolean
  message?: string
}

export function ConnectionError({ missingUrl, message }: ConnectionErrorProps) {
  const router = useRouter()

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto bg-canvas p-4">
      <div className="flex w-full max-w-md flex-col gap-5 rounded-[1rem] border border-border bg-surface p-6 shadow-sm sm:p-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span
              className="size-6 shrink-0 rounded-[0.375rem] bg-brand"
              aria-hidden="true"
            />
            <span className="text-[20px] font-bold tracking-[-0.4px] text-fg">
              Database
            </span>
          </div>
          <ThemeToggle />
        </div>

        {missingUrl ? (
          <div className="flex flex-col gap-3">
            <h1 className="text-[15px] font-semibold text-fg">
              Configure your PostgreSQL connection
            </h1>
            <p className="text-[13px] leading-relaxed text-muted">
              Set the{' '}
              <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[12px] text-fg">
                DATABASE_URL
              </code>{' '}
              environment variable to inspect your remote PostgreSQL database in
              read-only mode.
            </p>
            <div className="rounded-[0.75rem] border border-border bg-canvas p-3.5 font-mono text-[12px] leading-relaxed text-fg">
              <div className="text-muted"># .env.local</div>
              <div className="mt-1 break-all">
                DATABASE_URL=&quot;postgresql://user:pass@host:5432/dbname?sslmode=require&quot;
              </div>
            </div>
            <p className="text-[12px] text-muted">
              After saving <code className="font-mono text-fg">.env.local</code>
              , restart the Next.js dev server and reload this page.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-2.5 rounded-[0.75rem] border border-danger/25 bg-danger-bg p-3.5 text-danger">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold">
                  Could not connect to PostgreSQL
                </div>
                {message ? (
                  <p className="mt-1 font-mono text-[12px] break-words opacity-90">
                    {message}
                  </p>
                ) : null}
              </div>
            </div>
            <p className="text-[12.5px] leading-relaxed text-muted">
              Check that <code className="font-mono text-fg">DATABASE_URL</code>{' '}
              is reachable and that SSL settings match your server (you can set{' '}
              <code className="font-mono text-fg">DATABASE_SSL=no-verify</code>{' '}
              for self-signed remote certificates).
            </p>
          </div>
        )}

        <Button onClick={() => router.refresh()} className="w-full">
          <RefreshCw className="size-3.5" strokeWidth={1.75} />
          Retry connection
        </Button>
      </div>
    </div>
  )
}
