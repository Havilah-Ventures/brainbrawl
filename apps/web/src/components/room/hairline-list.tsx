import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './hairline-list.module.css';

/**
 * Rows divided by 1 px lines (ADR-0043): standings, members, past holders. Names sit left and
 * numbers right. No cards, washes or rings: a row that stands out says so in words or a mark.
 */
export function HairlineList({
  children,
  className,
  ordered = false,
  label,
}: {
  children: ReactNode;
  className?: string;
  /** An ordered list, for standings. */
  ordered?: boolean;
  label?: string;
}) {
  const List = ordered ? 'ol' : 'ul';
  return (
    <List className={cn(styles.list, className)} aria-label={label}>
      {children}
    </List>
  );
}

export function HairlineRow({
  start,
  children,
  end,
  className,
}: {
  /** A rank, a jewel or a mark before the name. */
  start?: ReactNode;
  children: ReactNode;
  /** A score or a time, in the display font. */
  end?: ReactNode;
  className?: string;
}) {
  return (
    <li className={cn(styles.row, className)}>
      {start !== undefined && <span className={styles.start}>{start}</span>}
      <span className={styles.main}>{children}</span>
      {end !== undefined && <span className={styles.end}>{end}</span>}
    </li>
  );
}

/** Two or three figures side by side with a line between: "8,866 points | 4 days streak". */
export function StatRow({
  stats,
  className,
}: {
  stats: readonly { value: ReactNode; label: string }[];
  className?: string;
}) {
  return (
    <dl className={cn(styles.stats, className)}>
      {stats.map((stat) => (
        <div key={stat.label} className={styles.stat}>
          <dt className={styles.statLabel}>{stat.label}</dt>
          <dd className={styles.statValue}>{stat.value}</dd>
        </div>
      ))}
    </dl>
  );
}
