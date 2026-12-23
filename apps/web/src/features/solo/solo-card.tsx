import { Zap } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { SoloLines } from './solo-lines';
import styles from './solo.module.css';

/**
 * S1 · the solo card on Home (design guide §17): *Quick game* goes straight to a question;
 * *Choose* opens the settings. Rendered on the server; only the lines this phone remembers run
 * in the browser, so Home stays within its budget.
 */
export function SoloCard() {
  return (
    <section className={styles.card} aria-labelledby="solo-title">
      <p className={styles.kicker}>{t('solo.card.kicker')}</p>
      <h2 id="solo-title" className={styles.title}>
        {t('solo.card.title')}
      </h2>
      <SoloLines
        copy={{
          blurb: t('solo.card.blurb'),
          // Templates, filled in the browser from this phone's storage.
          usual: t('solo.card.usual', { n: '{n}', topics: '{topics}' }),
          best: t('solo.card.best', { points: '{points}' }),
          allTopics: t('solo.card.allTopics'),
          topics: t('solo.card.topics', { n: '{n}' }),
        }}
      />
      <div className={styles.actions}>
        <Button asChild variant="secondary" block>
          <Link href="/solo" prefetch={false}>
            <Zap aria-hidden="true" />
            {t('solo.quick')}
          </Link>
        </Button>
        <Link className={styles.link} href="/solo?choose=1" prefetch={false}>
          {t('solo.choose')}
        </Link>
      </div>
    </section>
  );
}
