'use client';

import type { RoomSnapshot } from '@quizcrown/contracts';
import { Check, House, Trophy, Users, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { errorText } from '@/features/entry/error-text';
import { forgetLastRoom } from '@/features/entry/last-room';
import { FeedbackCard } from '@/features/finale/feedback-card';
import { startSoloAction } from '@/features/lobby/actions';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import styles from './solo.module.css';
import { rateToday, recordGame } from './storage';

interface SoloResultsProps {
  snapshot: RoomSnapshot;
  /** The Daily is on: offer it next (design guide §17, S4). */
  daily: boolean;
  showToast: (text: string, tone?: 'info' | 'error') => void;
}

/** S4 · your score, your best, every answer and why, then play again (design guide §17). */
export function SoloResults({ snapshot, daily, showToast }: SoloResultsProps) {
  const game = snapshot.game;
  const meId = snapshot.me?.playerId ?? '';
  const mine = game?.standings.find((s) => s.playerId === meId);
  const me = snapshot.players.find((p) => p.id === meId);
  const total = game?.questionCount ?? 0;
  const score = mine?.score ?? 0;
  const gameId = game?.id ?? '';
  // Kept on this phone only, once per game, even after a reload (ADR-0031).
  const [best] = useState(() => recordGame(gameId, total, score));
  const [rate] = useState(() => rateToday(gameId, new Date().toLocaleDateString('en-CA')));
  const [busy, setBusy] = useState(false);
  const questions = game?.final?.questions ?? [];

  async function playAgain() {
    if (!me) return;
    setBusy(true);
    try {
      // A new game in the same room, with the same settings and questions not seen yet.
      const result = await startSoloAction({
        settings: snapshot.room.settings,
        nickname: me.nickname,
        avatar: me.avatar,
      });
      if (!result.ok) showToast(errorText(result.error), 'error');
    } catch {
      showToast(t('state.error.title'), 'error');
    } finally {
      setBusy(false);
    }
  }

  const newBest = best.previous !== null && score > best.previous;
  return (
    <div className={styles.results}>
      <div className={styles.resultsTop}>
        <Button asChild variant="ghost" size="icon" aria-label={t('state.home')}>
          <Link href="/" onClick={forgetLastRoom}>
            <House aria-hidden="true" />
          </Link>
        </Button>
        <p>{t('solo.result.title', { n: total })}</p>
      </div>

      <h1
        className={styles.score}
        aria-label={t('solo.result.score', { points: formatPoints(score) })}
      >
        {formatPoints(score)}
      </h1>
      <p className={styles.sub}>
        {t('solo.result.sub', {
          right: mine?.rightAnswers ?? 0,
          n: total,
          s: mine?.bestStreak ?? 0,
        })}
      </p>
      {best.previous === null ? null : (
        <p className={cn(styles.chip, newBest && styles.newBest)} role="status">
          {newBest ? <Trophy aria-hidden="true" /> : null}
          {newBest
            ? t('solo.result.newBest', { points: formatPoints(best.previous) })
            : t('solo.result.best', { points: formatPoints(best.best) })}
        </p>
      )}

      <div className="grid gap-3">
        <Button
          type="button"
          size="lg"
          block
          disabled={busy || !me}
          aria-busy={busy}
          onClick={() => void playAgain()}
        >
          {t('solo.again')}
        </Button>
        <Button asChild variant="secondary" size="lg" block>
          <Link href="/host?from=solo">
            <Users aria-hidden="true" />
            {t('solo.friends')}
          </Link>
        </Button>
        {daily ? (
          <Button asChild variant="ghost" size="lg" block>
            <Link href="/daily">{t('solo.daily')}</Link>
          </Button>
        ) : null}
      </div>

      {questions.length > 0 ? (
        <section className={styles.answers} aria-labelledby="solo-answers">
          <h2 id="solo-answers">{t('solo.answers')}</h2>
          <ol>
            {questions.map((q) => (
              <li
                key={q.roundId}
                className={cn(styles.answer, q.correct ? styles.right : styles.wrong)}
              >
                {q.correct ? (
                  <Check role="img" aria-label={t('solo.answer.right')} />
                ) : (
                  <X role="img" aria-label={t('solo.answer.notThisTime')} />
                )}
                <div className="grid gap-1">
                  <p className={styles.q}>
                    {t('report.question', { n: q.no })} · {q.text}
                  </p>
                  {q.answer ? <p className={styles.a}>{q.answer}</p> : null}
                  {q.explanation ? <p className={styles.why}>{q.explanation}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {mine && game ? (
        <FeedbackCard
          key={game.id}
          gameId={game.id}
          questions={questions.map((q) => ({
            no: q.no,
            text: q.text,
            target: { kind: 'round', roundId: q.roundId },
          }))}
          showToast={showToast}
          solo={{ rate }}
        />
      ) : null}
    </div>
  );
}
