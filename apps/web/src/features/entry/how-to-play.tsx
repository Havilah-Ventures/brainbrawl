import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ScreenHeader } from '@/components/ui/screen-header';
import { t, type CopyKey } from '@/copy';
import styles from './how-to-play.module.css';

const STEPS: readonly { title: CopyKey; body: CopyKey }[] = [
  { title: 'howto.gather.title', body: 'howto.gather.body' },
  { title: 'howto.pick.title', body: 'howto.pick.body' },
  { title: 'howto.answer.title', body: 'howto.answer.body' },
  { title: 'howto.score.title', body: 'howto.score.body' },
  { title: 'howto.board.title', body: 'howto.board.body' },
  { title: 'howto.win.title', body: 'howto.win.body' },
];

/**
 * How to play (design guide §13.1b): the whole game in six numbered steps, scoring as in ADR-0005;
 * hairline rows with the number in gold Bodoni (ADR-0043). The list is an `ol`, so order is read out.
 */
export function HowToPlay() {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader title={t('howto.title')} back="/" />
      <ol className={styles.steps}>
        {STEPS.map(({ title, body }, i) => (
          <li key={title} className={styles.step}>
            <span className={styles.no} aria-hidden="true">
              {i + 1}
            </span>
            <div>
              <h2>{t(title)}</h2>
              <p>{t(body)}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className={styles.late}>{t('howto.late')}</p>
      <div className="mt-auto grid gap-3 pt-2">
        <Button asChild variant="primary" size="lg" block>
          <Link href="/host">{t('home.create')}</Link>
        </Button>
        <Button asChild variant="secondary" size="lg" block>
          <Link href="/join">{t('home.join')}</Link>
        </Button>
      </div>
    </div>
  );
}
