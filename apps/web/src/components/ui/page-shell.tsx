import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * The phone-width column every screen sits in (design guide §5). `wide`: the room, which uses two
 * columns from 1024 px (design guide §21, W1).
 */
export function PageShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <main
      className={cn(
        'mx-auto flex min-h-dvh w-full max-w-content flex-col px-4 pt-4 pb-6',
        wide && 'lg:max-w-[1200px] lg:px-6',
      )}
    >
      {children}
    </main>
  );
}
