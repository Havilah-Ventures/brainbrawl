import Link from 'next/link';
import type { ReactNode } from 'react';
import { t } from '@/copy';
import styles from './top-bar.module.css';

/**
 * The crown room's top line (ADR-0043): the words "Quiz Crown" with no crown icon, since the scene
 * or the jewels already carry the one crown on the screen, and one quiet link at the right.
 */
export function TopBar({ end, home = '/' }: { end?: ReactNode; home?: string | null }) {
  const mark = <span className={styles.wordmark}>{t('app.name')}</span>;
  return (
    <header className={styles.bar}>
      {home ? (
        <Link href={home} className={styles.home} aria-label={t('app.name')}>
          {mark}
        </Link>
      ) : (
        mark
      )}
      {end}
    </header>
  );
}

/** The quiet link at the right of the top bar: "Sign in", "Home", "Leave". */
export function TopBarLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={styles.link}>
      {children}
    </Link>
  );
}
