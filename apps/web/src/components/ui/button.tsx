import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

/**
 * The crown room's buttons (ADR-0043, design guide §12). Gold fill means "do this next": one
 * primary per screen at most. Secondary is a text link in the display font; ghost is a 1 px
 * outline; danger is a cream outline (no red anywhere), and its words say what happens.
 */
export const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 rounded-sm border border-transparent',
    'font-display font-semibold leading-[1.2] no-underline cursor-pointer select-none',
    'transition-colors [&_svg]:size-5',
    'off:cursor-not-allowed off:border-border-subtle off:bg-transparent off:text-text-muted',
  ],
  {
    variants: {
      variant: {
        primary: 'bg-action-primary text-text-on-accent hover:bg-action-primary-hover',
        secondary:
          'bg-transparent text-text-primary underline-offset-[0.2em] decoration-1 hover:underline',
        ghost: 'bg-transparent text-text-primary border-border-strong hover:border-text-primary',
        danger: 'bg-transparent text-text-primary border-text-primary hover:bg-bg-input',
      },
      size: {
        md: 'min-h-touch px-5 text-[1.125rem]',
        lg: 'min-h-15 px-8 text-[1.3125rem] lg:text-[1.5rem]',
        icon: 'size-touch p-0',
      },
      block: { true: 'w-full' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    /** Render the child element (e.g. a Next `Link`) with button styles. */
    asChild?: boolean;
  };

export function Button({
  className,
  variant,
  size,
  block,
  asChild = false,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button';
  return <Comp className={cn(buttonVariants({ variant, size, block }), className)} {...props} />;
}
