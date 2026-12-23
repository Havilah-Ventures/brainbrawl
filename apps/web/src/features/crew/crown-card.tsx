'use client';

import type { CrownShown } from '@/server/commands/crew';
import { tc } from '@/copy/crew';
import { cn } from '@/lib/cn';
import { useMounted } from '@/lib/use-mounted';
import { ClockIcon, CrewAvatar } from './parts';
import { clockText, defencesText, reignText, UNDER_A_DAY } from './time';
import styles from './crew.module.css';

const timeOfDay = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

/** The clock as words. Under a day, a time of day in the phone's own zone, once mounted. */
function Clock({ msLeft, loadedAt }: { msLeft: number; loadedAt: number }) {
  const mounted = useMounted();
  const today =
    mounted &&
    msLeft < UNDER_A_DAY &&
    new Date(loadedAt + msLeft).getDate() === new Date(loadedAt).getDate();
  return (
    <span className={styles.clock}>
      <ClockIcon />
      {today
        ? tc('crew.home.defendToday', { time: timeOfDay.format(loadedAt + msLeft) })
        : tc('crew.home.defend', { time: clockText(msLeft) })}
    </span>
  );
}

/**
 * C5 · The holder card (design guide §20): who holds the crown, for how long, and the clock to
 * defend it; or the crown up for grabs; or no crown yet. Words always say who holds it.
 */
export function CrownCard({ crown, loadedAt }: { crown: CrownShown; loadedAt: number }) {
  if (crown.kind === 'none') {
    return (
      <section className={cn(styles.card, styles.gold)}>
        <p className={styles.grabs}>{tc('crew.home.none')}</p>
      </section>
    );
  }
  const reign = tc('crew.home.reign', {
    length: reignText(crown.reignMs),
    defences: defencesText(crown.defences),
  });
  return (
    <section className={cn(styles.card, styles.gold)} aria-labelledby="holder">
      <div className={styles.holder}>
        <CrewAvatar avatar={crown.holder.avatar} size={64} crowned={crown.kind === 'held'} />
        <div>
          <p className={styles.overline}>
            {crown.kind === 'held' && crown.holder.isMe
              ? tc('crew.home.youHold')
              : tc('crew.home.holder')}
          </p>
          <h2 id="holder" className={styles.holderName}>
            {crown.holder.nickname}
          </h2>
          <p className={styles.muted}>{reign}</p>
          {crown.kind === 'held' ? <Clock msLeft={crown.msLeft} loadedAt={loadedAt} /> : null}
        </div>
      </div>
      {crown.kind === 'upForGrabs' ? (
        <p className={styles.grabs}>
          {tc('crew.home.grabs')}
          <span>{tc('crew.home.grabsBody')}</span>
        </p>
      ) : null}
    </section>
  );
}
