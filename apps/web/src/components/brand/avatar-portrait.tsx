import type { AvatarId } from '@quizcrown/contracts';
import { AVATARS } from '@quizcrown/contracts/avatars';
import type { CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import styles from './avatar-portrait.module.css';

interface AvatarPortraitProps {
  id: AvatarId;
  /** Diameter in px. */
  size?: number;
  offline?: boolean;
  /** Decorative avatars (next to a visible name) take an empty alt. */
  decorative?: boolean;
  className?: string;
}

export function AvatarPortrait({
  id,
  size = 64,
  offline = false,
  decorative = false,
  className,
}: AvatarPortraitProps) {
  const avatar = AVATARS.find((b) => b.id === id);
  return (
    <span
      className={cn(styles.avatar, offline && styles.offline, className)}
      style={{ '--size': `${String(size)}px` } as CSSProperties}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- fixed SVGs need no optimisation */}
      <img
        src={`/avatars/${id}.svg`}
        alt={decorative ? '' : (avatar?.name ?? '')}
        width={size}
        height={size}
      />
    </span>
  );
}
