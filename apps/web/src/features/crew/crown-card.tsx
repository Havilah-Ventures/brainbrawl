'use client';

import { NamePlaque } from '@/components/room/plaque-image';
import { tc } from '@/copy/crew';
import { tr } from '@/copy/room';
import { useMounted } from '@/lib/use-mounted';
import type { CrownShown } from '@/server/commands/crew';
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
    <p className={styles.clock}>
      {today
        ? tc('crew.home.defendToday', { time: timeOfDay.format(loadedAt + msLeft) })
        : tc('crew.home.defend', { time: clockText(msLeft) })}
    </p>
  );
}

/**
 * C5 · Whose crown it is (design guide §20), in the crown room (ADR-0043): the holder's name on
 * the brass plaque, then the reign and the clock to defend it in words; or the crown up for grabs;
 * or a blank plaque before the first crown. Words always say who holds it.
 */
export function CrownCard({ crown, loadedAt }: { crown: CrownShown; loadedAt: number }) {
  if (crown.kind === 'none') {
    return (
      <section className={styles.crown} aria-label={tr('plaque.belongsTo')}>
        <NamePlaque
          className={styles.plaque}
          name={null}
          caption={tr('plaque.belongsTo')}
          blank={tr('plaque.blank')}
        />
        <p className={styles.crownLine}>{tc('crew.home.none')}</p>
      </section>
    );
  }
  const reign = tc('crew.home.reign', {
    length: reignText(crown.reignMs),
    defences: defencesText(crown.defences),
  });
  if (crown.kind === 'upForGrabs') {
    return (
      <section className={styles.crown} aria-label={tc('crew.home.grabs')}>
        <NamePlaque
          className={styles.plaque}
          name={null}
          caption={tc('crew.plaque.grabs')}
          blank={tc('crew.home.grabs')}
        />
        <p className={styles.crownTitle}>{tc('crew.home.grabs')}</p>
        <p className={styles.crownLine}>{tc('crew.home.grabsBody')}</p>
        <p className={styles.crownLine}>
          {tc('crew.home.lastHeld', { holder: crown.holder.nickname, reign })}
        </p>
      </section>
    );
  }
  return (
    <section className={styles.crown} aria-labelledby="holder">
      <h2 id="holder" className="sr-only">
        {crown.holder.isMe
          ? tc('crew.home.youHold')
          : `${crown.holder.nickname} · ${tc('crew.home.holder')}`}
      </h2>
      <NamePlaque
        className={styles.plaque}
        name={crown.holder.nickname}
        caption={crown.holder.isMe ? tc('crew.home.youHold') : tc('crew.home.holder')}
        blank={tr('plaque.blank')}
      />
      <p className={styles.crownLine}>{reign}</p>
      <Clock msLeft={crown.msLeft} loadedAt={loadedAt} />
    </section>
  );
}
