import type { GameSettings } from '@brainbrawl/contracts';
import { Pencil } from 'lucide-react';
import { t } from '@/copy';
import { CATEGORIES } from '@/features/host/categories';
import styles from './lobby.module.css';

/** The game settings as tags; the host gets Edit (design guide §13.5). */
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
  return (
    <ul className={styles.summary} aria-label={t('lobby.settings')}>
      <li className={styles.tag}>{categories}</li>
      <li className={styles.tag}>{t(`difficulty.${settings.difficulty}`)}</li>
      <li className={styles.tag}>{t('lobby.summary.questions', { n: settings.questionCount })}</li>
      <li className={styles.tag}>{t('setup.host.seconds', { n: settings.timeLimitMs / 1000 })}</li>
      {settings.familyFriendly ? <li className={styles.tag}>{t('lobby.summary.family')}</li> : null}
      {onEdit ? (
        <li>
          <button type="button" className={`${styles.tag} ${styles.edit}`} onClick={onEdit}>
            <Pencil aria-hidden="true" />
            {t('lobby.edit')}
          </button>
        </li>
      ) : null}
    </ul>
  );
}
