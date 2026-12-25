import type { GameSettings } from '@quizcrown/contracts';
import { Fragment } from 'react';
import { t } from '@/copy';
import { CATEGORIES } from '@/features/host/categories';
import styles from './lobby.module.css';

/** The game settings in one line of words; the host gets Edit (ADR-0043, design guide §13.5). */
export function SettingsSummary({
  settings,
  onEdit,
}: {
  settings: GameSettings;
  onEdit?: () => void;
}) {
  const names = CATEGORIES.filter((c) => settings.categories.includes(c.id)).map((c) => t(c.label));
  const categories =
    names.length <= 2 ? names.join(', ') : t('lobby.summary.categories', { n: names.length });
  const words = [
    categories,
    t(`difficulty.${settings.difficulty}`),
    t('lobby.summary.questions', { n: settings.questionCount }),
    t('setup.host.seconds', { n: settings.timeLimitMs / 1000 }),
    ...(settings.familyFriendly ? [t('lobby.summary.family')] : []),
  ];
  return (
    <section className={styles.summary} aria-label={t('lobby.settings')}>
      <p className={styles.summaryText}>
        {words.map((word, i) => (
          <Fragment key={word}>
            {i > 0 ? ' · ' : null}
            <span className={i > 0 ? styles.word : undefined}>{word}</span>
          </Fragment>
        ))}
      </p>
      {onEdit ? (
        <button
          type="button"
          className={styles.edit}
          aria-label={t('lobby.edit.label')}
          onClick={onEdit}
        >
          {t('lobby.edit')}
        </button>
      ) : null}
    </section>
  );
}
