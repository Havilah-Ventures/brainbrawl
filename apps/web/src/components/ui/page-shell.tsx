import type { ReactNode } from 'react';

/** The phone-width column every screen sits in (design guide §5). */
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-content flex-col px-4 pt-4 pb-6">
      {children}
    </main>
  );
}
