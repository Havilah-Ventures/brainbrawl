import { t } from '@/copy';
import { cn } from '@/lib/cn';
import styles from './logo.module.css';

interface LogoProps {
  /** Wordmark height follows the font size: set it with a text-size class or style. */
  className?: string;
}

/**
 * The BrainBrawl lockup: the hexagon mark plus the wordmark in Unbounded.
 * The wordmark is live text in the self-hosted font, so it is crisp at any size and needs
 * no outlined SVG (the design guide's lockup.svg remains the reference drawing).
 */
export function Logo({ className }: LogoProps) {
  return (
    <span className={cn(styles.logo, className)} role="img" aria-label={t('app.name')}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a fixed SVG needs no optimisation */}
      <img className={styles.mark} src="/brand/mark.svg" alt="" width={64} height={64} />
      <span aria-hidden="true">
        <span className={styles.brain}>{t('logo.brain')}</span>
        <span className={styles.brawl}>{t('logo.brawl')}</span>
      </span>
    </span>
  );
}
