import * as React from 'react'
import { cn } from '@/lib/utils'

export function Input({
  className,
  type = 'text',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        'h-9 w-full min-w-0 rounded-[0.75rem] border border-border bg-surface px-3 text-[13px] text-fg transition-colors outline-none',
        'placeholder:text-placeholder focus-visible:border-border-strong',
        'disabled:cursor-not-allowed disabled:opacity-40',
        className
      )}
      {...props}
    />
  )
}
