import { FEEDBACK_MOMENT_MAX } from '@quizcrown/contracts';
import { Check } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import formStyles from '@/components/ui/form.module.css';
import { Segmented } from '@/components/ui/segmented';
import { t } from '@/copy';
import { errorText } from '@/features/entry/error-text';
import { type ReportItem, ReportQuestions } from '@/features/report/report-dialog';
import { submitFeedbackAction } from './actions';
import styles from './finale.module.css';

const FUN = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }));
const AGAIN = [
  { value: 'yes', label: t('feedback.yes') },
  { value: 'no', label: t('feedback.no') },
] as const;

interface FeedbackCardProps {
  gameId: string;
  /** The game's questions this player saw, for "Was any question wrong or unclear?" (ADR-0030). */
  questions: readonly ReportItem[];
  showToast: (text: string, tone?: 'info' | 'error') => void;
  /** Solo (design guide §17): "Would you play solo again?", and asked once a day only. */
  solo?: { rate: boolean };
}

/**
 * Playtest 1: a quick rating under the rematch (Phase A B6). Two taps send it: how fun, and
 * whether you'd play again with this group. The comment is optional, behind "Add a comment";
 * once opened, Send waits for it.
 */
export function FeedbackCard({ gameId, questions, showToast, solo }: FeedbackCardProps) {
  const [fun, setFun] = useState<number | null>(null);
  const [again, setAgain] = useState<'yes' | 'no' | null>(null);
  const [moment, setMoment] = useState('');
  const [commenting, setCommenting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(() => wasSent(gameId));
  const titleId = useId();
  const momentId = useId();

  function send(f: number | null, a: 'yes' | 'no' | null) {
    if (f === null || a === null || busy) return;
    setBusy(true);
    submitFeedbackAction({ gameId, fun: f, playAgain: a === 'yes', moment })
      .then((result) => {
        if (result.ok) {
          markSent(gameId);
          setSent(true);
        } else {
          showToast(errorText(result.error), 'error');
        }
      })
      .catch(() => {
        showToast(t('state.error.title'), 'error');
      })
      .finally(() => {
        setBusy(false);
      });
  }

  if (sent || (solo && !solo.rate)) {
    return (
      <div className="grid gap-1">
        {sent ? (
          <p className={styles.thanks} role="status">
            <Check aria-hidden="true" />
            {t('feedback.thanks')}
          </p>
        ) : null}
        <ReportQuestions items={questions} />
      </div>
    );
  }

  return (
    <form
      className={styles.feedback}
      aria-labelledby={titleId}
      onSubmit={(event) => {
        event.preventDefault();
        send(fun, again);
      }}
    >
      <h2 id={titleId} className={styles.sectionLabel}>
        {t('feedback.title')}
      </h2>
      <div>
        <Segmented
          label={t('feedback.fun')}
          options={FUN}
          value={fun}
          onChange={(value) => {
            setFun(value);
            if (!commenting) send(value, again);
          }}
        />
        <p className={styles.ends} aria-hidden="true">
          <span>{t('feedback.funLow')}</span>
          <span>{t('feedback.funHigh')}</span>
        </p>
      </div>
      <Segmented
        label={t(solo ? 'feedback.againSolo' : 'feedback.again')}
        options={AGAIN}
        value={again}
        onChange={(value) => {
          setAgain(value);
          if (!commenting) send(fun, value);
        }}
      />
      {commenting ? (
        <>
          <div className={formStyles.field}>
            <label className={formStyles.label} htmlFor={momentId}>
              {t('feedback.moment')}
            </label>
            <textarea
              id={momentId}
              className={`${formStyles.input} ${styles.moment}`}
              rows={2}
              maxLength={FEEDBACK_MOMENT_MAX}
              value={moment}
              aria-describedby={`${momentId}-hint`}
              onChange={(event) => {
                setMoment(event.target.value);
              }}
            />
            <p id={`${momentId}-hint`} className={formStyles.message}>
              {t('feedback.momentHint')}
            </p>
          </div>
          <Button
            type="submit"
            variant="secondary"
            block
            disabled={busy || fun === null || again === null}
          >
            {t('feedback.send')}
          </Button>
        </>
      ) : (
        <button
          type="button"
          className={styles.addComment}
          onClick={() => {
            setCommenting(true);
          }}
        >
          {t('feedback.addComment')}
        </button>
      )}
      <ReportQuestions items={questions} />
      <p className={styles.private}>
        {t('feedback.private')}{' '}
        <a href="/privacy" target="_blank" rel="noopener">
          {t('home.privacy')}
        </a>
      </p>
    </form>
  );
}

// Remembered for the tab, so a reload doesn't ask again. Storage can be off; then it just asks.
const sentKey = (gameId: string) => `qc.feedback.${gameId}`;

function wasSent(gameId: string): boolean {
  try {
    return typeof window !== 'undefined' && window.sessionStorage.getItem(sentKey(gameId)) === '1';
  } catch {
    return false;
  }
}

function markSent(gameId: string) {
  try {
    window.sessionStorage.setItem(sentKey(gameId), '1');
  } catch {
    // Not remembered: harmless, the server keeps one rating per player.
  }
}
