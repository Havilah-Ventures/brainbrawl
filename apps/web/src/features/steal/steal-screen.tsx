'use client';

import { Check, LoaderCircle, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnswerTile, type AnswerTileState } from '@/components/brand/answer-tile';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { tc } from '@/copy/crew';
import { CrownIcon } from '@/features/crew/parts';
import { SLOTS, answerLabel } from '@/features/game/parts';
import gameStyles from '@/features/game/game.module.css';
import { cn } from '@/lib/cn';
import type { StealAnswer } from '@/server/commands/crown';
import { answerStealAction } from './actions';
import styles from './steal.module.css';

interface StealScreenProps {
  token: string;
  title: string;
  question: { text: string; options: string[] };
  daily: boolean;
}

/**
 * C10 · A shared steal (design guide §20): what happened, then one real question from that match,
 * played at once with no name first. The answer comes from the server only after the pick.
 */
export function StealScreen({ token, title, question, daily }: StealScreenProps) {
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

  const stateOf = (slot: number): AnswerTileState => {
    if (!answer) return picked === null ? 'idle' : picked === slot ? 'picked' : 'dimmed';
    if (slot === answer.correctIndex) return 'correct';
    return slot === picked ? 'wrong' : 'dimmed';
  };
  const tagOf = (slot: number) => {
    if (!answer) {
      return picked === slot ? (
        <>
          <LoaderCircle aria-hidden="true" />
          {t('question.locking')}
        </>
      ) : undefined;
    }
    if (slot === answer.correctIndex) return <Check aria-hidden="true" />;
    return slot === picked ? <X aria-hidden="true" /> : undefined;
  };
  const extraOf = (slot: number) =>
    answer?.correctIndex === slot
      ? t('question.correctAnswer')
      : slot === picked
        ? t('question.yourAnswer')
        : undefined;

  return (
    <main className="flex flex-1 flex-col gap-5">
      <Link href="/" className="self-center" aria-label={t('app.name')}>
        <Logo />
      </Link>
      <header className={styles.head}>
        <CrownIcon className={styles.crown} />
        <h1>{title}</h1>
      </header>

      <div className={gameStyles.qcard}>
        <p className={styles.overline}>{tc('steal.question')}</p>
        <h2>{question.text}</h2>
      </div>
      <ul className={gameStyles.answers}>
        {question.options.map((text, slot) => (
          <li key={SLOTS[slot]}>
            <AnswerTile
              slot={SLOTS[slot] ?? 'a'}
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
          <p className={cn(styles.result, answer.right ? styles.right : undefined)}>
            {answer.right ? tc('steal.right') : tc('steal.wrong')}
          </p>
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
    <main className="m-auto grid justify-items-center gap-4 text-center">
      <CrownIcon className={styles.crown} />
      <h1 className="type-display-s text-balance">{tc('steal.expired')}</h1>
      <Button asChild size="lg">
        <Link href="/c/new">{tc('steal.start')}</Link>
      </Button>
    </main>
  );
}
