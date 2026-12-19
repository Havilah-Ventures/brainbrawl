import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './state-screen.module.css';

interface StateScreenProps {
  icon: LucideIcon;
  /** info: cyan (offline) · warn: gold (removed, closed) · bad: red (error). */
  tone?: 'info' | 'warn' | 'bad';
  title: string;
  body: string;
  /** The buttons at the bottom: the way out of this state. */
  children: ReactNode;
}

/** A dead end with a way out (design guide §14): an icon, what happened, and what to do next. */
export function StateScreen({
  icon: Icon,
  tone = 'info',
  title,
  body,
  children,
}: StateScreenProps) {
  return (
    <div className={styles.screen}>
      <div className={styles.state} role="alert">
        <span className={cn(styles.icon, tone !== 'info' && styles[tone])}>
          <Icon aria-hidden="true" />
        </span>
        <h1>{title}</h1>
        <p>{body}</p>
      </div>
      <div className={styles.actions}>{children}</div>
    </div>
  );
}
