import Image from 'next/image';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './plaque.module.css';

/** Where the blank brass sits inside an image, in percent of the image box (ADR-0043). */
export interface PlaqueBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The plaque in each scene image, from the brief. */
export const SCENE_PLAQUE = {
  phone: { left: 5.1, top: 61.7, width: 89.5, height: 17.2 },
  desk: { left: 54.4, top: 66.7, width: 39.2, height: 17.6 },
} as const satisfies Record<string, PlaqueBox>;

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
 * Whose crown it is: "This crown belongs to" above a name, or a blank line when no one holds it.
 * A name of up to 16 characters shrinks to fit one line and is never cut off. The words come in
 * as props (`tr('plaque.belongsTo')`, `tr('plaque.blank')`), so a static page can pass them.
 */
export function PlaqueName({
  name,
  caption,
  blank,
}: {
  name: string | null;
  caption: string;
  /** Read out in place of the blank line. */
  blank: string;
}) {
  return (
    <div className={styles.inscription}>
      <p className={styles.caption}>{caption}</p>
      {name ? (
        <p className={styles.name} style={{ '--chars': Math.max(name.length, 6) } as CSSProperties}>
          {name}
        </p>
      ) : (
        <p className={styles.blank}>
          <span className="sr-only">{blank}</span>
        </p>
      )}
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
      <Image
        src="/brand/crown-room/plaque.webp"
        alt=""
        width={702}
        height={204}
        preload={preload}
        sizes="(min-width: 480px) 448px, calc(100vw - 32px)"
        className={styles.image}
      />
      <PlaqueText box={{ left: 6, top: 10, width: 88, height: 76 }}>
        <p className={styles.engraved}>{children}</p>
      </PlaqueText>
    </div>
  );
}
