export default function Loading() {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center bg-canvas">
      <div className="flex items-center gap-2.5 rounded-[0.75rem] border border-border bg-surface px-4 py-2.5 text-[13px] text-muted shadow-sm">
        <span className="size-3.5 animate-spin rounded-full border-2 border-border-strong border-t-fg" />
        <span>Loading database…</span>
      </div>
    </div>
  )
}
