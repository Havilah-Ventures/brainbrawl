import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

/**
 * shadcn/ui-style button, restyled with BrainBrawl tokens (design guide §12).
 * Gold is the one primary action per screen; purple is the secondary path.
 */
const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 rounded-pill border-0',
    'font-display font-bold leading-[1.2] tracking-[0.04em] no-underline cursor-pointer select-none',
    'transition-[background-color,transform] duration-150 ease-standard active:scale-[0.97]',
    'disabled:cursor-not-allowed disabled:bg-bg-input disabled:text-text-secondary disabled:shadow-none',
    'aria-disabled:cursor-not-allowed aria-disabled:bg-bg-input aria-disabled:text-text-secondary aria-disabled:shadow-none',
    'motion-reduce:active:scale-100 [&_svg]:size-5',
  ],
  {
    variants: {
      variant: {
        primary:
          'bg-action-primary text-text-on-accent shadow-glow-gold hover:bg-action-primary-hover',
        secondary: 'bg-action-secondary text-text-on-purple hover:bg-action-secondary-hover',
        ghost:
          'bg-transparent text-text-primary shadow-[inset_0_0_0_2px_var(--bb-semantic-border-strong)]',
        danger: 'bg-feedback-wrong text-text-on-accent',
      },
      size: {
        md: 'min-h-touch px-6 text-[0.9375rem]',
        lg: 'min-h-15 px-9 text-lg',
        icon: 'size-touch p-0 rounded-full',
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
