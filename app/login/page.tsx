import { AlertCircle } from 'lucide-react'
import { ThemeToggle } from '@/components/ThemeToggle'
import { getAuthConfig, sanitizeNextPath } from '@/lib/auth'

export const dynamic = 'force-dynamic'

const ERROR_MESSAGES: Record<string, string> = {
  not_allowed: 'This Google account is not authorized to access this database.',
  unverified_email: 'Your Google account email must be verified to sign in.',
  oauth_denied: 'Google sign-in was cancelled.',
  invalid_state: 'Sign-in session expired. Please try again.',
  oauth_failed: 'Could not complete Google sign-in. Please try again.',
  config:
    'Google OAuth is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and AUTH_SECRET.',
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function firstParam(val: string | string[] | undefined): string | undefined {
  if (Array.isArray(val)) return val[0]
  return val
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const sp = await searchParams
  const errorKey = firstParam(sp.error)
  const nextPath = sanitizeNextPath(firstParam(sp.next))
  const { isConfigured } = getAuthConfig()

  const errorMessage = errorKey
    ? ERROR_MESSAGES[errorKey] || 'Authentication failed. Please try again.'
    : !isConfigured
      ? ERROR_MESSAGES.config
      : null

  const googleHref =
    nextPath !== '/'
      ? `/api/auth/google?next=${encodeURIComponent(nextPath)}`
      : '/api/auth/google'

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto bg-canvas p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="flex w-full max-w-sm flex-col gap-5 rounded-[1rem] border border-border bg-surface p-6 shadow-sm sm:p-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span
              className="size-6 shrink-0 rounded-[0.375rem] bg-brand"
              aria-hidden="true"
            />
            <span className="text-[19px] font-bold tracking-[-0.4px] text-fg">
              Database
            </span>
          </div>
          <ThemeToggle />
        </div>

        <div className="flex flex-col gap-1">
          <h1 className="text-[15px] font-semibold text-fg">Sign in</h1>
          <p className="text-[13px] leading-relaxed text-muted">
            Sign in with an authorized Google account to continue.
          </p>
        </div>

        {errorMessage ? (
          <div className="flex items-start gap-2 rounded-[0.75rem] border border-danger/25 bg-danger-bg px-3.5 py-2.5 text-[12.5px] text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {isConfigured ? (
          <a
            href={googleHref}
            className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[0.75rem] bg-fg px-4 text-[13.5px] font-medium text-fg-inverse transition-opacity hover:opacity-80"
          >
            <GoogleIcon />
            Continue with Google
          </a>
        ) : (
          <div className="rounded-[0.75rem] border border-border bg-canvas p-3.5 font-mono text-[11.5px] leading-relaxed text-muted">
            <div>GOOGLE_CLIENT_ID=...</div>
            <div>GOOGLE_CLIENT_SECRET=...</div>
            <div>AUTH_SECRET=...</div>
            <div>ALLOWED_EMAILS=you@example.com</div>
          </div>
        )}
      </div>
    </div>
  )
}

function GoogleIcon() {
  return (
    <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.49-1.71 4.38-5.27 4.38-3.17 0-5.76-2.63-5.76-5.86s2.59-5.86 5.76-5.86c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.21 14.69 3.3 12.17 3.3 7.21 3.3 3.2 7.31 3.2 12.27s4.01 8.97 8.97 8.97c5.18 0 8.61-3.64 8.61-8.77 0-.59-.06-1.04-.14-1.37Z"
      />
    </svg>
  )
}
