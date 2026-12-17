export default function ExplorerContentLoading() {
  return (
    <div className="flex min-h-0 flex-1 flex-col p-3 sm:p-5">
      <div className="flex flex-1 flex-col overflow-hidden rounded-[1rem] border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
          <div className="flex items-center gap-2">
            <div className="h-4 w-32 animate-pulse rounded bg-surface-muted" />
            <div className="h-4 w-8 animate-pulse rounded bg-surface-muted" />
          </div>
          <div className="h-8 w-44 animate-pulse rounded-[0.625rem] bg-surface-muted" />
        </div>
        <div className="flex flex-1 flex-col divide-y divide-border">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 px-4 py-3.5"
            >
              <div className="h-4 w-40 animate-pulse rounded bg-surface-muted" />
              <div className="h-4 w-24 animate-pulse rounded bg-surface-muted" />
              <div className="hidden h-4 w-28 animate-pulse rounded bg-surface-muted sm:block" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
