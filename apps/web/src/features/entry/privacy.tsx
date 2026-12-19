import { ScreenHeader } from '@/components/ui/screen-header';
import { t, type CopyKey } from '@/copy';
import styles from './privacy.module.css';

const SECTIONS: readonly { title: CopyKey; body: CopyKey }[] = [
  { title: 'privacy.keep.title', body: 'privacy.keep.body' },
  { title: 'privacy.feedback.title', body: 'privacy.feedback.body' },
  { title: 'privacy.room.title', body: 'privacy.room.body' },
  { title: 'privacy.delete.title', body: 'privacy.delete.body' },
  { title: 'privacy.phone.title', body: 'privacy.phone.body' },
  { title: 'privacy.services.title', body: 'privacy.services.body' },
  { title: 'privacy.kids.title', body: 'privacy.kids.body' },
  { title: 'privacy.ask.title', body: 'privacy.ask.body' },
];

/** Privacy (design guide §13.1c): what we keep and for how long, as ADR-0006 and ADR-0009 set it. */
export function Privacy() {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader title={t('privacy.title')} back="/" />
      <p className={styles.intro}>{t('privacy.intro')}</p>
      {SECTIONS.map(({ title, body }) => (
        <section key={title} className={styles.section}>
          <h2>{t(title)}</h2>
          <p>{t(body)}</p>
        </section>
      ))}
      <p className={styles.updated}>{t('privacy.updated')}</p>
    </div>
  );
}
