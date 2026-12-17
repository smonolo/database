import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-1.5 border border-transparent text-[13px] font-medium whitespace-nowrap transition-opacity outline-none select-none focus-visible:ring-2 focus-visible:ring-border-strong disabled:pointer-events-none disabled:opacity-40',
  {
    variants: {
      variant: {
        default: 'bg-fg text-fg-inverse hover:opacity-80',
        secondary: 'bg-surface-muted text-fg hover:opacity-80',
        outline:
          'border-border bg-surface text-fg hover:border-border-strong hover:bg-surface-hover',
        ghost:
          'bg-transparent text-muted hover:text-fg hover:bg-surface-muted/60',
        destructive: 'bg-danger text-white hover:opacity-85',
      },
      size: {
        default: 'h-9 rounded-[0.75rem] px-3.5',
        sm: 'h-8 rounded-[0.625rem] px-2.5 text-[12.5px]',
        xs: 'h-7 rounded-[0.5rem] px-2 text-[12px]',
        icon: 'h-8 w-8 rounded-[0.625rem] p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
)

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>

export function Button({
  className,
  variant,
  size,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}
