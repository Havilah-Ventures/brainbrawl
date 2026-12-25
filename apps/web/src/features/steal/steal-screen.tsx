'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnswerRow, type AnswerRowState } from '@/components/room/answer-row';
import play from '@/components/room/play.module.css';
import { questionLength } from '@/components/room/play';
import { NamePlaque } from '@/components/room/plaque-image';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { tc } from '@/copy/crew';
import { tr } from '@/copy/room';
import { SLOTS, answerLabel } from '@/features/game/parts';
import type { StealAnswer } from '@/server/commands/crown';
import { answerStealAction } from './actions';
import styles from './steal.module.css';

interface StealScreenProps {
  token: string;
  title: string;
  /** The new holder, only when the sharer chose Show names (ADR-0033); otherwise a blank line. */
  winner: string | null;
  question: { text: string; options: string[] };
  daily: boolean;
}

/**
 * C10 · A shared steal (design guide §20), in the crown room (ADR-0043): the plaque with the new
 * holder's name (or a blank line), what happened, then one real question from that match as
 * hairline rows, played at once with no name first. The answer comes from the server only after
 * the pick.
 */
export function StealScreen({ token, title, winner, question, daily }: StealScreenProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const [answer, setAnswer] = useState<StealAnswer | null>(null);
  const [failed, setFailed] = useState(false);

  function pick(slot: number) {
    if (picked !== null) return;
    setPicked(slot);
    setFailed(false);
    answerStealAction({ token, choice: slot })
      .then((result) => {
        if (result.ok) setAnswer(result.value);
        else {
          setFailed(true);
          setPicked(null);
        }
      })
      .catch(() => {
        setFailed(true);
        setPicked(null);
      });
  }

  // Keys 1–4 answer A–D, as everywhere in Quiz Crown.
  useEffect(() => {
    if (picked !== null) return;
    const onKey = (event: KeyboardEvent) => {
      const slot = Number(event.key) - 1;
      if (slot >= 0 && slot < question.options.length && !event.repeat) pick(slot);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  });

  const stateOf = (slot: number): AnswerRowState => {
    if (!answer) return picked === null ? 'idle' : picked === slot ? 'locked' : 'dim';
    if (slot === answer.correctIndex) return 'correct';
    return slot === picked ? 'mine' : 'dim';
  };
  const tagOf = (slot: number) => {
    if (!answer) return picked === slot ? tr('row.locked') : undefined;
    if (slot === answer.correctIndex) return slot === picked ? tr('row.yours') : tr('row.correct');
    return slot === picked ? tr('row.yours') : undefined;
  };
  const extraOf = (slot: number) =>
    answer?.correctIndex === slot
      ? t('question.correctAnswer')
      : slot === picked
        ? t('question.yourAnswer')
        : undefined;

  return (
    <main className={styles.screen}>
      <Link href="/" className={styles.wordmark}>
        {t('app.name')}
      </Link>
      <header className={styles.head}>
        <NamePlaque
          className={styles.plaque}
          name={winner}
          caption={tr('plaque.belongsTo')}
          blank={tc('steal.hidden')}
        />
        <h1>{title}</h1>
      </header>

      <div className={play.prompt}>
        <p className={play.kicker}>{tc('steal.question')}</p>
        <h2 className={play.question} data-length={questionLength(question.text)}>
          {question.text}
        </h2>
      </div>
      <ul className={play.answers}>
        {question.options.map((text, slot) => (
          <li key={SLOTS[slot]}>
            <AnswerRow
              letter={SLOTS[slot] ?? 'a'}
              text={text}
              state={stateOf(slot)}
              tag={tagOf(slot)}
              label={answerLabel(slot, text, extraOf(slot))}
              disabled={picked !== null}
              onSelect={() => {
                pick(slot);
              }}
            />
          </li>
        ))}
      </ul>
      {failed ? (
        <p className={styles.result} role="alert">
          {t('state.error.title')}
        </p>
      ) : null}

      {answer ? (
        <section className={styles.after} aria-live="polite">
          <p className={styles.result}>{answer.right ? tc('steal.right') : tc('steal.wrong')}</p>
          <p className={styles.explain}>{answer.explanation}</p>
          <Button asChild size="lg" block>
            <Link href="/c/new">{tc('steal.start')}</Link>
          </Button>
          {daily ? (
            <Link className={styles.link} href="/daily">
              {tc('steal.daily')}
            </Link>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}

/** An old or wrong link: "This steal is old news. Start your own crew?" */
export function StealExpired() {
  return (
    <main className={styles.expired}>
      <Link href="/" className={styles.wordmark}>
        {t('app.name')}
      </Link>
      <h1>{tc('steal.expired')}</h1>
      <Button asChild size="lg" block>
        <Link href="/c/new">{tc('steal.start')}</Link>
      </Button>
    </main>
  );
}
