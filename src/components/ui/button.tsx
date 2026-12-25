import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-[2px] text-xs uppercase tracking-[0.14em] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#132238] disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-[#132238] text-white hover:bg-[#1E3354]',
        dark: 'bg-[#132238] text-white border border-[#132238] hover:bg-[#1E3354]',
        outline:
          'border border-[#132238] bg-transparent text-[#132238] hover:bg-[#132238] hover:text-white',
        ghost: 'text-[#1D2430] hover:bg-[#ECE8DF]',
        destructive: 'bg-red-50 text-red-800 border border-red-200 hover:bg-red-100',
      },
      size: {
        default: 'h-10 px-5 py-2',
        sm: 'h-8 px-3.5 text-[11px]',
        lg: 'h-12 px-7 text-xs',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props} />
  )
);
Button.displayName = 'Button';
