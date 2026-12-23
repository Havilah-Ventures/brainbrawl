import { ScreenHeader } from '@/components/ui/screen-header';
import { tc } from '@/copy/crew';
import { cn } from '@/lib/cn';
import type { Reign } from '@/server/commands/crew';
import { CrewAvatar } from './parts';
import { defencesText, reignText } from './time';
import styles from './crew.module.css';

const dates = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function began(reign: Reign): string {
  switch (reign.began) {
    case 'stole':
      return reign.from ? tc('history.stole', { holder: reign.from }) : tc('history.claimed');
    case 'first':
      return tc('history.first');
    case 'grabs':
      return tc('history.grabs');
    case 'claimed':
      return tc('history.claimed');
  }
}

/**
 * C10 · Crown history (design guide §20): every reign, newest first, how it began, its length and
 * defences. The longest reign is outlined and labelled in words; members who left are "Former
 * member". Rendered on the server: no script of its own.
 */
export function CrownHistory({
  crewId,
  crewName,
  reigns,
  now,
}: {
  crewId: string;
  crewName: string;
  reigns: readonly Reign[];
  now: number;
}) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader
        title={tc('history.title')}
        back={`/c/${crewId}`}
        backLabel={tc('history.back')}
      />
      <p className={styles.lead}>
        {crewName} · {tc('history.lead')}
      </p>
      {reigns.length === 0 ? (
        <p className={styles.notice}>{tc('history.empty')}</p>
      ) : (
        <ol className={styles.reigns}>
          {reigns.map((reign) => {
            const end = reign.endedAt ?? (reign.holding ? now : null);
            const span =
              end === null
                ? dates.format(reign.startedAt)
                : `${dates.format(reign.startedAt)} – ${reign.holding ? tc('history.holding') : dates.format(end)}`;
            return (
              <li
                key={reign.startedAt}
                className={cn(styles.reign, reign.longest && styles.longest)}
              >
                <CrewAvatar avatar={reign.holder.avatar} size={40} crowned={reign.holding} />
                <div>
                  <b>{reign.holder.former ? tc('history.former') : reign.holder.nickname}</b>
                  <span>{began(reign)}</span>
                </div>
                <div className={styles.reignSide}>
                  {end !== null ? (
                    <b>
                      {reignText(end - reign.startedAt)} · {defencesText(reign.defences)}
                    </b>
                  ) : null}
                  <span>{span}</span>
                  {reign.longest ? (
                    <span className={styles.best}>{tc('history.longest')}</span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
