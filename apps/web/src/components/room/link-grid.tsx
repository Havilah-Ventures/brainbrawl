import Link from 'next/link';
import { cn } from '@/lib/cn';
import styles from './link-grid.module.css';

export interface LinkGridItem {
  href: string;
  label: string;
}

/**
 * The crown room's secondary choices (ADR-0043): words in the display font, two to a row, with
 * hairlines between them. No boxes, no fills: the one gold button stays the only call to act.
 */
export function LinkGrid({
  items,
  layout = 'grid',
  className,
}: {
  items: readonly LinkGridItem[];
  /** `auto`: the grid on phones, one row of words from 1024 px (Home on a desk). */
  layout?: 'grid' | 'auto';
  className?: string;
}) {
  return (
    <ul className={cn(styles.grid, layout === 'auto' && styles.auto, className)}>
      {items.map((item) => (
        <li key={item.href}>
          <Link href={item.href} className={styles.link}>
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
