import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { t } from '@/copy';
import { Button } from './button';

interface ScreenHeaderProps {
  title: string;
  /** A link back, or a handler for in-page steps. */
  back: string | (() => void);
  /** Replaces the back icon, e.g. Leave in the lobby. */
  icon?: ReactNode;
  backLabel?: string;
  /** Shown at the right end, e.g. the sound toggle in the lobby. */
  action?: ReactNode;
}

/** Back button and screen title (design guide §12). */
export function ScreenHeader({
  title,
  back,
  icon,
  backLabel = t('common.back'),
  action,
}: ScreenHeaderProps) {
  const content = icon ?? <ArrowLeft aria-hidden="true" />;
  return (
    <header className="flex min-h-12 items-center gap-2">
      {typeof back === 'string' ? (
        <Button asChild variant="ghost" size="icon" aria-label={backLabel}>
          <Link href={back}>{content}</Link>
        </Button>
      ) : (
        <Button type="button" variant="ghost" size="icon" aria-label={backLabel} onClick={back}>
          {content}
        </Button>
      )}
      <h1 className="type-display-s flex-1">{title}</h1>
      {action}
    </header>
  );
}
