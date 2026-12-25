import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { type PlaqueBox, PlaqueName } from './plaque';
import styles from './plaque.module.css';

// Kept apart from plaque.tsx, which Home loads: Home has no use for next/image or these boxes.

/**
 * Live text laid over the brass in an image. The box is a size container, so the words scale with
 * the image; the image must keep its aspect ratio, or the words drift off the brass.
 */
export function PlaqueText({
  box,
  children,
  className,
}: {
  box: PlaqueBox;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(styles.box, className)}
      style={{
        left: `${box.left}%`,
        top: `${box.top}%`,
        width: `${box.width}%`,
        height: `${box.height}%`,
      }}
    >
      {children}
    </div>
  );
}

/**
 * The small brass plaque (702 × 204) with one engraved line on it: the Daily result's "Six of
 * seven". `preload` only when it is the main image at the top of the page.
 */
export function Plaque({
  children,
  preload = false,
  className,
}: {
  children: ReactNode;
  preload?: boolean;
  className?: string;
}) {
  return (
    <div className={cn(styles.plaque, className)}>
      {/* A 6 KB picture drawn at one size: next/image's loader would weigh more than it saves. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/crown-room/plaque.webp"
        alt=""
        width={702}
        height={204}
        fetchPriority={preload ? 'high' : undefined}
        decoding="async"
        className={styles.image}
      />
      <PlaqueText box={{ left: 6, top: 10, width: 88, height: 76 }}>
        <p className={styles.engraved}>{children}</p>
      </PlaqueText>
    </div>
  );
}

/**
 * The small brass plaque with a caption and a name on it, or a blank line when no one holds the
 * crown: the crew home (ADR-0043, step 6).
 */
export function NamePlaque({
  name,
  caption,
  blank,
  className,
}: {
  name: string | null;
  caption: string;
  blank: string;
  className?: string;
}) {
  return (
    <div className={cn(styles.plaque, className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- see Plaque */}
      <img
        src="/brand/crown-room/plaque.webp"
        alt=""
        width={702}
        height={204}
        fetchPriority="high"
        decoding="async"
        className={styles.image}
      />
      <PlaqueText box={{ left: 8, top: 14, width: 84, height: 70 }} className={styles.named}>
        <PlaqueName name={name} caption={caption} blank={blank} />
      </PlaqueText>
    </div>
  );
}
