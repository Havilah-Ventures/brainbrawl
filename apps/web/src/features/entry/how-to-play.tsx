import { Crown, ListOrdered, Timer, UserRound, Users, Zap, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ScreenHeader } from '@/components/ui/screen-header';
import { t, type CopyKey } from '@/copy';
import styles from './how-to-play.module.css';

const STEPS: readonly { icon: LucideIcon; title: CopyKey; body: CopyKey }[] = [
  { icon: Users, title: 'howto.gather.title', body: 'howto.gather.body' },
  { icon: UserRound, title: 'howto.pick.title', body: 'howto.pick.body' },
  { icon: Timer, title: 'howto.answer.title', body: 'howto.answer.body' },
  { icon: Zap, title: 'howto.score.title', body: 'howto.score.body' },
  { icon: ListOrdered, title: 'howto.board.title', body: 'howto.board.body' },
  { icon: Crown, title: 'howto.win.title', body: 'howto.win.body' },
];

/** How to play (design guide §13.1b): the whole game in six steps, scoring as in ADR-0005. */
export function HowToPlay() {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader title={t('howto.title')} back="/" />
      <ol className={styles.steps}>
        {STEPS.map(({ icon: Icon, title, body }, i) => (
          <li key={title} className={styles.step}>
            <span className={styles.badge} aria-hidden="true">
              <Icon />
              <span className={styles.no}>{i + 1}</span>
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
