import { BRAWLERS, type BrawlerId } from '@brainbrawl/contracts';
import type { CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import styles from './brawler-avatar.module.css';

interface BrawlerAvatarProps {
  id: BrawlerId;
  /** Diameter in px. */
  size?: number;
  you?: boolean;
  offline?: boolean;
  /** Shows the streak aura (3+ correct in a row). */
  streak?: boolean;
  /** Decorative avatars (next to a visible name) take an empty alt. */
  decorative?: boolean;
  className?: string;
}

export function BrawlerAvatar({
  id,
  size = 64,
  you = false,
  offline = false,
  streak = false,
  decorative = false,
  className,
}: BrawlerAvatarProps) {
  const brawler = BRAWLERS.find((b) => b.id === id);
  return (
    <span
      className={cn(
        styles.avatar,
        you && styles.you,
        offline && styles.offline,
        streak && styles.streak,
        className,
      )}
      style={{ '--size': `${String(size)}px` } as CSSProperties}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- fixed SVGs need no optimisation */}
      <img
        src={`/avatars/${id}.svg`}
        alt={decorative ? '' : (brawler?.name ?? '')}
        width={size}
        height={size}
      />
    </span>
  );
}
