import type { DailySquare } from '@quizcrown/contracts';
import { Check, Flame, Minus, X, Zap } from 'lucide-react';
import { t } from '@/copy';
import { worldHeadline } from '@/daily/view';
import { SLOTS } from '@/features/game/parts';
import { cn } from '@/lib/cn';
import type { WorldSplit } from '@/server/commands/daily';
import styles from './daily.module.css';

const GLYPHS: Record<DailySquare, typeof Check> = {
  right: Check,
  fast: Zap,
  wrong: X,
  missed: Minus,
};

/**
 * The seven result squares (design guide §16): one `<ol>` read as a sentence by its label; the
 * squares themselves are hidden from screen readers. Each state has its own glyph.
 */
export function Squares({
  squares,
  now,
  label,
  small = false,
  center = false,
}: {
  squares: readonly (DailySquare | null)[];
  /** The question on screen, 1–7, ringed in cyan. */
  now?: number;
  label: string;
  small?: boolean;
  center?: boolean;
}) {
  return (
    <ol
      className={cn(styles.grid7, small && styles.small, center && styles.center)}
      aria-label={label}
    >
      {squares.map((square, i) => {
        const Glyph = square ? GLYPHS[square] : null;
        return (
          <li
            key={`sq-${String(i)}`}
            aria-hidden="true"
            className={cn(
              styles.sq,
              square && styles[square],
              !square && i + 1 === now && styles.now,
            )}
          >
            {Glyph ? <Glyph strokeWidth={3} /> : null}
          </li>
        );
      })}
    </ol>
  );
}

/** Flame, the count and "day streak" (design guide §16). */
export function StreakChip({ n, best = false }: { n: number; best?: boolean }) {
  const text = best ? t('daily.streakBest', { n }) : t('daily.streak', { n });
  return (
    <span className={styles.streak}>
      <Flame aria-hidden="true" />
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {/* Both strings start with the count, which shows in its own style. */}
        <b>{n}</b>
        {text.slice(String(n).length)}
      </span>
    </span>
  );
}

/** "The world so far today": the headline and, from 50 answers, the four bars. */
export function WorldCard({
  world,
  options,
  correctChoice,
  choice,
  title = t('daily.world.title'),
  firstText,
}: {
  world: WorldSplit;
  options: readonly string[];
  correctChoice: number;
  choice: number | null;
  /** The card's overline; "The world so far today" on a live reveal. */
  title?: string;
  /** Under 50 answers, in place of "…the first to answer this today" (solo, §17). */
  firstText?: string;
}) {
  return (
    <section className={styles.card} aria-labelledby="world-title">
      <p id="world-title" className={styles.overline}>
        {title}
      </p>
      <p className={styles.worldHead}>
        {world.kind === 'first' && firstText ? firstText : worldHeadline(world, options)}
      </p>
      {world.kind === 'split' ? (
        <ul className={styles.split}>
          {options.map((text, slot) => {
            const pct = world.options[slot] ?? 0;
            const letter = (SLOTS[slot] ?? 'a').toUpperCase();
            const isCorrect = slot === correctChoice;
            return (
              <li
                key={SLOTS[slot]}
                className={cn(isCorrect && styles.isCorrect)}
                aria-label={t('daily.world.bar', { letter, text, pct })}
              >
                <svg className={styles.mini} data-k={SLOTS[slot]} aria-hidden="true">
                  <use href={`/brand/answer-shapes.svg#qc-shape-${SLOTS[slot] ?? 'a'}`} />
                </svg>
                <span className={styles.name} aria-hidden="true">
                  {isCorrect ? <Check /> : null}
                  {text}
                  {slot === choice ? (
                    <span className={styles.you}>&nbsp;· {t('daily.world.you')}</span>
                  ) : null}
                </span>
                <span className={styles.track} aria-hidden="true">
                  <span
                    className={styles.fill}
                    style={{ display: 'block', width: `${String(pct)}%` }}
                  />
                </span>
                <span className={styles.pct} aria-hidden="true">
                  {pct}%
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
