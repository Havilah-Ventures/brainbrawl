import { t } from '@/copy';
import { td } from '@/copy/daily';
import { worldHeadline } from '@/room/world-words';
import { SLOTS } from '@/features/game/parts';
import { cn } from '@/lib/cn';
import type { WorldSplit } from '@/server/commands/daily';
import styles from './daily.module.css';

/**
 * "The world so far today": the headline and, from 50 answers, a thin line per answer. In the
 * crown room (ADR-0043) the right answer's line is the purple one, and it also says "Correct" in
 * its label and carries a mark, so colour is never alone.
 */
export function WorldCard({
  world,
  options,
  correctChoice,
  choice,
  title = td('daily.world.title'),
  firstText,
}: {
  world: WorldSplit;
  options: readonly string[];
  correctChoice: number;
  choice: number | null;
  /** The section's overline; "The world so far today" on a live reveal. */
  title?: string;
  /** Under 50 answers, in place of "…the first to answer this today" (solo, §17). */
  firstText?: string;
}) {
  return (
    <section className={styles.world} aria-labelledby="world-title">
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
                aria-label={td('daily.world.bar', { letter, text, pct })}
              >
                <span className={styles.letter} aria-hidden="true">
                  {letter}
                </span>
                <span className={styles.name} aria-hidden="true">
                  {text}
                  {isCorrect ? (
                    <span className={styles.mark}>&nbsp;·&nbsp;{t('answer.correct')}</span>
                  ) : null}
                  {slot === choice ? (
                    <span className={styles.you}>&nbsp;·&nbsp;{td('daily.world.you')}</span>
                  ) : null}
                </span>
                <span className={styles.pct} aria-hidden="true">
                  {pct}%
                </span>
                <span className={styles.track} aria-hidden="true">
                  <span className={styles.fill} style={{ width: `${String(pct)}%` }} />
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
