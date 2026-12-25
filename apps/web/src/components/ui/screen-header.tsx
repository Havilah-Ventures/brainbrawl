import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { t } from '@/copy';
import styles from './screen-header.module.css';

interface ScreenHeaderProps {
  title: string;
  /** A link back, or a handler for in-page steps. */
  back: string | (() => void);
  /** The word shown, "Back" unless given, e.g. "Leave" in the lobby. */
  backText?: string;
  /** What a screen reader hears; it starts with the word shown, e.g. "Leave room". */
  backLabel?: string;
  /** Shown at the right end, e.g. the sound toggle in the lobby. */
  action?: ReactNode;
}

/**
 * A screen's top in the crown room (ADR-0043): "Back" (or "Leave") as a quiet word at the left,
 * anything else at the right, then the title in Bodoni.
 */
export function ScreenHeader({
  title,
  back,
  backText = t('common.back'),
  backLabel,
  action,
}: ScreenHeaderProps) {
  const content = (
    <>
      <ChevronLeft aria-hidden="true" />
      {backText}
    </>
  );
  return (
    <header className={styles.header}>
      <div className={styles.row}>
        {typeof back === 'string' ? (
          <Link href={back} className={styles.back} aria-label={backLabel}>
            {content}
          </Link>
        ) : (
          <button type="button" className={styles.back} aria-label={backLabel} onClick={back}>
            {content}
          </button>
        )}
        {action}
      </div>
      <h1 className={styles.title}>{title}</h1>
    </header>
  );
}
