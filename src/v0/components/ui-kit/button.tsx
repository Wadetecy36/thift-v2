import type { ButtonHTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/v0/lib/utils'

/**
 * THRIFTED button: 2px outline, flat brand fill, hard offset shadow and a
 * physical press that moves by the shadow offset.
 */
export const buttonStyles = cva(
  'inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-lg border-2 font-extrabold transition-[transform,box-shadow,background-color,color] duration-150 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary:
          'border-line bg-inverse text-inverse-foreground shadow-hard-sm hover:bg-inverse/90 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none',
        gold:
          'border-ink bg-gold text-ink shadow-hard-sm hover:bg-gold/85 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none',
        outline:
          'border-line bg-surface text-foreground shadow-hard-sm hover:bg-gold hover:text-ink active:translate-x-0.5 active:translate-y-0.5 active:shadow-none',
        green:
          'border-line bg-green text-green-foreground shadow-hard-sm hover:bg-green/90 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none',
        danger:
          'border-line bg-red text-red-foreground shadow-hard-sm hover:bg-red/90 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none',
        ghost: 'border-transparent bg-transparent text-foreground hover:bg-line/10',
      },
      size: {
        sm: 'h-9 px-3 text-sm',
        md: 'h-11 px-4 text-sm',
        lg: 'h-12 px-5 text-[15px]',
        icon: 'size-10 p-0',
        iconLg: 'size-12 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
)

export const textLinkClass =
  'font-extrabold underline decoration-2 underline-offset-4 transition-colors hover:decoration-gold'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonStyles>

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonStyles({ variant, size }), className)} {...props} />
}
